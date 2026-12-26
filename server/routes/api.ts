import fs from 'node:fs/promises';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import type { GradeLevel, IntegrationProposal, RubricCriterionRow } from '../../shared/types.ts';
import { getCompetencyCatalogSnapshot, getSubjectOption } from '../data/competencyDatabase.ts';
import { MAX_FILE_SIZE_BYTES } from '../services/documentParser.ts';
import {
  addStudentSubmission,
  completeChunkUpload,
  createJobFromFile,
  deleteJobAndFiles,
  ensureStorageRoot,
  getAuthorizedJob,
  getStudentPortalData,
  initChunkUpload,
  materializeAndValidateOutputs,
  resolveStudentSubmittedFilePath,
  runFullIntegrationPipeline,
  sanitizeSessionId,
  saveUploadChunk,
  STORAGE_ROOT,
  STUDENT_WORK_ROOT,
  toPublicJobState,
  updateLessonAppendix,
} from '../services/jobStore.ts';
import { generateSampleDocxBuffer, SAMPLE_LESSON_PLANS } from '../services/sampleGenerator.ts';

const router = express.Router();

const uploadTmpDir = path.join(STORAGE_ROOT, '_tmp_uploads');
const upload = multer({
  storage: multer.diskStorage({
    destination: async (_req, _file, cb) => {
      try {
        await ensureStorageRoot();
        await fs.mkdir(uploadTmpDir, { recursive: true });
        cb(null, uploadTmpDir);
      } catch (err) {
        cb(err as Error, uploadTmpDir);
      }
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase().replace(/[^a-z0-9.]/g, '').slice(0, 12);
      const safeBase = `${Date.now()}_${Math.random().toString(36).slice(2, 10)}${ext}`;
      cb(null, safeBase);
    },
  }),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
  },
});

const chunkMulter = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024 },
});

const studentUpload = multer({
  storage: multer.diskStorage({
    destination: async (_req, _file, cb) => {
      try {
        await ensureStorageRoot();
        const tmpDir = path.join(STUDENT_WORK_ROOT, '_tmp');
        await fs.mkdir(tmpDir, { recursive: true });
        cb(null, tmpDir);
      } catch (err) {
        cb(err as Error, path.join(STUDENT_WORK_ROOT, '_tmp'));
      }
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).replace(/[^a-zA-Z0-9.]/g, '').slice(0, 12);
      cb(null, `${Date.now()}_${Math.random().toString(36).slice(2, 10)}${ext}`);
    },
  }),
  limits: { fileSize: 50 * 1024 * 1024 },
});

function getSessionIdFromReq(req: express.Request): string {
  const raw = req.header('x-session-id') || (typeof req.query.sessionId === 'string' ? req.query.sessionId : undefined);
  return sanitizeSessionId(raw);
}

function getRequestBaseUrl(req: express.Request): string {
  const originHeader = req.header('origin');
  if (originHeader && /^https?:\/\//i.test(originHeader)) {
    return originHeader.replace(/\/+$/, '');
  }
  const proto = (req.header('x-forwarded-proto') || req.protocol || 'http').split(',')[0].trim();
  const host = (req.header('x-forwarded-host') || req.get('host') || 'localhost:3000').split(',')[0].trim();
  return `${proto}://${host}`;
}

function parseGrade(raw: unknown): GradeLevel | null {
  const n = Number(raw);
  if (n === 6 || n === 7 || n === 8 || n === 9) return n;
  return null;
}

router.get('/health', (_req, res) => {
  res.json({
    ok: true,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    timestamp: new Date().toISOString(),
  });
});

router.get('/competencies', (_req, res) => {
  res.json({
    ...getCompetencyCatalogSnapshot(),
    samples: SAMPLE_LESSON_PLANS,
  });
});

