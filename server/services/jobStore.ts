import crypto from 'node:crypto';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  GradeLevel,
  IntegrationProposal,
  JobStateResponse,
  JobSummaryReport,
  LessonEndAppendix,
  MismatchInfo,
  ParsedDocumentStructure,
  PreviewBlock,
  ProcessingStepState,
  ValidationReport,
} from '../../shared/types.ts';
import { getSubjectLabel } from '../data/competencyDatabase.ts';
import { buildQrDataUrl, generateIntegrationResult, runScannedPdfOcr } from './aiEngine.ts';
import { applyIntegrationsToDocx, buildDocumentPreviewBlocks } from './docxProcessor.ts';
import { MAX_FILE_SIZE_BYTES, prepareWorkingDocx, validateUploadedFile } from './documentParser.ts';
import { exportDocxToPdf } from './pdfExporter.ts';
import { validateAndRepairProposals, validateGeneratedFiles } from './qualityValidator.ts';

export const STORAGE_ROOT = path.resolve(process.cwd(), 'storage', 'sessions');
export const STUDENT_WORK_ROOT = path.resolve(process.cwd(), 'storage', 'student_work');
const JOB_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours

export interface InternalJobRecord {
  jobId: string;
  sessionId: string;
  workDir: string;
  uploadedFilePath: string;
  workingDocxPath: string;
  outputDocxPath: string;
  outputPdfPath: string;
  originalFileName: string;
  fileFormat: 'docx' | 'doc' | 'pdf';
  fileSize: number;
  subjectId: string;
  subSubjectId?: string;
  grade: GradeLevel;
  status: JobStateResponse['status'];
  currentStep: number;
  steps: ProcessingStepState[];
  structure?: ParsedDocumentStructure;
  mismatchInfo?: MismatchInfo;
  conversionWarnings: string[];
  proposals: IntegrationProposal[];
  appendices: LessonEndAppendix[];
  customStorageUrl?: string;
  requestBaseUrl?: string;
  previewBlocks: PreviewBlock[];
  validationReport?: ValidationReport;
  docxReady: boolean;
  pdfReady: boolean;
  expiresAt: string;
  createdAtMs: number;
  error?: string;
}

export interface ChunkUploadSession {
  uploadId: string;
  sessionId: string;
  fileName: string;
  totalSize: number;
  totalChunks: number;
  receivedChunks: Set<number>;
  tempDir: string;
  createdAtMs: number;
}

const jobs = new Map<string, InternalJobRecord>();
const chunkUploads = new Map<string, ChunkUploadSession>();

export function sanitizeSessionId(raw: string | undefined): string {
  if (raw && /^[a-zA-Z0-9_-]{8,64}$/.test(raw)) return raw;
  return crypto.randomUUID();
}

export function createInitialSteps(): ProcessingStepState[] {
  return [
    { step: 1, label: 'Đang tải giáo án', status: 'completed', updatedAt: new Date().toISOString() },
    { step: 2, label: 'Đang đọc cấu trúc tài liệu', status: 'pending' },
    { step: 3, label: 'Đang phân tích nội dung bài học', status: 'pending' },
    { step: 4, label: 'Đang tra cứu mã năng lực số và AI', status: 'pending' },
    { step: 5, label: 'Đang xây dựng nội dung tích hợp', status: 'pending' },
    { step: 6, label: 'Đang chèn nội dung vào giáo án', status: 'pending' },
    { step: 7, label: 'Đang kiểm tra và tự động sửa lỗi', status: 'pending' },
    { step: 8, label: 'Đang tạo tệp Word và PDF', status: 'pending' },
    { step: 9, label: 'Hoàn thành hoặc hiển thị lỗi cần xử lý', status: 'pending' },
  ];
}

function setStepState(
  job: InternalJobRecord,
  stepNum: number,
  status: ProcessingStepState['status'],
  detail?: string,
) {
  job.currentStep = stepNum;
  const target = job.steps.find((s) => s.step === stepNum);
  if (target) {
    target.status = status;
    target.detail = detail;
    target.updatedAt = new Date().toISOString();
  }
}

