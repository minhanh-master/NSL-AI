import { ArrowLeft, CheckCircle2, Download, ExternalLink, FileUp, FolderArchive, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { formatFileSize } from '../utils/sessionClient.ts';

interface StudentPortalMeta {
  storageKey: string;
  lessonTitle: string;
  subjectLabel: string;
  grade: number;
  fileName: string;
}

interface StudentArtifactSubmission {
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

interface StudentStoragePortalProps {
  storageKey: string;
  onBackToApp: () => void;
}

export function StudentStoragePortal({ storageKey, onBackToApp }: StudentStoragePortalProps) {
  const [meta, setMeta] = useState<StudentPortalMeta | null>(null);
  const [submissions, setSubmissions] = useState<StudentArtifactSubmission[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [studentName, setStudentName] = useState('');
  const [className, setClassName] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [note, setNote] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);

  const loadPortal = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/storage/${encodeURIComponent(storageKey)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể tải không gian lưu trữ sản phẩm.');
      setMeta(data.meta as StudentPortalMeta);
      setSubmissions(data.submissions as StudentArtifactSubmission[]);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setIsLoading(false);
    }
  }, [storageKey]);

  useEffect(() => {
    void loadPortal();
  }, [loadPortal]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!studentName.trim()) {
      setError('Vui lòng nhập Họ và tên học sinh hoặc Tên nhóm.');
      return;
    }
    if (!selectedFile && !linkUrl.trim() && !note.trim()) {
      setError('Vui lòng đính kèm tệp sản phẩm, đường dẫn hoặc nội dung ghi chú.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    setSubmitSuccess(false);
    try {
      const formData = new FormData();
      formData.append('studentName', studentName.trim());
      formData.append('className', className.trim());
      formData.append('linkUrl', linkUrl.trim());
      formData.append('note', note.trim());
      if (selectedFile) {
        formData.append('file', selectedFile);
      }

      const res = await fetch(`/api/storage/${encodeURIComponent(storageKey)}`, {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể nộp sản phẩm.');
      setSubmissions(data.submissions as StudentArtifactSubmission[]);
      setStudentName('');
      setLinkUrl('');
      setNote('');
      setSelectedFile(null);
      setSubmitSuccess(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToApp}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Quay lại không gian giáo viên
        </button>
        <span className="font-mono-code text-xs text-slate-500">Mã lưu trữ: {storageKey}</span>
      </div>

      <section className="rounded-2xl border border-emerald-900/15 bg-gradient-to-br from-emerald-950 via-emerald-900 to-emerald-800 px-6 py-7 text-white sm:px-8">
        <div className="flex items-start gap-3.5">
          <FolderArchive className="mt-1 h-7 w-7 shrink-0 text-emerald-200" aria-hidden="true" />
          <div>
            <p className="text-xs font-medium text-emerald-200">
              Cổng nộp và lưu trữ sản phẩm học tập của học sinh
            </p>
            <h1 className="mt-1 font-display text-xl font-bold tracking-tight sm:text-2xl">
              {meta?.lessonTitle || 'Sản phẩm học tập tích hợp Năng lực số & AI'}
            </h1>
            {meta && (
              <p className="mt-1.5 text-xs text-emerald-100 sm:text-sm">
                {meta.subjectLabel} · Khối {meta.grade}
              </p>
            )}
          </div>
        </div>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        {/* Submission Form */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Nộp sản phẩm mới
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            Học sinh điền thông tin nhóm/cá nhân, đính kèm tệp sản phẩm hoặc đường dẫn bài làm và ghi rõ khai báo sử dụng AI (nếu có).
          </p>

          <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
            <div>
              <label htmlFor="st-name" className="block text-xs font-semibold text-slate-800">
                Họ và tên học sinh / Tên nhóm *
              </label>
              <input
                id="st-name"
                type="text"
                required
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                placeholder="VD: Nhóm 1 - Nguyễn Minh Anh"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="st-class" className="block text-xs font-semibold text-slate-800">
                Lớp
              </label>
              <input
                id="st-class"
                type="text"
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                placeholder="VD: 8A2"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="st-file" className="block text-xs font-semibold text-slate-800">
                Tải lên tệp sản phẩm (Word, PDF, Ảnh, Slide, Video ngắn)
              </label>
              <label
                htmlFor="st-file"
                className="mt-1 flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs text-slate-700 hover:border-emerald-700"
              >
                <FileUp className="h-4 w-4 shrink-0 text-emerald-800" aria-hidden="true" />
                <span className="truncate">
                  {selectedFile ? `${selectedFile.name} (${formatFileSize(selectedFile.size)})` : 'Chọn tệp từ thiết bị...'}
                </span>
              </label>
              <input
                id="st-file"
                type="file"
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                className="sr-only"
              />
            </div>

            <div>
              <label htmlFor="st-link" className="block text-xs font-semibold text-slate-800">
                Hoặc dán đường dẫn sản phẩm (Google Drive / Canva / Padlet)
              </label>
              <input
                id="st-link"
                type="url"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="st-note" className="block text-xs font-semibold text-slate-800">
                Ghi chú &amp; Khai báo công cụ số / AI đã dùng
              </label>
              <textarea
                id="st-note"
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="VD: Nhóm tự thực hành, có kiểm chứng chéo số liệu với SGK..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-800 focus:outline-none"
              />
            </div>

            {error && (
              <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                {error}
              </p>
            )}

            {submitSuccess && (
              <p className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                Đã lưu sản phẩm vào thư mục lớp thành công!
              </p>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              {isSubmitting && <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />}
              Gửi và lưu trữ sản phẩm
            </button>
          </form>
        </section>

        {/* Submitted Artifacts Archive */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Danh sách sản phẩm đã lưu ({submissions.length})
            </h2>
            <button
              type="button"
              onClick={loadPortal}
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-900 hover:underline"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
              Làm mới
            </button>
          </div>

          {submissions.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">
              Chưa có sản phẩm nào được nộp vào thư mục bài học này. Học sinh hãy sử dụng biểu mẫu bên cạnh để nộp bài.
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {submissions.map((item) => (
                <li key={item.id} className="py-3.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-slate-900">
                      {item.studentName}
                      {item.className ? <span className="font-normal text-slate-600"> · Lớp {item.className}</span> : null}
                    </p>
                    <span className="font-mono-code text-[11px] text-slate-500">
                      {new Date(item.submittedAt).toLocaleString('vi-VN')}
                    </span>
                  </div>
                  {item.note && <p className="mt-1 text-slate-700">{item.note}</p>}
                  <div className="mt-2 flex flex-wrap items-center gap-3">
                    {item.storedFileName && (
                      <a
                        href={`/api/storage/${encodeURIComponent(storageKey)}/files/${encodeURIComponent(item.storedFileName)}`}
                        download={item.uploadedFileName || item.storedFileName}
                        className="inline-flex items-center gap-1 font-semibold text-emerald-900 hover:underline"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        {item.uploadedFileName}
                        {item.fileSize ? ` (${formatFileSize(item.fileSize)})` : ''}
                      </a>
                    )}
                    {item.linkUrl && (
                      <a
                        href={item.linkUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline"
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        Mở liên kết sản phẩm
                      </a>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
