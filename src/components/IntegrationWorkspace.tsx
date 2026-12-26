import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  FileText,
  Lock,
  RefreshCw,
  RotateCcw,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import type { GradeLevel, IntegrationProposal, JobStateResponse, LessonEndAppendix, SubjectOption } from '../../shared/types.ts';
import type { SampleDescriptor } from '../../server/services/sampleGenerator.ts';
import { apiFetch, formatFileSize, getOrCreateSessionId } from '../utils/sessionClient.ts';
import { ResultsPreviewPanel } from './ResultsPreviewPanel.tsx';

interface IntegrationWorkspaceProps {
  subjects: SubjectOption[];
  samples: SampleDescriptor[];
  resetSignal: number;
}

const MAX_BYTES = 500 * 1024 * 1024;
const CHUNK_THRESHOLD_BYTES = 512 * 1024; // 512 KB to stay well under strict proxy body limits
const CHUNK_SIZE_BYTES = 512 * 1024;

async function parseJsonSafe<T = Record<string, unknown>>(res: Response): Promise<{ ok: boolean; data: T | null; rawText: string }> {
  const rawText = await res.text();
  if (!rawText.trim()) return { ok: false, data: null, rawText };
  try {
    return { ok: true, data: JSON.parse(rawText) as T, rawText };
  } catch {
    return { ok: false, data: null, rawText };
  }
}