export function buildOutputFileNames(originalFileName: string): { docx: string; pdf: string } {
  const base = path.basename(originalFileName, path.extname(originalFileName)).replace(/[\\/:*?"<>|]/g, '_');
  return {
    docx: `${base}_Tich_hop_NLS_AI.docx`,
    pdf: `${base}_Tich_hop_NLS_AI.pdf`,
  };
}

export function toPublicJobState(job: InternalJobRecord): JobStateResponse {
  const names = buildOutputFileNames(job.originalFileName);
  let summary: JobSummaryReport | undefined;

  if (job.structure && (job.status === 'completed' || job.proposals.length > 0)) {
    const activeProps = job.proposals.filter((p) => p.enabled);
    const activeActivities = activeProps.filter((p) => p.placement === 'activity');
    const uniqueNls = new Set(activeActivities.map((p) => p.nlsCode));
    const uniqueAi = new Set(activeActivities.map((p) => p.aiCode).filter((x): x is string => Boolean(x)));

    summary = {
      subjectLabel: getSubjectLabel(job.subjectId, job.subSubjectId),
      grade: job.grade,
      lessonTitles: job.structure.lessons.map((l) => l.title),
      lessonsProcessed: job.structure.lessonCount,
      nlsIndicatorCount: uniqueNls.size,
      aiCodeCount: uniqueAi.size,
      integratedActivities: activeActivities.map((a) => `${a.lessonTitle} → ${a.activityTitle}`),
    };
  }

  return {
    jobId: job.jobId,
    originalFileName: job.originalFileName,
    fileFormat: job.fileFormat,
    fileSize: job.fileSize,
    subjectId: job.subjectId,
    subSubjectId: job.subSubjectId,
    grade: job.grade,
    status: job.status,
    currentStep: job.currentStep,
    steps: job.steps,
    mismatchInfo: job.mismatchInfo,
    conversionWarnings: job.conversionWarnings,
    existingIntegrationDetected: job.structure?.existingIntegrationDetected ?? false,
    existingIntegrationCodes: job.structure?.existingIntegrationCodes ?? [],
    summary,
    proposals: job.proposals,
    appendices: job.appendices,
    customStorageUrl: job.customStorageUrl,
    previewBlocks: job.previewBlocks,
    validationReport: job.validationReport,
    docxReady: job.docxReady,
    pdfReady: job.pdfReady,
    outputDocxName: names.docx,
    outputPdfName: names.pdf,
    expiresAt: job.expiresAt,
    error: job.error,
  };
}

export async function ensureStorageRoot(): Promise<void> {
  await fs.mkdir(STORAGE_ROOT, { recursive: true });
  await fs.mkdir(STUDENT_WORK_ROOT, { recursive: true });
}

async function moveFileSafely(srcPath: string, destPath: string): Promise<void> {
  try {
    await fs.rename(srcPath, destPath);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'EXDEV') {
      await fs.copyFile(srcPath, destPath);
      await fs.rm(srcPath, { force: true }).catch(() => {});
    } else {
      throw err;
    }
  }
}

export async function createJobFromFile(params: {
  sessionId: string;
  tempFilePath: string;
  originalFileName: string;
  subjectId: string;
  subSubjectId?: string;
  grade: GradeLevel;
}): Promise<InternalJobRecord> {
  await ensureStorageRoot();
  const validated = await validateUploadedFile(params.tempFilePath, params.originalFileName);

  const jobId = crypto.randomUUID();
  const workDir = path.resolve(STORAGE_ROOT, params.sessionId, jobId);
  if (!workDir.startsWith(STORAGE_ROOT + path.sep)) {
    throw new Error('Đường dẫn lưu trữ không hợp lệ.');
  }
  await fs.mkdir(workDir, { recursive: true });

  const safeExt = `.${validated.format}`;
  const uploadedFilePath = path.join(workDir, `original${safeExt}`);
  await moveFileSafely(params.tempFilePath, uploadedFilePath);

  const now = Date.now();
  const record: InternalJobRecord = {
    jobId,
    sessionId: params.sessionId,
    workDir,
    uploadedFilePath,
    workingDocxPath: path.join(workDir, 'working_base.docx'),
    outputDocxPath: path.join(workDir, 'output.docx'),
    outputPdfPath: path.join(workDir, 'output.pdf'),
    originalFileName: path.basename(params.originalFileName),
    fileFormat: validated.format,
    fileSize: validated.size,
    subjectId: params.subjectId,
    subSubjectId: params.subSubjectId,
    grade: params.grade,
    status: 'uploaded',
    currentStep: 1,
    steps: createInitialSteps(),
    conversionWarnings: [],
    proposals: [],
    appendices: [],
    previewBlocks: [],
    docxReady: false,
    pdfReady: false,
    expiresAt: new Date(now + JOB_TTL_MS).toISOString(),
    createdAtMs: now,
  };

  jobs.set(jobId, record);
  return record;
}

export function getAuthorizedJob(jobId: string, sessionId: string): InternalJobRecord {
  const job = jobs.get(jobId);
  if (!job || job.sessionId !== sessionId) {
    throw new Error('Không tìm thấy phiên xử lý giáo án hoặc bạn không có quyền truy cập.');
  }
  return job;
}

function checkSubjectAndGradeMismatch(
  job: InternalJobRecord,
  structure: ParsedDocumentStructure,
): MismatchInfo | undefined {
  const selectedSubjectLabel = getSubjectLabel(job.subjectId, job.subSubjectId);
  const selectedMainSubject = getSubjectLabel(job.subjectId);

  const subjectDiffers =
    Boolean(structure.detectedSubject) &&
    structure.detectedSubject!.toLowerCase() !== selectedMainSubject.toLowerCase();
  const gradeDiffers = Boolean(structure.detectedGrade) && structure.detectedGrade !== job.grade;

  if (!subjectDiffers && !gradeDiffers) return undefined;

  const reasons: string[] = [];
  if (subjectDiffers) {
    reasons.push(`Tài liệu có dấu hiệu thuộc môn "${structure.detectedSubject}" (bạn đang chọn "${selectedSubjectLabel}")`);
  }
  if (gradeDiffers) {
    reasons.push(`Tài liệu có dấu hiệu thuộc Khối ${structure.detectedGrade} (bạn đang chọn Khối ${job.grade})`);
  }

  return {
    hasMismatch: true,
    selectedSubject: selectedSubjectLabel,
    detectedSubject: structure.detectedSubject,
    selectedGrade: job.grade,
    detectedGrade: structure.detectedGrade,
    message: `${reasons.join('; ')}. Bạn có chắc chắn muốn tiếp tục tích hợp theo thông tin đã chọn không?`,
    confirmedByUser: false,
  };
}

export async function runFullIntegrationPipeline(job: InternalJobRecord, skipMismatchCheck = false): Promise<void> {
  try {
    job.status = 'processing';
    job.error = undefined;

    // Step 2: Đọc cấu trúc tài liệu
    if (!job.structure) {
      setStepState(job, 2, 'in_progress', 'Đang đọc và kiểm tra cấu trúc gốc của tài liệu...');
      const prepared = await prepareWorkingDocx(job.uploadedFilePath, job.fileFormat, job.workDir, runScannedPdfOcr);
      job.workingDocxPath = prepared.workingDocxPath;
      job.structure = prepared.structure;
      job.conversionWarnings = prepared.structure.conversionWarnings;

      if (!prepared.structure.qualitySufficient) {
        setStepState(job, 2, 'error', prepared.structure.qualityErrorReason);
        setStepState(job, 9, 'error', prepared.structure.qualityErrorReason);
        job.status = 'failed';
        job.error = prepared.structure.qualityErrorReason || 'Chất lượng tài liệu đầu vào không đạt yêu cầu.';
        return;
      }
      setStepState(
        job,
        2,
        'completed',
        `Đã đọc ${prepared.structure.baseline.paragraphCount} đoạn, ${prepared.structure.baseline.tableCount} bảng, ${prepared.structure.baseline.imageCount} hình ảnh, ${prepared.structure.baseline.equationCount} công thức.`,
      );
    }

    // Step 3: Phân tích nội dung bài học & kiểm tra đối chiếu môn/khối
    setStepState(job, 3, 'in_progress', 'Đang nhận diện bài học, tiết học, mục tiêu và hoạt động dạy học...');
    if (!skipMismatchCheck) {
      const mismatch = checkSubjectAndGradeMismatch(job, job.structure);
      if (mismatch && !job.mismatchInfo?.confirmedByUser) {
        job.mismatchInfo = mismatch;
        job.status = 'needs_mismatch_confirmation';
        setStepState(job, 3, 'in_progress', 'Chờ giáo viên xác nhận sự khác biệt về môn học/khối lớp.');
        return;
      }
    }
    setStepState(
      job,
      3,
      'completed',
      `Đã nhận diện ${job.structure.lessonCount} bài/chủ đề và ${job.structure.lessons.reduce((acc, l) => acc + l.activities.length, 0)} hoạt động.`,
    );

    // Step 4 & 5: Tra cứu cơ sở dữ liệu & Gemini AI xây dựng nội dung tích hợp + Rubric & mã QR cuối bài
    setStepState(job, 4, 'in_progress', 'Đang đối chiếu ma trận 6 miền NLS và 4 mạch AI...');
    setStepState(job, 5, 'in_progress', 'Đang thiết kế nội dung tích hợp, Rubric đánh giá và mã QR lưu trữ sản phẩm...');
    const fallbackOrigin =
      (job.requestBaseUrl ||
        (process.env.APP_URL && !process.env.APP_URL.includes('MY_APP_URL')
          ? process.env.APP_URL
          : 'http://localhost:3000')).replace(/\/+$/, '');

    const subjectLabel = getSubjectLabel(job.subjectId, job.subSubjectId);
    const createdStorageKeys: Array<{ storageKey: string; lessonTitle: string }> = [];

    const aiOutput = await generateIntegrationResult(
      job.structure,
      job.subjectId,
      job.subSubjectId,
      job.grade,
      (lesson) => {
        const cleanLessonKey = lesson.id.replace(/[^a-zA-Z0-9_-]/g, '_');
        const storageKey = `${job.jobId.slice(0, 8)}_${cleanLessonKey}`;
        createdStorageKeys.push({ storageKey, lessonTitle: lesson.title });
        if (job.customStorageUrl?.trim()) {
          return job.customStorageUrl.trim();
        }
        return `${fallbackOrigin}/?san-pham=${encodeURIComponent(storageKey)}`;
      },
    );

    // Initialize metadata for built-in Student Submission Portal folders
    await Promise.all(
      createdStorageKeys.map((entry) =>
        ensureStudentPortalFolder(entry.storageKey, {
          storageKey: entry.storageKey,
          lessonTitle: entry.lessonTitle,
          subjectLabel,
          grade: job.grade,
          fileName: job.originalFileName,
        }),
      ),
    );

    job.appendices = aiOutput.appendices;
    setStepState(job, 4, 'completed', 'Đã tra cứu và lọc mã NLS/AI hợp lệ từ cơ sở dữ liệu.');
    setStepState(
      job,
      5,
      'completed',
      `Đã tạo ${aiOutput.proposals.length} đề xuất tích hợp và ${aiOutput.appendices.length} Rubric + mã QR cuối bài.`,
    );

    // Step 6, 7, 8: Chèn, kiểm tra đa tầng (có vòng lặp sửa lỗi tối đa 2 lần) & xuất DOCX/PDF
    await materializeAndValidateOutputs(job, aiOutput.proposals, true);
  } catch (err) {
    const msg = (err as Error).message || 'Đã xảy ra lỗi không xác định khi xử lý giáo án.';
    job.status = 'failed';
    job.error = msg;
    setStepState(job, job.currentStep || 5, 'error', msg);
    setStepState(job, 9, 'error', msg);
  }
}

export async function materializeAndValidateOutputs(
  job: InternalJobRecord,
  inputProposals: IntegrationProposal[],
  autoRepair = true,
): Promise<void> {
  if (!job.structure) {
    throw new Error('Thiếu dữ liệu cấu trúc tài liệu.');
  }

  let currentProposals = inputProposals;
  let finalReport: ValidationReport | undefined;
  const maxAttempts = 2;
  const activeAppendices = job.appendices.filter((a) => a.enabled);

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    setStepState(job, 7, 'in_progress', `Đang kiểm tra 6 tầng chất lượng (lần ${attempt})...`);
    const tier1to4 = validateAndRepairProposals(currentProposals, job.structure, job.grade, autoRepair);
    currentProposals = tier1to4.repairedProposals;

    // Step 6: Chèn vào bản sao DOCX (cùng Rubric & mã QR cuối bài)
    setStepState(job, 6, 'in_progress', 'Đang chèn nội dung tích hợp, Rubric và mã QR vào tệp DOCX...');
    const applied = await applyIntegrationsToDocx(
      job.workingDocxPath,
      job.outputDocxPath,
      currentProposals,
      activeAppendices,
    );
    setStepState(job, 6, 'completed', 'Đã chèn nội dung tích hợp, Rubric và mã QR vào đúng vị trí.');

    // Step 8: Xuất PDF đồng bộ
    setStepState(job, 8, 'in_progress', 'Đang xuất tệp PDF từ bản Word hoàn chỉnh...');
    await exportDocxToPdf(job.outputDocxPath, job.outputPdfPath);

    // Tier 5 & 6 validation on real output files
    finalReport = await validateGeneratedFiles(
      job.workingDocxPath,
      job.outputDocxPath,
      job.outputPdfPath,
      job.structure,
      tier1to4.tiers,
      tier1to4.issues,
      attempt,
      applied.addedRubricTables,
      applied.addedQrImages,
    );

    if (finalReport.overallPassed || !autoRepair) {
      break;
    }
  }

  job.proposals = currentProposals;
  job.previewBlocks = buildDocumentPreviewBlocks(job.structure, currentProposals, activeAppendices);
  job.validationReport = finalReport;
  job.docxReady = finalReport?.originalVsOutputDiff.docxReadable ?? false;
  job.pdfReady = finalReport?.originalVsOutputDiff.pdfReadable ?? false;

  if (finalReport?.overallPassed) {
    setStepState(job, 7, 'completed', 'Đã vượt qua toàn bộ 6 tầng kiểm tra chất lượng.');
    setStepState(job, 8, 'completed', 'Đã tạo thành công tệp Word (.docx) và PDF (.pdf).');
    setStepState(job, 9, 'completed', 'Hoàn thành tích hợp và sẵn sàng tải về.');
    job.status = 'completed';
    job.error = undefined;
  } else {
    const errSummary =
      finalReport?.issues
        .filter((i) => i.severity === 'error')
        .map((i) => i.message)
        .join(' ') || 'Tài liệu chưa vượt qua kiểm tra chất lượng.';
    setStepState(job, 7, 'error', errSummary);
    setStepState(job, 9, 'error', errSummary);
    job.status = 'failed';
    job.error = errSummary;
  }
}

