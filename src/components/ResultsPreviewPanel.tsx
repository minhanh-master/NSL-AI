import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Edit3,
  ExternalLink,
  FileCheck2,
  QrCode,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import { type ReactNode, useState } from 'react';
import type { IntegrationProposal, JobStateResponse, LessonEndAppendix } from '../../shared/types.ts';

interface ResultsPreviewPanelProps {
  job: JobStateResponse;
  isBusy: boolean;
  onUpdateProposal: (proposalId: string, patch: Partial<IntegrationProposal>) => Promise<void>;
  onUpdateAppendix: (lessonId: string, patch: Partial<LessonEndAppendix>) => Promise<void>;
  onRevalidate: () => Promise<void>;
  onDeleteJob: () => Promise<void>;
  onDownloadDocx: () => void;
  onDownloadPdf: () => void;
}

export function ResultsPreviewPanel({
  job,
  isBusy,
  onUpdateProposal,
  onUpdateAppendix,
  onRevalidate,
  onDeleteJob,
  onDownloadDocx,
  onDownloadPdf,
}: ResultsPreviewPanelProps) {
  const [activeTab, setActiveTab] = useState<'preview' | 'qa'>('preview');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [editingAppendixId, setEditingAppendixId] = useState<string | null>(null);
  const [appendixUrlDraft, setAppendixUrlDraft] = useState('');
  const [appendixTitleDraft, setAppendixTitleDraft] = useState('');

  const proposalMap = new Map(job.proposals.map((p) => [p.id, p]));
  const report = job.validationReport;
  const summary = job.summary;
  const disabledProposals = job.proposals.filter((p) => !p.enabled);

  const startEdit = (prop: IntegrationProposal) => {
    setEditingId(prop.id);
    setEditDraft(prop.integrationText);
  };

  const saveEdit = async (propId: string) => {
    await onUpdateProposal(propId, { integrationText: editDraft });
    setEditingId(null);
  };

  return (
    <section aria-labelledby="results-heading" className="mt-8 space-y-6">
      {/* Summary Header Card */}
      <div className="rounded-xl border border-emerald-900/15 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 border-b border-slate-100 pb-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-xs font-medium text-emerald-800">
              Kết quả tích hợp Năng lực số và Năng lực AI
            </p>
            <h2 id="results-heading" className="mt-1 font-display text-xl font-bold text-slate-900 sm:text-2xl">
              {summary?.lessonTitles.join(' · ') || job.originalFileName}
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              <span>{summary?.subjectLabel}</span>
              <span aria-hidden="true"> · </span>
              <span>Khối {job.grade}</span>
              <span aria-hidden="true"> · </span>
              <span>Định dạng gốc .{job.fileFormat}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={isBusy}
              onClick={onRevalidate}
              className="inline-flex items-center gap-2 rounded-lg border border-emerald-800 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-950 transition-colors hover:bg-emerald-100 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isBusy ? 'animate-spin' : ''}`} aria-hidden="true" />
              KIỂM TRA VÀ TỰ ĐỘNG SỬA LỖI
            </button>

            <button
              type="button"
              disabled={isBusy || !job.docxReady || !report?.overallPassed}
              onClick={onDownloadDocx}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-slate-300 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              TẢI GIÁO ÁN WORD (.DOCX)
            </button>

            <button
              type="button"
              disabled={isBusy || !job.pdfReady || !report?.overallPassed}
              onClick={onDownloadPdf}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              TẢI GIÁO ÁN PDF (.PDF)
            </button>
          </div>
        </div>

        {/* Key Metrics Strip (unboxed tabular figures) */}
        <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div>
            <p className="text-xs text-slate-500">Số bài / chủ đề đã xử lý</p>
            <p className="mt-1 font-mono-code text-2xl font-semibold text-slate-900">
              {summary?.lessonsProcessed ?? 0}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Chỉ báo Năng lực số</p>
            <p className="mt-1 font-mono-code text-2xl font-semibold text-emerald-900">
              {summary?.nlsIndicatorCount ?? 0}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Mã Năng lực AI</p>
            <p className="mt-1 font-mono-code text-2xl font-semibold text-emerald-900">
              {summary?.aiCodeCount ?? 0}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Kiểm tra chất lượng 6 tầng</p>
            <p className={`mt-1 flex items-center gap-1.5 text-sm font-semibold ${report?.overallPassed ? 'text-emerald-800' : 'text-red-700'}`}>
              {report?.overallPassed ? (
                <>
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Đạt toàn bộ 6 tầng
                </>
              ) : (
                <>
                  <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Cần rà soát lỗi
                </>
              )}
            </p>
          </div>
        </div>

        {summary && summary.integratedActivities.length > 0 && (
          <div className="mt-4 border-t border-slate-100 pt-4 text-xs text-slate-600">
            <span className="font-semibold text-slate-800">Hoạt động đã bổ sung: </span>
            {summary.integratedActivities.join(' · ')}
          </div>
        )}

        {/* Warnings */}
        {(job.conversionWarnings.length > 0 || job.existingIntegrationDetected || (report && report.issues.some((i) => i.severity !== 'info'))) && (
          <div className="mt-4 space-y-2 rounded-lg border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-950">
            {job.existingIntegrationDetected && (
              <p className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
                <span>
                  Giáo án gốc đã có sẵn một số mã tích hợp ({job.existingIntegrationCodes.join(', ') || 'NLS_AI_Integration'}). Hệ thống đã kiểm tra để tránh chèn trùng lặp.
                </span>
              </p>
            )}
            {job.conversionWarnings.map((w, i) => (
              <p key={i} className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
                <span>{w}</span>
              </p>
            ))}
            {report?.issues
              .filter((iss) => iss.severity === 'error' || iss.severity === 'warning')
              .map((iss) => (
                <p key={iss.id} className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
                  <span>
                    [Tầng {iss.tier}] {iss.message}
                  </span>
                </p>
              ))}
          </div>
        )}
      </div>

      {/* Tabs + Delete Action */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Chế độ xem kết quả" className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'preview'}
            onClick={() => setActiveTab('preview')}
            className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'preview' ? 'bg-white text-emerald-950 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
            Xem trước giáo án hoàn chỉnh
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'qa'}
            onClick={() => setActiveTab('qa')}
            className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'qa' ? 'bg-white text-emerald-950 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Báo cáo kiểm tra 6 tầng
          </button>
        </div>

        <button
          type="button"
          disabled={isBusy}
          onClick={onDeleteJob}
          className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          Xóa giáo án khỏi hệ thống
        </button>
      </div>

      {/* Tab 1: Full Lesson Plan Preview */}
      {activeTab === 'preview' && (
        <div className="space-y-4">
          {disabledProposals.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
              <p className="font-semibold text-slate-900">Đề xuất đã bỏ ({disabledProposals.length}):</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {disabledProposals.map((dp) => (
                  <button
                    key={dp.id}
                    type="button"
                    disabled={isBusy}
                    onClick={() => onUpdateProposal(dp.id, { enabled: true })}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-emerald-700 hover:text-emerald-900"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    Khôi phục {dp.nlsCode} ({dp.activityTitle})
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-10 shadow-xs">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4 text-xs text-slate-500">
              <span>Bản xem trước đồng bộ với tệp xuất · Văn bản gốc màu đen · Nội dung tích hợp chữ in nghiêng màu xanh lá (#008000)</span>
              <span className="font-mono-code">Style: NLS_AI_Integration · Times New Roman 12pt</span>
            </div>

            <div className="mx-auto max-w-4xl space-y-2.5 font-doc-serif text-[15.5px] leading-relaxed text-slate-900">
              {(() => {
                const renderIntegratedBox = (block: (typeof job.previewBlocks)[number]) => {
                  const prop = block.proposalId ? proposalMap.get(block.proposalId) : undefined;
                  const isEditing = editingId === block.proposalId;
                  const isObjectives = prop?.placement === 'objectives';
                  const nlsCodesInText = isObjectives
                    ? Array.from(new Set(block.text.match(/\b[1-6]\.[1-4]\.TC[12][a-d]\b/g) ?? []))
                    : [];
                  const aiCodesInText = isObjectives
                    ? Array.from(new Set(block.text.match(/\b[6-9]\.[A-D][1-5]\.(?:MR)?\d+\b/g) ?? []))
                    : [];
                  const displayNls = nlsCodesInText.length > 0 ? nlsCodesInText.join(', ') : block.nlsCode;
                  const displayAi =
                    aiCodesInText.length > 0 ? aiCodesInText.join(', ') : block.aiCode || null;

                  return (
                    <div
                      key={block.id}
                      className={
                        block.inTable
                          ? 'rounded-lg border border-emerald-700/25 bg-emerald-50/60 p-3.5'
                          : 'my-3 rounded-lg border border-emerald-700/25 bg-emerald-50/50 p-4'
                      }
                    >
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-emerald-900/10 pb-2 font-sans text-xs">
                        <span className="font-medium text-emerald-950">
                          {block.activityTitle} · Mã NLS: <span className="font-mono-code font-semibold">{displayNls}</span>
                          {displayAi ? (
                            <>
                              {' '}· Mã AI: <span className="font-mono-code font-semibold">{displayAi}</span>
                            </>
                          ) : null}
                        </span>

                        {prop && (
                          <div className="flex items-center gap-2">
                            {!isEditing && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => startEdit(prop)}
                                className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-emerald-900 hover:bg-emerald-100"
                              >
                                <Edit3 className="h-3 w-3" aria-hidden="true" />
                                Chỉnh sửa
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => onUpdateProposal(prop.id, { enabled: false })}
                              className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-slate-600 hover:bg-red-50 hover:text-red-700"
                            >
                              Bỏ đề xuất
                            </button>
                          </div>
                        )}
                      </div>

                      <p className="mb-1.5 font-doc-serif text-[16px] font-bold italic text-[#008000]">
                        {block.headingLabel || 'Tích hợp năng lực số và AI'}
                      </p>

                      {isEditing && prop ? (
                        <div className="space-y-2.5 font-sans">
                          <label htmlFor={`edit-${prop.id}`} className="sr-only">
                            Chỉnh sửa nội dung tích hợp
                          </label>
                          <textarea
                            id={`edit-${prop.id}`}
                            rows={5}
                            value={editDraft}
                            onChange={(e) => setEditDraft(e.target.value)}
                            className="w-full rounded-lg border border-emerald-700/40 bg-white p-3 font-doc-serif text-sm italic text-[#008000] focus:border-emerald-800 focus:outline-none"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => saveEdit(prop.id)}
                              className="rounded-md bg-emerald-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                            >
                              Lưu và cập nhật tệp
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              Hủy
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="whitespace-pre-line font-doc-serif text-[16px] italic text-[#008000]">
                          {block.text}
                        </div>
                      )}

                      {prop?.rationale && (
                        <p className="mt-2 font-sans text-[11px] text-slate-600">
                          Cơ sở sư phạm: {prop.rationale}
                        </p>
                      )}
                    </div>
                  );
                };

                const renderAppendixBox = (appx: LessonEndAppendix, keyId: string) => {
                  const isEditingAppx = editingAppendixId === appx.lessonId;
                  return (
                    <div
                      key={keyId}
                      data-testid={`appendix-card-${appx.lessonId}`}
                      className="my-5 rounded-xl border border-emerald-800/25 bg-emerald-50/35 p-5 font-sans"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-900/10 pb-3">
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-900">
                            Phụ lục cuối giáo án · {appx.lessonTitle}
                          </p>
                          <h3 className="mt-0.5 font-doc-serif text-[16px] font-bold italic text-[#008000]">
                            {appx.rubricTitle}
                          </h3>
                        </div>
                        {!isEditingAppx && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setEditingAppendixId(appx.lessonId);
                              setAppendixUrlDraft(appx.storageUrl);
                              setAppendixTitleDraft(appx.rubricTitle);
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-emerald-800/30 bg-white px-2.5 py-1 text-xs font-medium text-emerald-900 hover:bg-emerald-50"
                          >
                            <Edit3 className="h-3 w-3" aria-hidden="true" />
                            Đổi link lưu trữ / Chỉnh Rubric
                          </button>
                        )}
                      </div>

                      {isEditingAppx && (
                        <div className="mt-3 space-y-3 rounded-lg border border-emerald-700/30 bg-white p-3.5 text-xs">
                          <div>
                            <label htmlFor={`rubric-title-${appx.lessonId}`} className="block font-semibold text-slate-800">
                              Tiêu đề Rubric chấm sản phẩm
                            </label>
                            <input
                              id={`rubric-title-${appx.lessonId}`}
                              type="text"
                              value={appendixTitleDraft}
                              onChange={(e) => setAppendixTitleDraft(e.target.value)}
                              className="mt-1 w-full rounded border border-slate-300 px-3 py-1.5 text-slate-900 focus:border-emerald-800 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label htmlFor={`qr-url-${appx.lessonId}`} className="block font-semibold text-slate-800">
                              Liên kết nơi lưu trữ sản phẩm học sinh (mã QR sẽ tự cập nhật)
                            </label>
                            <input
                              id={`qr-url-${appx.lessonId}`}
                              type="url"
                              value={appendixUrlDraft}
                              onChange={(e) => setAppendixUrlDraft(e.target.value)}
                              className="mt-1 w-full rounded border border-slate-300 px-3 py-1.5 text-slate-900 focus:border-emerald-800 focus:outline-none"
                            />
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={async () => {
                                await onUpdateAppendix(appx.lessonId, {
                                  rubricTitle: appendixTitleDraft,
                                  storageUrl: appendixUrlDraft,
                                });
                                setEditingAppendixId(null);
                              }}
                              className="rounded-md bg-emerald-900 px-3 py-1.5 font-semibold text-white hover:bg-emerald-800"
                            >
                              Lưu và tạo lại QR / DOCX / PDF
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingAppendixId(null)}
                              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
                            >
                              Hủy
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Rubric Table */}
                      <div className="mt-3 overflow-x-auto rounded-lg border border-slate-300 bg-white">
                        <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                          <thead>
                            <tr className="bg-[#ECFDF5] font-bold text-[#064E3B]">
                              <th className="border-b border-slate-300 px-3 py-2">Tiêu chí đánh giá</th>
                              <th className="border-b border-l border-slate-300 px-3 py-2">Mức Tốt (9–10 đ)</th>
                              <th className="border-b border-l border-slate-300 px-3 py-2">Mức Khá (7–8 đ)</th>
                              <th className="border-b border-l border-slate-300 px-3 py-2">Mức Đạt (5–6 đ)</th>
                              <th className="border-b border-l border-slate-300 px-3 py-2">Cần cố gắng (&lt; 5 đ)</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 text-slate-800">
                            {appx.criteria.map((row, rIdx) => (
                              <tr key={rIdx} className="align-top">
                                <td className="px-3 py-2">
                                  <p className="font-semibold text-slate-900">{row.criterionName}</p>
                                  <p className="mt-0.5 text-[11px] text-slate-500">Trọng số: {row.weight}</p>
                                </td>
                                <td className="border-l border-slate-200 px-3 py-2">{row.levelExcellent}</td>
                                <td className="border-l border-slate-200 px-3 py-2">{row.levelGood}</td>
                                <td className="border-l border-slate-200 px-3 py-2">{row.levelPass}</td>
                                <td className="border-l border-slate-200 px-3 py-2">{row.levelNeedsWork}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {/* QR Code Storage Box */}
                      <div className="mt-4 flex flex-col items-start gap-4 rounded-lg border border-emerald-900/15 bg-white p-4 sm:flex-row sm:items-center">
                        {appx.qrDataUrl ? (
                          <img
                            src={appx.qrDataUrl}
                            alt={`Mã QR lưu trữ sản phẩm ${appx.lessonTitle}`}
                            className="h-32 w-32 shrink-0 rounded border border-slate-200 bg-white p-1"
                          />
                        ) : (
                          <div className="flex h-32 w-32 shrink-0 items-center justify-center rounded border border-slate-200 bg-slate-50">
                            <QrCode className="h-12 w-12 text-emerald-800" aria-hidden="true" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <h4 className="font-doc-serif text-[15px] font-bold italic text-[#008000]">
                            {appx.storageTitle}
                          </h4>
                          <p className="font-doc-serif text-sm italic text-[#008000]">{appx.storageNote}</p>
                          <div className="pt-1">
                            <a
                              href={appx.storageUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 break-all text-xs font-semibold text-emerald-900 underline underline-offset-2 hover:text-emerald-700"
                            >
                              <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              {appx.storageUrl}
                            </a>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                };

                const nodes: ReactNode[] = [];
                let idx = 0;
                while (idx < job.previewBlocks.length) {
                  const blk = job.previewBlocks[idx];
                  if (blk.kind === 'original_table_row') {
                    const tIdx = blk.tableIndex ?? -1;
                    const tableGroup: typeof job.previewBlocks = [];
                    while (
                      idx < job.previewBlocks.length &&
                      ((job.previewBlocks[idx].kind === 'original_table_row' &&
                        (job.previewBlocks[idx].tableIndex ?? -1) === tIdx) ||
                        (job.previewBlocks[idx].kind === 'integrated' &&
                          job.previewBlocks[idx].inTable &&
                          (job.previewBlocks[idx].tableIndex ?? -1) === tIdx))
                    ) {
                      tableGroup.push(job.previewBlocks[idx]);
                      idx++;
                    }
                    const colCount = Math.max(
                      1,
                      ...tableGroup.map((row) => (row.cells ? row.cells.length : 1)),
                    );

                    nodes.push(
                      <div key={`tbl_wrap_${blk.id}`} className="my-3 overflow-x-auto rounded-lg border border-slate-300">
                        <table className="w-full min-w-[460px] border-collapse text-left text-[15px]">
                          <tbody>
                            {tableGroup.map((rowBlock) => {
                              if (rowBlock.kind === 'integrated') {
                                return (
                                  <tr key={rowBlock.id} className="border-t border-slate-300 bg-white">
                                    <td colSpan={colCount} className="p-2.5">
                                      {renderIntegratedBox(rowBlock)}
                                    </td>
                                  </tr>
                                );
                              }
                              const cells = rowBlock.cells ?? [rowBlock.text];
                              return (
                                <tr
                                  key={rowBlock.id}
                                  className={`border-t first:border-t-0 border-slate-300 align-top ${
                                    rowBlock.isTableHeader ? 'bg-slate-50 font-bold text-slate-950' : 'bg-white'
                                  }`}
                                >
                                  {cells.map((cellTxt, cIdx) => (
                                    <td
                                      key={cIdx}
                                      className="border-l first:border-l-0 border-slate-300 px-3.5 py-2.5 whitespace-pre-line"
                                    >
                                      {cellTxt}
                                    </td>
                                  ))}
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>,
                    );
                    continue;
                  }

                  if (blk.kind === 'original') {
                    nodes.push(
                      <div key={blk.id} className={blk.isHeading ? 'pt-3 font-bold text-slate-950' : ''}>
                        <p>{blk.text}</p>
                        {(blk.hasFormula || blk.hasImage) && (
                          <p className="mt-0.5 font-sans text-[11px] text-slate-500">
                            {blk.hasFormula ? '[Công thức OMML/OLE được giữ nguyên trong tệp Word] ' : ''}
                            {blk.hasImage ? '[Hình ảnh/Sơ đồ gốc được giữ nguyên trong tệp Word]' : ''}
                          </p>
                        )}
                      </div>,
                    );
                    idx++;
                    continue;
                  }

                  if (blk.kind === 'appendix_rubric_qr' && blk.appendix) {
                    nodes.push(renderAppendixBox(blk.appendix, blk.id));
                    idx++;
                    continue;
                  }

                  nodes.push(renderIntegratedBox(blk));
                  idx++;
                }
                return nodes;
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: 6-Tier QA Report */}
      {activeTab === 'qa' && report && (
        <div className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2">
            {report.tiers.map((tier) => (
              <div key={tier.tier} className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-slate-900">{tier.name}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">{tier.details}</p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-semibold whitespace-nowrap shrink-0 ${
                      tier.passed ? 'text-emerald-800' : 'text-red-700'
                    }`}
                  >
                    {tier.passed ? (
                      <>
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        Đạt
                      </>
                    ) : (
                      <>
                        <XCircle className="h-4 w-4" aria-hidden="true" />
                        Chưa đạt
                      </>
                    )}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-2.5 text-xs text-slate-500 font-mono-code">
                  <span>Đã kiểm: {tier.checkedCount}</span>
                  <span aria-hidden="true">·</span>
                  <span>Lỗi: {tier.errorCount}</span>
                  <span aria-hidden="true">·</span>
                  <span>Cảnh báo: {tier.warningCount}</span>
                  <span aria-hidden="true">·</span>
                  <span>Tự động sửa: {tier.autoFixedCount}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 bg-slate-50 px-5 py-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Đối chiếu bảo toàn tài liệu gốc và định dạng đầu ra
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  <tr>
                    <td className="px-5 py-3 font-medium">Toàn bộ văn bản gốc &amp; thứ tự đề mục</td>
                    <td className="px-5 py-3 font-semibold text-right">
                      {report.originalVsOutputDiff.originalParagraphsPreserved ? 'Bảo toàn 100%' : 'Phát hiện sai lệch'}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-5 py-3 font-medium">Bảng biểu gốc (Table XML)</td>
                    <td className="px-5 py-3 font-semibold text-right">
                      {report.originalVsOutputDiff.originalTablesPreserved
                        ? `Bảo toàn 100%${report.originalVsOutputDiff.addedRubricTables ? ` (+${report.originalVsOutputDiff.addedRubricTables} bảng Rubric)` : ''}`
                        : 'Phát hiện sai lệch'}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-5 py-3 font-medium">Hình ảnh, hình vẽ &amp; mã băm tài nguyên (SHA-256)</td>
                    <td className="px-5 py-3 font-semibold text-right">
                      {report.originalVsOutputDiff.originalImagesPreserved
                        ? `Bảo toàn 100%${report.originalVsOutputDiff.addedQrImages ? ` (+${report.originalVsOutputDiff.addedQrImages} mã QR)` : ''}`
                        : 'Phát hiện sai lệch'}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-5 py-3 font-medium">Công thức Toán/Lí/Hóa (OMML/OLE)</td>
                    <td className="px-5 py-3 font-semibold text-right">
                      {report.originalVsOutputDiff.originalEquationsPreserved ? 'Bảo toàn 100%' : 'Phát hiện sai lệch'}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-5 py-3 font-medium">Header, Footer, Hyperlink &amp; Bookmark</td>
                    <td className="px-5 py-3 font-semibold text-right">
                      {report.originalVsOutputDiff.originalHeadersFootersPreserved ? 'Bảo toàn 100%' : 'Phát hiện sai lệch'}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-5 py-3 font-medium">Style NLS_AI_Integration (Times New Roman 12pt Italic #008000)</td>
                    <td className="px-5 py-3 font-semibold text-right font-mono-code">
                      {report.originalVsOutputDiff.styleAppliedCorrectly
                        ? `Hợp lệ (${report.originalVsOutputDiff.insertedIntegrationParagraphs} đoạn)`
                        : 'Chưa đúng chuẩn'}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-5 py-3 font-medium">Khả năng mở tệp DOCX và PDF đầu ra</td>
                    <td className="px-5 py-3 font-semibold text-right">
                      DOCX: {report.originalVsOutputDiff.docxReadable ? 'Hợp lệ' : 'Lỗi'} · PDF:{' '}
                      {report.originalVsOutputDiff.pdfReadable ? 'Hợp lệ' : 'Lỗi'}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