export function IntegrationWorkspace({ subjects, samples, resetSignal }: IntegrationWorkspaceProps) {
  const [subjectId, setSubjectId] = useState('');
  const [subSubjectId, setSubSubjectId] = useState('');
  const [grade, setGrade] = useState<GradeLevel | ''>('');

  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadFileName, setUploadFileName] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Resume state for interrupted chunked upload
  const [pendingResume, setPendingResume] = useState<{
    file: File;
    uploadId: string;
    nextChunk: number;
    totalChunks: number;
  } | null>(null);

  const [job, setJob] = useState<JobStateResponse | null>(null);
  const [customStorageUrl, setCustomStorageUrl] = useState('');
  const [isActionBusy, setIsActionBusy] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const pollTimerRef = useRef<number | null>(null);

  const selectedSubject = subjects.find((s) => s.id === subjectId);
  const isUploadUnlocked = Boolean(subjectId && grade);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => stopPolling();
  }, [stopPolling]);

  useEffect(() => {
    if (resetSignal > 0) {
      stopPolling();
      setJob(null);
      setUploadError(null);
      setUploadProgress(0);
      setUploadFileName(null);
      setPendingResume(null);
      setCustomStorageUrl('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }, [resetSignal, stopPolling]);

  const startPollingJob = useCallback(
    (jobId: string) => {
      stopPolling();
      pollTimerRef.current = window.setInterval(async () => {
        try {
          const res = await apiFetch(`/api/jobs/${jobId}`);
          if (!res.ok) return;
          const data = (await res.json()) as { job: JobStateResponse };
          setJob(data.job);
          if (data.job.status !== 'processing') {
            stopPolling();
          }
        } catch {
          // keep polling briefly on transient network hiccup
        }
      }, 650);
    },
    [stopPolling],
  );

  const handleSubjectChange = (nextSubjectId: string) => {
    setSubjectId(nextSubjectId);
    const subj = subjects.find((s) => s.id === nextSubjectId);
    setSubSubjectId(subj?.subSubjects?.[0]?.id ?? '');
    setUploadError(null);
  };

  const handleGradeChange = (val: string) => {
    const num = Number(val);
    setGrade(num === 6 || num === 7 || num === 8 || num === 9 ? (num as GradeLevel) : '');
    setUploadError(null);
  };

  const uploadSingleRequest = (file: File): Promise<JobStateResponse> => {
    return new Promise((resolve, reject) => {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('subjectId', subjectId);
      if (subSubjectId) formData.append('subSubjectId', subSubjectId);
      formData.append('grade', String(grade));

      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/upload');
      xhr.setRequestHeader('x-session-id', getOrCreateSessionId());

      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable) {
          setUploadProgress(Math.round((ev.loaded / ev.total) * 100));
        }
      };

      xhr.onload = () => {
        try {
          const parsed = JSON.parse(xhr.responseText);
          if (xhr.status >= 200 && xhr.status < 300 && parsed.job) {
            resolve(parsed.job as JobStateResponse);
          } else {
            const err = new Error(parsed.error || `Tải lên thất bại (HTTP ${xhr.status}).`) as Error & {
              retryWithChunks?: boolean;
            };
            if (xhr.status === 413 || xhr.status >= 500) err.retryWithChunks = true;
            reject(err);
          }
        } catch {
          const err = new Error(
            `Máy chủ hoặc cổng kết nối trả về phản hồi không đúng định dạng JSON (HTTP ${xhr.status || 0}).`,
          ) as Error & { retryWithChunks?: boolean };
          err.retryWithChunks = true;
          reject(err);
        }
      };

      xhr.onerror = () => {
        const err = new Error('Lỗi kết nối mạng khi tải tệp lên máy chủ.') as Error & {
          retryWithChunks?: boolean;
        };
        err.retryWithChunks = true;
        reject(err);
      };
      xhr.send(formData);
    });
  };

  const uploadChunked = async (
    file: File,
    existingResume?: { uploadId: string; nextChunk: number; totalChunks: number },
  ): Promise<JobStateResponse> => {
    const chunkBytes = CHUNK_SIZE_BYTES;
    const totalChunks = existingResume?.totalChunks ?? Math.max(1, Math.ceil(file.size / chunkBytes));
    let uploadId = existingResume?.uploadId ?? '';
    let startChunk = existingResume?.nextChunk ?? 0;

    if (!uploadId) {
      const initRes = await apiFetch('/api/upload/init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          totalSize: file.size,
          totalChunks,
        }),
      });
      const parsedInit = await parseJsonSafe<{ uploadId?: string; error?: string }>(initRes);
      if (!initRes.ok || !parsedInit.ok || !parsedInit.data?.uploadId) {
        throw new Error(
          parsedInit.data?.error || `Không thể khởi tạo phiên tải lên (HTTP ${initRes.status}). Vui lòng thử lại.`,
        );
      }
      uploadId = parsedInit.data.uploadId;
    }

    for (let idx = startChunk; idx < totalChunks; idx++) {
      const start = idx * chunkBytes;
      const end = Math.min(file.size, start + chunkBytes);
      const blob = file.slice(start, end);

      let chunkSucceeded = false;
      let lastChunkErr = `Gián đoạn ở phần ${idx + 1}/${totalChunks}.`;

      for (let retry = 0; retry < 3; retry++) {
        try {
          const form = new FormData();
          form.append('uploadId', uploadId);
          form.append('chunkIndex', String(idx));
          form.append('chunk', blob, `chunk_${idx}.part`);

          const chunkRes = await apiFetch('/api/upload/chunk', {
            method: 'POST',
            body: form,
          });
          if (chunkRes.ok) {
            chunkSucceeded = true;
            break;
          }
          const errParsed = await parseJsonSafe<{ error?: string }>(chunkRes);
          lastChunkErr =
            errParsed.data?.error ||
            `Gián đoạn ở phần ${idx + 1}/${totalChunks} (HTTP ${chunkRes.status}). Bạn có thể bấm Tiếp tục tải lên.`;
          if (chunkRes.status >= 400 && chunkRes.status < 500 && chunkRes.status !== 408 && chunkRes.status !== 429) {
            break;
          }
        } catch {
          lastChunkErr = `Lỗi kết nối mạng ở phần ${idx + 1}/${totalChunks}.`;
        }
        await new Promise((r) => setTimeout(r, 450 * (retry + 1)));
      }

      if (!chunkSucceeded) {
        setPendingResume({ file, uploadId, nextChunk: idx, totalChunks });
        throw new Error(lastChunkErr);
      }
      setUploadProgress(Math.round(((idx + 1) / totalChunks) * 100));
    }

    setPendingResume(null);
    const compRes = await apiFetch('/api/upload/complete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        uploadId,
        subjectId,
        subSubjectId: subSubjectId || undefined,
        grade,
      }),
    });
    const parsedComp = await parseJsonSafe<{ job?: JobStateResponse; error?: string }>(compRes);
    if (!compRes.ok || !parsedComp.ok || !parsedComp.data?.job) {
      throw new Error(
        parsedComp.data?.error || `Không thể ghép nối các phần tệp (HTTP ${compRes.status}). Vui lòng thử lại.`,
      );
    }
    return parsedComp.data.job;
  };

  const processSelectedFile = async (file: File) => {
    if (!isUploadUnlocked) {
      setUploadError('Vui lòng chọn đầy đủ Môn học và Khối lớp trước khi tải giáo án.');
      return;
    }

    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith('.docx') && !lowerName.endsWith('.doc') && !lowerName.endsWith('.pdf')) {
      setUploadError('Định dạng tệp không hợp lệ. Chỉ chấp nhận .doc, .docx hoặc .pdf.');
      return;
    }
    if (file.size <= 0) {
      setUploadError('Tệp bị rỗng (0 byte). Vui lòng chọn giáo án hợp lệ.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setUploadError('Dung lượng tệp vượt quá giới hạn tối đa 500 MB.');
      return;
    }

    stopPolling();
    setJob(null);
    setUploadError(null);
    setPendingResume(null);
    setIsUploading(true);
    setUploadProgress(0);
    setUploadFileName(file.name);

    try {
      let createdJob: JobStateResponse;
      if (file.size > CHUNK_THRESHOLD_BYTES) {
        createdJob = await uploadChunked(file);
      } else {
        try {
          createdJob = await uploadSingleRequest(file);
        } catch (singleErr) {
          if ((singleErr as { retryWithChunks?: boolean })?.retryWithChunks) {
            createdJob = await uploadChunked(file);
          } else {
            throw singleErr;
          }
        }
      }
      setJob(createdJob);
      setUploadProgress(100);
    } catch (err) {
      setUploadError((err as Error).message || 'Không thể tải giáo án.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleResumeChunkUpload = async () => {
    if (!pendingResume) return;
    setIsUploading(true);
    setUploadError(null);
    try {
      const createdJob = await uploadChunked(pendingResume.file, {
        uploadId: pendingResume.uploadId,
        nextChunk: pendingResume.nextChunk,
        totalChunks: pendingResume.totalChunks,
      });
      setJob(createdJob);
      setUploadProgress(100);
    } catch (err) {
      setUploadError((err as Error).message);
    } finally {
      setIsUploading(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (!isUploadUnlocked || isUploading) return;
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) void processSelectedFile(dropped);
  };

  const handleStartAnalysis = async () => {
    if (!job) return;
    setIsActionBusy(true);
    setUploadError(null);
    try {
      const res = await apiFetch(`/api/jobs/${job.jobId}/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customStorageUrl: customStorageUrl.trim() || undefined,
        }),
      });
      const parsed = await parseJsonSafe<{ job?: JobStateResponse; error?: string }>(res);
      if (!res.ok || !parsed.ok || !parsed.data?.job) {
        throw new Error(parsed.data?.error || `Không thể bắt đầu phân tích giáo án (HTTP ${res.status}).`);
      }
      setJob(parsed.data.job);
      startPollingJob(job.jobId);
    } catch (err) {
      setUploadError((err as Error).message);
    } finally {
      setIsActionBusy(false);
    }
  };

  const handleConfirmMismatch = async () => {
    if (!job) return;
    setIsActionBusy(true);
    try {
      const res = await apiFetch(`/api/jobs/${job.jobId}/confirm-mismatch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: true }),
      });
      const parsed = await parseJsonSafe<{ job?: JobStateResponse; error?: string }>(res);
      if (!res.ok || !parsed.ok || !parsed.data?.job) {
        throw new Error(parsed.data?.error || `Không thể xác nhận (HTTP ${res.status}).`);
      }
      setJob(parsed.data.job);
      startPollingJob(job.jobId);
    } catch (err) {
      setUploadError((err as Error).message);
    } finally {
      setIsActionBusy(false);
    }
  };

  const handleUpdateProposal = async (proposalId: string, patch: Partial<IntegrationProposal>) => {
    if (!job) return;
    setIsActionBusy(true);
    try {
      const res = await apiFetch(`/api/jobs/${job.jobId}/proposals`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ proposals: [{ id: proposalId, ...patch }] }),
      });
      const parsed = await parseJsonSafe<{ job?: JobStateResponse; error?: string }>(res);
      if (!res.ok || !parsed.ok || !parsed.data?.job) {
        throw new Error(parsed.data?.error || `Không thể cập nhật nội dung tích hợp (HTTP ${res.status}).`);
      }
      setJob(parsed.data.job);
    } catch (err) {
      setUploadError((err as Error).message);
    } finally {
      setIsActionBusy(false);
    }
  };

  const handleUpdateAppendix = async (lessonId: string, patch: Partial<LessonEndAppendix>) => {
    if (!job) return;
    setIsActionBusy(true);
    try {
      const res = await apiFetch(`/api/jobs/${job.jobId}/appendix`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lessonId, ...patch }),
      });
      const parsed = await parseJsonSafe<{ job?: JobStateResponse; error?: string }>(res);
      if (!res.ok || !parsed.ok || !parsed.data?.job) {
        throw new Error(parsed.data?.error || `Không thể cập nhật Rubric / mã QR (HTTP ${res.status}).`);
      }
      setJob(parsed.data.job);
    } catch (err) {
      setUploadError((err as Error).message);
    } finally {
      setIsActionBusy(false);
    }
  };

  const handleRevalidate = async () => {
    if (!job) return;
    setIsActionBusy(true);
    try {
      const res = await apiFetch(`/api/jobs/${job.jobId}/revalidate`, {
        method: 'POST',
      });
      const parsed = await parseJsonSafe<{ job?: JobStateResponse; error?: string }>(res);
      if (!res.ok || !parsed.ok || !parsed.data?.job) {
        throw new Error(parsed.data?.error || `Lỗi khi chạy kiểm tra và sửa lỗi (HTTP ${res.status}).`);
      }
      setJob(parsed.data.job);
    } catch (err) {
      setUploadError((err as Error).message);
    } finally {
      setIsActionBusy(false);
    }
  };

  const handleDeleteJob = async () => {
    if (!job) {
      setUploadFileName(null);
      setUploadProgress(0);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    setIsActionBusy(true);
    stopPolling();
    try {
      await apiFetch(`/api/jobs/${job.jobId}`, { method: 'DELETE' });
    } catch {
      // ignore if already expired
    } finally {
      setJob(null);
      setUploadFileName(null);
      setUploadProgress(0);
      setUploadError(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setIsActionBusy(false);
    }
  };

  const handleSecureDownload = async (type: 'docx' | 'pdf') => {
    if (!job) return;
    setIsActionBusy(true);
    try {
      const res = await apiFetch(`/api/jobs/${job.jobId}/download/${type}`);
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Không thể tải tệp về.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = type === 'docx' ? job.outputDocxName : job.outputPdfName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setUploadError((err as Error).message);
    } finally {
      setIsActionBusy(false);
    }
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Editorial Hero Header */}
      <section className="mb-8 rounded-2xl border border-emerald-900/10 bg-gradient-to-br from-emerald-950 via-emerald-900 to-emerald-800 px-6 py-8 text-white sm:px-10 sm:py-10">
        <div className="max-w-3xl">
          <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-4xl text-balance">
            TÍCH HỢP NĂNG LỰC SỐ - AI
          </h1>
          <p className="mt-1.5 text-sm italic text-emerald-100 sm:text-base">
            By your side, through thick and thin.
          </p>
          <p className="mt-4 text-sm leading-relaxed text-emerald-50/90 sm:text-base">
            Công cụ hỗ trợ giáo viên THCS tích hợp chuẩn xác chỉ báo Năng lực số (Công văn 3456) và Năng lực AI vào kế hoạch bài dạy hiện có, giữ nguyên cấu trúc bảng biểu, hình ảnh và công thức gốc.
          </p>
          <p className="mt-4 text-xs text-emerald-200/90">
            Chọn môn học → Chọn khối lớp → Tải giáo án → Tích hợp → Kiểm tra và sửa lỗi → Tải về
          </p>
        </div>
      </section>

      {/* Step 1, 2, 3 Configuration & Upload Grid */}
      <section aria-label="Thiết lập và tải giáo án" className="grid gap-6 lg:grid-cols-12">
        {/* Left column: Step 1 & Step 2 */}
        <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
          <div>
            <p className="text-xs font-semibold text-emerald-800">Bước 1 · Chọn môn học</p>
            <label htmlFor="subject-select" className="mt-1.5 block text-sm font-medium text-slate-900">
              Môn học / Hoạt động giáo dục
            </label>
            <select
              id="subject-select"
              value={subjectId}
              onChange={(e) => handleSubjectChange(e.target.value)}
              disabled={job?.status === 'processing'}
              className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none disabled:bg-slate-50"
            >
              <option value="">-- Chọn môn học --</option>
              {subjects.map((subj) => (
                <option key={subj.id} value={subj.id}>
                  {subj.label}
                </option>
              ))}
            </select>

            {selectedSubject?.subSubjects && (
              <div className="mt-3">
                <label htmlFor="sub-subject-select" className="block text-xs font-medium text-slate-700">
                  Phân môn / Nội dung tích hợp
                </label>
                <select
                  id="sub-subject-select"
                  value={subSubjectId}
                  onChange={(e) => setSubSubjectId(e.target.value)}
                  disabled={job?.status === 'processing'}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-emerald-50/40 px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
                >
                  {selectedSubject.subSubjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {selectedSubject && (
              <p className="mt-2.5 text-xs leading-relaxed text-slate-600">
                <strong className="font-semibold text-emerald-950">Chiến lược tích hợp:</strong>{' '}
                {selectedSubject.integrationStrategy}
              </p>
            )}
          </div>

          <div className="border-t border-slate-100 pt-5">
            <p className="text-xs font-semibold text-emerald-800">Bước 2 · Chọn khối lớp</p>
            <label htmlFor="grade-select" className="mt-1.5 block text-sm font-medium text-slate-900">
              Khối lớp giảng dạy (THCS)
            </label>
            <select
              id="grade-select"
              value={grade}
              onChange={(e) => handleGradeChange(e.target.value)}
              disabled={job?.status === 'processing'}
              className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none disabled:bg-slate-50"
            >
              <option value="">-- Chọn khối lớp --</option>
              <option value="6">Khối 6 (NLS mức TC1 · AI lớp 6)</option>
              <option value="7">Khối 7 (NLS mức TC1 · AI lớp 7)</option>
              <option value="8">Khối 8 (NLS mức TC2 · AI lớp 8)</option>
              <option value="9">Khối 9 (NLS mức TC2 · AI lớp 9)</option>
            </select>
          </div>
        </div>

        {/* Right column: Step 3 Upload & Step 4 Action */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-emerald-800">Bước 3 · Tải giáo án lên hệ thống</p>
              <span className="text-xs text-slate-500">Chấp nhận .doc, .docx, .pdf · Tối đa 500 MB</span>
            </div>

            {!isUploadUnlocked ? (
              <div
                data-testid="upload-locked-notice"
                className="mt-3 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center"
              >
                <Lock className="h-7 w-7 text-slate-400" aria-hidden="true" />
                <p className="mt-3 text-sm font-semibold text-slate-800">
                  Chức năng tải giáo án đang tạm khóa
                </p>
                <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-600">
                  Vui lòng chọn đầy đủ <strong>Môn học</strong> (Bước 1) và <strong>Khối lớp</strong> (Bước 2) để hệ thống nạp đúng bộ chỉ báo năng lực tương ứng trước khi tải tệp.
                </p>
              </div>
            ) : (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`mt-3 rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors ${
                  isDragging
                    ? 'border-emerald-700 bg-emerald-50/70'
                    : 'border-emerald-800/30 bg-emerald-50/25 hover:border-emerald-700/60'
                }`}
              >
                <input
                  ref={fileInputRef}
                  id="lesson-file-input"
                  type="file"
                  accept=".doc,.docx,.pdf"
                  className="sr-only"
                  onChange={(e) => {
                    const selected = e.target.files?.[0];
                    if (selected) void processSelectedFile(selected);
                  }}
                />

                {!job && !isUploading && (
                  <>
                    <UploadCloud className="mx-auto h-8 w-8 text-emerald-800" aria-hidden="true" />
                    <p className="mt-3 text-sm font-semibold text-slate-900">
                      Kéo thả tệp giáo án vào đây hoặc chọn từ máy tính
                    </p>
                    <p className="mt-1 text-xs text-slate-600">
                      Hỗ trợ tải lên theo từng phần tự động đối với tệp dung lượng lớn (tối đa 500 MB)
                    </p>
                    <div className="mt-4">
                      <label
                        htmlFor="lesson-file-input"
                        className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-emerald-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-800"
                      >
                        Chọn tệp giáo án (.doc, .docx, .pdf)
                      </label>
                    </div>
                  </>
                )}

                {isUploading && (
                  <div className="mx-auto max-w-md space-y-2.5">
                    <p className="text-sm font-semibold text-emerald-950">
                      Đang tải lên: {uploadFileName}
                    </p>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-emerald-100">
                      <div
                        className="h-full bg-emerald-800 transition-all"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                    <p className="font-mono-code text-xs text-slate-600">{uploadProgress}%</p>
                  </div>
                )}

                {job && !isUploading && (
                  <div className="flex flex-col items-start justify-between gap-4 rounded-lg border border-emerald-900/15 bg-white p-4 text-left sm:flex-row sm:items-center">
                    <div className="flex items-start gap-3">
                      <FileText className="mt-0.5 h-6 w-6 shrink-0 text-emerald-800" aria-hidden="true" />
                      <div>
                        <p className="text-sm font-semibold text-slate-900 break-all">{job.originalFileName}</p>
                        <p className="mt-0.5 text-xs text-slate-600 font-mono-code">
                          <span>.{job.fileFormat.toUpperCase()}</span>
                          <span aria-hidden="true"> · </span>
                          <span>{formatFileSize(job.fileSize)}</span>
                          <span aria-hidden="true"> · </span>
                          <span>Tải lên 100%</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <label
                        htmlFor="lesson-file-input"
                        className="cursor-pointer rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Thay thế tệp
                      </label>
                      <button
                        type="button"
                        disabled={isActionBusy || job.status === 'processing'}
                        onClick={handleDeleteJob}
                        className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Xóa tệp
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Quick sample downloads */}
            {samples.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                <span>Tải nhanh giáo án Word mẫu để thử nghiệm:</span>
                {samples.map((s) => (
                  <a
                    key={s.id}
                    href={`/api/samples/${s.id}`}
                    className="font-medium text-emerald-800 underline underline-offset-2 hover:text-emerald-950"
                  >
                    {s.title}
                  </a>
                ))}
              </div>
            )}

            {uploadError && (
              <div role="alert" className="mt-3 flex items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{uploadError}</span>
                </div>
                {pendingResume && (
                  <button
                    type="button"
                    onClick={handleResumeChunkUpload}
                    className="rounded bg-red-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-800 whitespace-nowrap shrink-0"
                  >
                    Tiếp tục tải lên
                  </button>
                )}
              </div>
            )}

            {/* Optional Custom Student Storage Link for QR Generation */}
            <div className="mt-4">
              <label htmlFor="custom-storage-url" className="block text-xs font-medium text-slate-700">
                Liên kết lưu trữ sản phẩm HS cho mã QR cuối bài (tùy chọn)
              </label>
              <input
                id="custom-storage-url"
                type="url"
                value={customStorageUrl}
                onChange={(e) => setCustomStorageUrl(e.target.value)}
                disabled={job?.status === 'processing'}
                placeholder="Để trống để hệ thống tạo tự động trang nộp QR, hoặc dán link Google Drive / Padlet..."
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-800 focus:outline-none disabled:bg-slate-50"
              />
            </div>
          </div>

          {/* Step 4 Action Button */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
            <div className="text-xs text-slate-600">
              {job
                ? job.status === 'uploaded'
                  ? 'Tệp hợp lệ và đã sẵn sàng phân tích.'
                  : job.status === 'processing'
                    ? 'Hệ thống đang xử lý thực tế trên máy chủ...'
                    : job.status === 'completed'
                      ? 'Đã hoàn tất phân tích, tích hợp và kiểm tra 6 tầng.'
                      : job.status === 'needs_mismatch_confirmation'
                        ? 'Cần xác nhận thông tin môn học / khối lớp.'
                        : 'Xử lý gặp sự cố — bạn có thể thử lại ngay.'
                : 'Bước 4 · Phân tích cấu trúc và tích hợp tự động'}
            </div>

            <button
              type="button"
              disabled={!job || isUploading || isActionBusy || job.status === 'processing'}
              onClick={handleStartAnalysis}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-900 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-slate-300 whitespace-nowrap shrink-0"
            >
              {job?.status === 'processing' && <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />}
              PHÂN TÍCH VÀ TÍCH HỢP
            </button>
          </div>
        </div>
      </section>

      {/* Real-time 9-Step Processing Progress */}
      {job && (job.status === 'processing' || job.status === 'failed' || job.status === 'needs_mismatch_confirmation' || job.status === 'completed') && (
        <section aria-label="Tiến trình xử lý thực tế" className="mt-6 rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Trạng thái xử lý giáo án
            </h2>
            <span className="font-mono-code text-xs text-slate-500">
              Bước {job.currentStep}/9
            </span>
          </div>

          <ol className="mt-4 grid gap-2.5 sm:grid-cols-3">
            {job.steps.map((st) => {
              const isDone = st.status === 'completed';
              const isRunning = st.status === 'in_progress';
              const isErr = st.status === 'error';
              return (
                <li
                  key={st.step}
                  className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                    isErr
                      ? 'border-red-200 bg-red-50/70 text-red-900'
                      : isRunning
                        ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                        : isDone
                          ? 'border-emerald-900/15 bg-emerald-50/30 text-slate-800'
                          : 'border-slate-100 bg-slate-50/60 text-slate-400'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 font-semibold">
                    <span>
                      {st.step}. {st.label}
                    </span>
                    {isDone && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />}
                    {isRunning && <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin text-emerald-800" aria-hidden="true" />}
                    {isErr && <AlertCircle className="h-3.5 w-3.5 shrink-0 text-red-700" aria-hidden="true" />}
                  </div>
                  {st.detail && <p className="mt-1 text-[11px] leading-snug opacity-90">{st.detail}</p>}
                </li>
              );
            })}
          </ol>

          {/* Mismatch Confirmation Dialog Card */}
          {job.status === 'needs_mismatch_confirmation' && job.mismatchInfo && (
            <div role="alert" className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-5">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
                <div className="flex-1">
                  <h3 className="font-display text-sm font-bold text-amber-950">
                    Cảnh báo không thống nhất Môn học / Khối lớp
                  </h3>
                  <p className="mt-1 text-sm text-amber-900">{job.mismatchInfo.message}</p>
                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={isActionBusy}
                      onClick={handleConfirmMismatch}
                      className="rounded-lg bg-emerald-900 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                    >
                      Xác nhận tiếp tục tích hợp theo lựa chọn của tôi
                    </button>
                    <button
                      type="button"
                      disabled={isActionBusy}
                      onClick={handleDeleteJob}
                      className="rounded-lg border border-amber-300 bg-white px-4 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-100/60"
                    >
                      Hủy và chọn lại tệp / thông tin
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Error & Retry Card */}
          {job.status === 'failed' && job.error && (
            <div role="alert" className="mt-5 flex flex-col items-start justify-between gap-4 rounded-xl border border-red-200 bg-red-50 p-5 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
                <div>
                  <h3 className="text-sm font-bold text-red-900">Không thể hoàn tất xử lý tài liệu</h3>
                  <p className="mt-1 text-xs leading-relaxed text-red-800">{job.error}</p>
                </div>
              </div>
              <button
                type="button"
                disabled={isActionBusy}
                onClick={handleStartAnalysis}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-700 px-4 py-2 text-xs font-semibold text-white hover:bg-red-800 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Thử lại phân tích
              </button>
            </div>
          )}
        </section>
      )}

      {/* Results, Preview & 6-Tier QA Report */}
      {job && job.status === 'completed' && (
        <ResultsPreviewPanel
          job={job}
          isBusy={isActionBusy}
          onUpdateProposal={handleUpdateProposal}
          onUpdateAppendix={handleUpdateAppendix}
          onRevalidate={handleRevalidate}
          onDeleteJob={handleDeleteJob}
          onDownloadDocx={() => handleSecureDownload('docx')}
          onDownloadPdf={() => handleSecureDownload('pdf')}
        />
      )}
    </main>
  );
}