export async function updateLessonAppendix(
  job: InternalJobRecord,
  patch: Partial<LessonEndAppendix> & { lessonId: string },
): Promise<void> {
  const target = job.appendices.find((a) => a.lessonId === patch.lessonId);
  if (!target) {
    throw new Error('Không tìm thấy phụ lục Rubric/QR của bài học cần cập nhật.');
  }
  if (typeof patch.enabled === 'boolean') target.enabled = patch.enabled;
  if (typeof patch.rubricTitle === 'string' && patch.rubricTitle.trim()) {
    target.rubricTitle = patch.rubricTitle.trim();
  }
  if (Array.isArray(patch.criteria) && patch.criteria.length > 0) {
    target.criteria = patch.criteria;
  }
  if (typeof patch.storageNote === 'string' && patch.storageNote.trim()) {
    target.storageNote = patch.storageNote.trim();
  }
  if (typeof patch.storageUrl === 'string' && patch.storageUrl.trim()) {
    target.storageUrl = patch.storageUrl.trim();
    target.qrDataUrl = await buildQrDataUrl(target.storageUrl);
  }
  await materializeAndValidateOutputs(job, job.proposals, false);
}

// =========================================================
// Built-in Student Product Storage Portal Persistence
// =========================================================
export interface StudentPortalMeta {
  storageKey: string;
  lessonTitle: string;
  subjectLabel: string;
  grade: number;
  fileName: string;
  createdAt?: string;
}