router.get('/samples/:sampleId', async (req, res) => {
  try {
    const sample = SAMPLE_LESSON_PLANS.find((s) => s.id === req.params.sampleId);
    if (!sample) {
      res.status(404).json({ error: 'Không tìm thấy giáo án mẫu.' });
      return;
    }
    const { fileName, buffer } = await generateSampleDocxBuffer(sample.id);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Single-request multipart upload (handles standard files up to 500 MB)
router.post('/upload', upload.single('file'), async (req, res) => {
  const sessionId = getSessionIdFromReq(req);
  const file = req.file;
  try {
    if (!file) {
      res.status(400).json({ error: 'Vui lòng chọn tệp giáo án (.doc, .docx hoặc .pdf).' });
      return;
    }
    const subjectId = typeof req.body.subjectId === 'string' ? req.body.subjectId.trim() : '';
    const subSubjectId = typeof req.body.subSubjectId === 'string' ? req.body.subSubjectId.trim() : undefined;
    const grade = parseGrade(req.body.grade);

    if (!subjectId || !getSubjectOption(subjectId) || !grade) {
      await fs.rm(file.path, { force: true }).catch(() => {});
      res.status(400).json({ error: 'Vui lòng chọn đầy đủ Môn học và Khối lớp (6–9) trước khi tải giáo án.' });
      return;
    }

    // Preserve UTF-8 original filename cleanly
    const decodedName = Buffer.from(file.originalname, 'latin1').toString('utf8');
    const finalName = /[\uFFFD]/.test(decodedName) ? file.originalname : decodedName;

    const job = await createJobFromFile({
      sessionId,
      tempFilePath: file.path,
      originalFileName: finalName,
      subjectId,
      subSubjectId,
      grade,
    });

    res.json({ sessionId, job: toPublicJobState(job) });
  } catch (err) {
    if (file?.path) await fs.rm(file.path, { force: true }).catch(() => {});
    res.status(400).json({ error: (err as Error).message });
  }
});

// Chunked upload endpoints (for large files up to 500 MB, resumable)
router.post('/upload/init', async (req, res) => {
  try {
    const sessionId = getSessionIdFromReq(req);
    const { fileName, totalSize, totalChunks } = req.body ?? {};
    if (typeof fileName !== 'string' || !Number.isFinite(totalSize) || !Number.isInteger(totalChunks) || totalChunks <= 0) {
      res.status(400).json({ error: 'Thông số khởi tạo tải lên theo phần không hợp lệ.' });
      return;
    }
    const session = await initChunkUpload({
      sessionId,
      fileName,
      totalSize: Number(totalSize),
      totalChunks: Number(totalChunks),
    });
    res.json({ sessionId, uploadId: session.uploadId, totalChunks: session.totalChunks });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.post('/upload/chunk', chunkMulter.single('chunk'), async (req, res) => {
  try {
    const sessionId = getSessionIdFromReq(req);
    const uploadId = typeof req.body.uploadId === 'string' ? req.body.uploadId : '';
    const chunkIndex = Number(req.body.chunkIndex);
    if (!uploadId || !req.file || !Number.isInteger(chunkIndex)) {
      res.status(400).json({ error: 'Thiếu dữ liệu phân đoạn tệp.' });
      return;
    }
    const status = await saveUploadChunk(uploadId, sessionId, chunkIndex, req.file.buffer);
    res.json(status);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.post('/upload/complete', async (req, res) => {
  try {
    const sessionId = getSessionIdFromReq(req);
    const { uploadId, subjectId, subSubjectId, grade: rawGrade } = req.body ?? {};
    const grade = parseGrade(rawGrade);
    if (typeof uploadId !== 'string' || typeof subjectId !== 'string' || !getSubjectOption(subjectId) || !grade) {
      res.status(400).json({ error: 'Thiếu thông tin môn học, khối lớp hoặc mã phiên tải lên.' });
      return;
    }
    const job = await completeChunkUpload({
      uploadId,
      sessionId,
      subjectId,
      subSubjectId: typeof subSubjectId === 'string' ? subSubjectId : undefined,
      grade,
    });
    res.json({ sessionId, job: toPublicJobState(job) });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.post('/jobs/:jobId/analyze', async (req, res) => {
  try {
    const sessionId = getSessionIdFromReq(req);
    const job = getAuthorizedJob(req.params.jobId, sessionId);
    if (job.status === 'processing') {
      res.json({ job: toPublicJobState(job) });
      return;
    }
    job.requestBaseUrl = getRequestBaseUrl(req);
    if (typeof req.body?.customStorageUrl === 'string') {
      job.customStorageUrl = req.body.customStorageUrl.trim() || undefined;
    }
    // Launch pipeline asynchronously so client receives real step updates immediately
    void runFullIntegrationPipeline(job, Boolean(req.body?.skipMismatchCheck));
    res.json({ job: toPublicJobState(job) });
  } catch (err) {
    res.status(404).json({ error: (err as Error).message });
  }
});

router.get('/jobs/:jobId', (req, res) => {
  try {
    const sessionId = getSessionIdFromReq(req);
    const job = getAuthorizedJob(req.params.jobId, sessionId);
    res.json({ job: toPublicJobState(job) });
  } catch (err) {
    res.status(404).json({ error: (err as Error).message });
  }
});

router.post('/jobs/:jobId/confirm-mismatch', async (req, res) => {
  try {
    const sessionId = getSessionIdFromReq(req);
    const job = getAuthorizedJob(req.params.jobId, sessionId);
    if (req.body?.confirm !== true) {
      res.status(400).json({ error: 'Chưa xác nhận tiếp tục xử lý.' });
      return;
    }
    if (job.mismatchInfo) {
      job.mismatchInfo.confirmedByUser = true;
    }
    void runFullIntegrationPipeline(job, true);
    res.json({ job: toPublicJobState(job) });
  } catch (err) {
    res.status(404).json({ error: (err as Error).message });
  }
});

router.patch('/jobs/:jobId/proposals', async (req, res) => {
  try {
    const sessionId = getSessionIdFromReq(req);
    const job = getAuthorizedJob(req.params.jobId, sessionId);
    const updates = req.body?.proposals as Array<Partial<IntegrationProposal> & { id: string }> | undefined;
    if (!Array.isArray(updates)) {
      res.status(400).json({ error: 'Danh sách cập nhật đề xuất không hợp lệ.' });
      return;
    }

    const updatedMap = new Map(updates.map((u) => [u.id, u]));
    const nextProposals = job.proposals.map((p) => {
      const patch = updatedMap.get(p.id);
      if (!patch) return p;
      return {
        ...p,
        enabled: typeof patch.enabled === 'boolean' ? patch.enabled : p.enabled,
        integrationText: typeof patch.integrationText === 'string' ? patch.integrationText : p.integrationText,
        editedByUser: typeof patch.integrationText === 'string' ? true : p.editedByUser,
      };
    });

    await materializeAndValidateOutputs(job, nextProposals, false);
    res.json({ job: toPublicJobState(job) });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.patch('/jobs/:jobId/appendix', async (req, res) => {
  try {
    const sessionId = getSessionIdFromReq(req);
    const job = getAuthorizedJob(req.params.jobId, sessionId);
    const body = req.body ?? {};
    if (typeof body.lessonId !== 'string' || !body.lessonId.trim()) {
      res.status(400).json({ error: 'Thiếu mã bài học cho phần Rubric / mã QR.' });
      return;
    }
    await updateLessonAppendix(job, {
      lessonId: body.lessonId,
      enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined,
      rubricTitle: typeof body.rubricTitle === 'string' ? body.rubricTitle : undefined,
      criteria: Array.isArray(body.criteria) ? (body.criteria as RubricCriterionRow[]) : undefined,
      storageUrl: typeof body.storageUrl === 'string' ? body.storageUrl : undefined,
      storageNote: typeof body.storageNote === 'string' ? body.storageNote : undefined,
    });
    res.json({ job: toPublicJobState(job) });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.post('/jobs/:jobId/revalidate', async (req, res) => {
  try {
    const sessionId = getSessionIdFromReq(req);
    const job = getAuthorizedJob(req.params.jobId, sessionId);
    await materializeAndValidateOutputs(job, job.proposals, true);
    res.json({ job: toPublicJobState(job) });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.get('/jobs/:jobId/download/docx', async (req, res) => {
  try {
    const sessionId = getSessionIdFromReq(req);
    const job = getAuthorizedJob(req.params.jobId, sessionId);
    if (!job.docxReady) {
      res.status(409).json({ error: 'Tệp Word đầu ra chưa sẵn sàng hoặc chưa vượt qua kiểm tra.' });
      return;
    }
    const pub = toPublicJobState(job);
    const encoded = encodeURIComponent(pub.outputDocxName);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', `attachment; filename="giao_an_tich_hop.docx"; filename*=UTF-8''${encoded}`);
    res.sendFile(job.outputDocxPath);
  } catch (err) {
    res.status(404).json({ error: (err as Error).message });
  }
});

router.get('/jobs/:jobId/download/pdf', async (req, res) => {
  try {
    const sessionId = getSessionIdFromReq(req);
    const job = getAuthorizedJob(req.params.jobId, sessionId);
    if (!job.pdfReady) {
      res.status(409).json({ error: 'Tệp PDF đầu ra chưa sẵn sàng hoặc chưa vượt qua kiểm tra.' });
      return;
    }
    const pub = toPublicJobState(job);
    const encoded = encodeURIComponent(pub.outputPdfName);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="giao_an_tich_hop.pdf"; filename*=UTF-8''${encoded}`);
    res.sendFile(job.outputPdfPath);
  } catch (err) {
    res.status(404).json({ error: (err as Error).message });
  }
});

router.delete('/jobs/:jobId', async (req, res) => {
  try {
    const sessionId = getSessionIdFromReq(req);
    await deleteJobAndFiles(req.params.jobId, sessionId);
    res.json({ deleted: true });
  } catch (err) {
    res.status(404).json({ error: (err as Error).message });
  }
});

// Built-in Student Product Storage Portal API (target of auto-generated QR codes)
router.get('/storage/:storageKey', async (req, res) => {
  try {
    const data = await getStudentPortalData(req.params.storageKey);
    res.json(data);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.post('/storage/:storageKey', studentUpload.single('file'), async (req, res) => {
  const file = req.file;
  try {
    const studentName = typeof req.body?.studentName === 'string' ? req.body.studentName.trim() : '';
    const className = typeof req.body?.className === 'string' ? req.body.className.trim() : '';
    const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';
    const linkUrl = typeof req.body?.linkUrl === 'string' ? req.body.linkUrl.trim() : '';

    if (!studentName) {
      if (file?.path) await fs.rm(file.path, { force: true }).catch(() => {});
      res.status(400).json({ error: 'Vui lòng nhập Họ và tên học sinh hoặc tên nhóm.' });
      return;
    }
    if (!file && !linkUrl && !note) {
      res.status(400).json({ error: 'Vui lòng đính kèm tệp sản phẩm, đường dẫn hoặc mô tả sản phẩm.' });
      return;
    }

    let originalFileName: string | undefined;
    if (file) {
      const decodedName = Buffer.from(file.originalname, 'latin1').toString('utf8');
      originalFileName = /[\uFFFD]/.test(decodedName) ? file.originalname : decodedName;
    }

    const submissions = await addStudentSubmission(req.params.storageKey, {
      studentName,
      className,
      note,
      linkUrl,
      tempFilePath: file?.path,
      originalFileName,
      fileSize: file?.size,
    });
    res.json({ submissions });
  } catch (err) {
    if (file?.path) await fs.rm(file.path, { force: true }).catch(() => {});
    res.status(400).json({ error: (err as Error).message });
  }
});

router.get('/storage/:storageKey/files/:storedFileName', async (req, res) => {
  try {
    const filePath = resolveStudentSubmittedFilePath(req.params.storageKey, req.params.storedFileName);
    res.sendFile(filePath);
  } catch (err) {
    res.status(404).json({ error: (err as Error).message });
  }
});

router.use((_req, res) => {
  res.status(404).json({ error: 'Không tìm thấy điểm cuối API yêu cầu.' });
});

router.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (res.headersSent) return;
  if (err instanceof multer.MulterError) {
    const msg =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Dung lượng tệp hoặc phân đoạn tải lên vượt quá giới hạn cho phép.'
        : `Lỗi tiếp nhận tệp tải lên (${err.code}). Vui lòng thử lại.`;
    res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({ error: msg });
    return;
  }
  const message = err instanceof Error ? err.message : 'Lỗi máy chủ khi xử lý tệp tải lên.';
  res.status(500).json({ error: message });
});

export default router;