export interface StudentArtifactSubmission {
  id: string;
  studentName: string;
  className: string;
  note: string;
  linkUrl?: string;
  uploadedFileName?: string;
  storedFileName?: string;
  fileSize?: number;
  submittedAt: string;
}

function getSafeStorageFolder(storageKey: string): string {
  const clean = storageKey.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!clean) throw new Error('Mã thư mục lưu trữ sản phẩm không hợp lệ.');
  const dir = path.resolve(STUDENT_WORK_ROOT, clean);
  if (!dir.startsWith(STUDENT_WORK_ROOT + path.sep)) {
    throw new Error('Đường dẫn thư mục sản phẩm không hợp lệ.');
  }
  return dir;
}

export async function ensureStudentPortalFolder(
  storageKey: string,
  meta: StudentPortalMeta,
): Promise<void> {
  await ensureStorageRoot();
  const dir = getSafeStorageFolder(storageKey);
  await fs.mkdir(path.join(dir, 'files'), { recursive: true });
  const metaPath = path.join(dir, 'meta.json');
  const fullMeta: StudentPortalMeta = { ...meta, createdAt: meta.createdAt || new Date().toISOString() };
  await fs.writeFile(metaPath, JSON.stringify(fullMeta, null, 2), 'utf8');
  const subsPath = path.join(dir, 'submissions.json');
  if (!fsSync.existsSync(subsPath)) {
    await fs.writeFile(subsPath, '[]', 'utf8');
  }
}

export async function getStudentPortalData(storageKey: string): Promise<{
  meta: StudentPortalMeta;
  submissions: StudentArtifactSubmission[];
}> {
  await ensureStorageRoot();
  const dir = getSafeStorageFolder(storageKey);
  await fs.mkdir(path.join(dir, 'files'), { recursive: true });

  let meta: StudentPortalMeta = {
    storageKey,
    lessonTitle: 'Sản phẩm học tập của học sinh',
    subjectLabel: 'Chương trình GDPT 2018 (THCS)',
    grade: 8,
    fileName: '',
  };
  const metaPath = path.join(dir, 'meta.json');
  if (fsSync.existsSync(metaPath)) {
    try {
      meta = JSON.parse(await fs.readFile(metaPath, 'utf8')) as StudentPortalMeta;
    } catch {
      // keep default meta
    }
  }

  let submissions: StudentArtifactSubmission[] = [];
  const subsPath = path.join(dir, 'submissions.json');
  if (fsSync.existsSync(subsPath)) {
    try {
      submissions = JSON.parse(await fs.readFile(subsPath, 'utf8')) as StudentArtifactSubmission[];
    } catch {
      submissions = [];
    }
  }

  return { meta, submissions };
}

export async function addStudentSubmission(
  storageKey: string,
  payload: {
    studentName: string;
    className: string;
    note: string;
    linkUrl?: string;
    tempFilePath?: string;
    originalFileName?: string;
    fileSize?: number;
  },
): Promise<StudentArtifactSubmission[]> {
  const { submissions } = await getStudentPortalData(storageKey);
  const dir = getSafeStorageFolder(storageKey);
  const id = crypto.randomUUID().slice(0, 12);

  let storedFileName: string | undefined;
  if (payload.tempFilePath && payload.originalFileName) {
    const ext = path.extname(payload.originalFileName).replace(/[^a-zA-Z0-9.]/g, '').slice(0, 12);
    storedFileName = `${Date.now()}_${id}${ext}`;
    const dest = path.join(dir, 'files', storedFileName);
    await moveFileSafely(payload.tempFilePath, dest);
  }

  const next: StudentArtifactSubmission = {
    id,
    studentName: payload.studentName.trim(),
    className: payload.className.trim(),
    note: payload.note.trim(),
    linkUrl: payload.linkUrl?.trim() || undefined,
    uploadedFileName: payload.originalFileName,
    storedFileName,
    fileSize: payload.fileSize,
    submittedAt: new Date().toISOString(),
  };

  const updated = [next, ...submissions];
  await fs.writeFile(path.join(dir, 'submissions.json'), JSON.stringify(updated, null, 2), 'utf8');
  return updated;
}

export function resolveStudentSubmittedFilePath(storageKey: string, storedFileName: string): string {
  const dir = getSafeStorageFolder(storageKey);
  const cleanFile = path.basename(storedFileName);
  const filesDir = path.join(dir, 'files');
  const full = path.resolve(filesDir, cleanFile);
  if (!full.startsWith(filesDir + path.sep)) {
    throw new Error('Đường dẫn tệp không hợp lệ.');
  }
  return full;
}

export async function deleteJobAndFiles(jobId: string, sessionId: string): Promise<void> {
  const job = getAuthorizedJob(jobId, sessionId);
  jobs.delete(jobId);
  await fs.rm(job.workDir, { recursive: true, force: true });
}

// =========================================================
// Chunked Upload Manager (up to 500 MB, resumable)
// =========================================================
export async function initChunkUpload(params: {
  sessionId: string;
  fileName: string;
  totalSize: number;
  totalChunks: number;
}): Promise<ChunkUploadSession> {
  if (params.totalSize <= 0 || params.totalSize > MAX_FILE_SIZE_BYTES) {
    throw new Error('Dung lượng tệp phải lớn hơn 0 và không vượt quá 500 MB.');
  }
  const ext = path.extname(params.fileName).toLowerCase();
  if (!['.doc', '.docx', '.pdf'].includes(ext)) {
    throw new Error('Chỉ hỗ trợ định dạng .doc, .docx hoặc .pdf.');
  }
  await ensureStorageRoot();
  const uploadId = crypto.randomUUID();
  const tempDir = path.resolve(STORAGE_ROOT, params.sessionId, `upload_${uploadId}`);
  if (!tempDir.startsWith(STORAGE_ROOT + path.sep)) {
    throw new Error('Thư mục tải lên không hợp lệ.');
  }
  await fs.mkdir(tempDir, { recursive: true });

  const session: ChunkUploadSession = {
    uploadId,
    sessionId: params.sessionId,
    fileName: path.basename(params.fileName),
    totalSize: params.totalSize,
    totalChunks: params.totalChunks,
    receivedChunks: new Set<number>(),
    tempDir,
    createdAtMs: Date.now(),
  };
  chunkUploads.set(uploadId, session);
  return session;
}

export async function saveUploadChunk(
  uploadId: string,
  sessionId: string,
  chunkIndex: number,
  chunkBuffer: Buffer,
): Promise<{ receivedCount: number; totalChunks: number }> {
  const session = chunkUploads.get(uploadId);
  if (!session || session.sessionId !== sessionId) {
    throw new Error('Phiên tải lên theo phần không tồn tại.');
  }
  if (chunkIndex < 0 || chunkIndex >= session.totalChunks) {
    throw new Error('Chỉ số phân đoạn tệp không hợp lệ.');
  }
  const chunkPath = path.join(session.tempDir, `chunk_${chunkIndex}.part`);
  await fs.writeFile(chunkPath, chunkBuffer);
  session.receivedChunks.add(chunkIndex);
  return { receivedCount: session.receivedChunks.size, totalChunks: session.totalChunks };
}

export async function completeChunkUpload(params: {
  uploadId: string;
  sessionId: string;
  subjectId: string;
  subSubjectId?: string;
  grade: GradeLevel;
}): Promise<InternalJobRecord> {
  const session = chunkUploads.get(params.uploadId);
  if (!session || session.sessionId !== params.sessionId) {
    throw new Error('Phiên tải lên không tồn tại.');
  }
  if (session.receivedChunks.size < session.totalChunks) {
    throw new Error(
      `Tệp chưa tải xong (${session.receivedChunks.size}/${session.totalChunks} phần). Vui lòng tiếp tục tải các phần còn thiếu.`,
    );
  }

  const assembledPath = path.join(session.tempDir, 'assembled_upload.bin');
  const writeStream = fsSync.createWriteStream(assembledPath);

  await new Promise<void>(async (resolve, reject) => {
    writeStream.on('error', reject);
    writeStream.on('finish', resolve);
    try {
      for (let i = 0; i < session.totalChunks; i++) {
        const chunkPath = path.join(session.tempDir, `chunk_${i}.part`);
        const data = await fs.readFile(chunkPath);
        writeStream.write(data);
      }
      writeStream.end();
    } catch (e) {
      reject(e);
    }
  });

  chunkUploads.delete(params.uploadId);
  const job = await createJobFromFile({
    sessionId: params.sessionId,
    tempFilePath: assembledPath,
    originalFileName: session.fileName,
    subjectId: params.subjectId,
    subSubjectId: params.subSubjectId,
    grade: params.grade,
  });

  await fs.rm(session.tempDir, { recursive: true, force: true });
  return job;
}

// Periodic TTL cleanup of temporary files
setInterval(async () => {
  const now = Date.now();
  for (const [id, job] of jobs.entries()) {
    if (now - job.createdAtMs > JOB_TTL_MS) {
      jobs.delete(id);
      await fs.rm(job.workDir, { recursive: true, force: true }).catch(() => {});
    }
  }
  for (const [upId, up] of chunkUploads.entries()) {
    if (now - up.createdAtMs > JOB_TTL_MS) {
      chunkUploads.delete(upId);
      await fs.rm(up.tempDir, { recursive: true, force: true }).catch(() => {});
    }
  }
}, 15 * 60 * 1000).unref();
