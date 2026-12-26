import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { AiCompetencyCode, ComponentMatrixEntry, DomainOverview, GradeLevel } from '../../shared/types.ts';

interface CompetencyExplorerProps {
  version: string;
  sourceDocument: string;
  domains: DomainOverview[];
  components: ComponentMatrixEntry[];
  aiCodes: AiCompetencyCode[];
}

const RELATION_LABELS: Record<string, string> = {
  truc_tiep: 'Trực tiếp',
  bo_tro: 'Bổ trợ',
  gian_tiep: 'Gián tiếp',
  bo_tro_truc_tiep: 'Bổ trợ → Trực tiếp',
};

export function CompetencyExplorer({
  version,
  sourceDocument,
  domains,
  components,
  aiCodes,
}: CompetencyExplorerProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDomain, setSelectedDomain] = useState<number | 'all'>('all');
  const [selectedGrade, setSelectedGrade] = useState<GradeLevel | 'all'>('all');
  const [showOnlyExtended, setShowOnlyExtended] = useState(false);

  const aiCodeMap = useMemo(() => new Map(aiCodes.map((a) => [a.code, a])), [aiCodes]);

  const filteredComponents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return components.filter((comp) => {
      if (selectedDomain !== 'all' && comp.domainId !== selectedDomain) return false;
      if (showOnlyExtended && selectedGrade !== 'all') {
        if (comp.aiCodesByGrade[selectedGrade].extended.length === 0) return false;
      }
      if (!q) return true;
      const inTitle = comp.componentName.toLowerCase().includes(q) || comp.componentId.includes(q);
      const inNls = [...comp.tc1Indicators, ...comp.tc2Indicators].some(
        (ind) => ind.code.toLowerCase().includes(q) || ind.description.toLowerCase().includes(q),
      );
      const inAi = ([6, 7, 8, 9] as GradeLevel[]).some((g) =>
        [...comp.aiCodesByGrade[g].core, ...comp.aiCodesByGrade[g].extended].some((c) =>
          c.toLowerCase().includes(q),
        ),
      );
      return inTitle || inNls || inAi;
    });
  }, [components, searchQuery, selectedDomain, selectedGrade, showOnlyExtended]);

  const needsReviewCount = useMemo(() => {
    const nlsReview = components
      .flatMap((c) => [...c.tc1Indicators, ...c.tc2Indicators])
      .filter((i) => i.verificationStatus === 'needs_review').length;
    const aiReview = aiCodes.filter((a) => a.verificationStatus === 'needs_review').length;
    return { nlsReview, aiReview };
  }, [components, aiCodes]);

  return (
    <section aria-labelledby="db-heading" className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8 border-b border-slate-200 pb-6">
        <p className="text-xs font-medium text-emerald-800">
          Cơ sở dữ liệu chuyên môn · Phiên bản {version}
        </p>
        <h2 id="db-heading" className="mt-1 font-display text-2xl font-bold text-slate-900 sm:text-3xl">
          Ma trận đối chiếu Năng lực số – Năng lực AI cấp THCS
        </h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600">
          Nguồn chuẩn hóa từ {sourceDocument}. Bao gồm đầy đủ 6 miền năng lực số, 24 năng lực thành phần (mức TC1 cho Lớp 6–7 và TC2 cho Lớp 8–9) và hệ thống mã YCCD AI theo 4 mạch A, B, C, D.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 font-mono-code">
          <span>6 miền NLS</span>
          <span aria-hidden="true">·</span>
          <span>24 năng lực thành phần</span>
          <span aria-hidden="true">·</span>
          <span>{aiCodes.length} mã AI theo khối 6–9</span>
          <span aria-hidden="true">·</span>
          <span>{needsReviewCount.nlsReview} chỉ báo NLS &amp; {needsReviewCount.aiReview} mã AI gắn nhãn Cần đối chiếu</span>
        </div>
      </div>

      {/* Domain Overview Matrix */}
      <div className="mb-8 overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 bg-emerald-50/70 px-5 py-3">
          <h3 className="text-sm font-semibold text-emerald-950">
            I. Ma trận tổng quan 6 miền Năng lực số ↔ 4 mạch Năng lực AI
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Miền năng lực số</th>
                <th className="px-4 py-3">Mạch AI chính</th>
                <th className="px-4 py-3">Mức độ</th>
                <th className="px-4 py-3">Trọng tâm đối chiếu</th>
                <th className="px-4 py-3">Lưu ý sư phạm</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {domains.map((dom) => (
                <tr key={dom.domainId} className="hover:bg-emerald-50/30">
                  <td className="px-4 py-3 font-medium text-slate-900">
                    {dom.domainId}. {dom.domainName}
                  </td>
                  <td className="px-4 py-3 font-mono-code text-xs text-emerald-900">{dom.aiStrands}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{dom.relationLabel}</td>
                  <td className="px-4 py-3 text-xs leading-relaxed">{dom.focusSummary}</td>
                  <td className="px-4 py-3 text-xs leading-relaxed text-slate-600">{dom.integrationCaution}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Filters */}
      <div className="mb-6 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <label htmlFor="db-search" className="sr-only">Tìm mã năng lực hoặc từ khóa</label>
          <input
            id="db-search"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm theo mã (1.2.TC1a, 6.A1.3...) hoặc từ khóa..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label htmlFor="db-domain-filter" className="sr-only">Lọc theo miền</label>
            <select
              id="db-domain-filter"
              value={selectedDomain}
              onChange={(e) => setSelectedDomain(e.target.value === 'all' ? 'all' : Number(e.target.value))}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-emerald-700 focus:outline-none"
            >
              <option value="all">Tất cả 6 miền NLS</option>
              {domains.map((d) => (
                <option key={d.domainId} value={d.domainId}>
                  Miền {d.domainId}. {d.domainName}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(['all', 6, 7, 8, 9] as const).map((g) => (
              <button
                key={String(g)}
                type="button"
                onClick={() => setSelectedGrade(g)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  selectedGrade === g
                    ? 'bg-white text-emerald-950 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {g === 'all' ? 'Mọi khối' : `Lớp ${g}`}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={showOnlyExtended}
              onChange={(e) => setShowOnlyExtended(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-emerald-800 focus:ring-emerald-700"
            />
            <span>Có mã mở rộng (MR)</span>
          </label>
        </div>
      </div>

      {/* Detailed 24 Component Cards */}
      <div className="space-y-4">
        {filteredComponents.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Không tìm thấy năng lực thành phần nào khớp với bộ lọc hiện tại.
          </div>
        ) : (
          filteredComponents.map((comp) => {
            const showTc1 = selectedGrade === 'all' || selectedGrade === 6 || selectedGrade === 7;
            const showTc2 = selectedGrade === 'all' || selectedGrade === 8 || selectedGrade === 9;
            const gradesToShow: GradeLevel[] =
              selectedGrade === 'all' ? [6, 7, 8, 9] : [selectedGrade];

            return (
              <article key={comp.componentId} className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <p className="text-xs text-slate-500">
                      Miền {comp.domainId}. {comp.domainName} · {comp.sourceRef}
                    </p>
                    <h4 className="mt-0.5 font-display text-base font-semibold text-slate-900">
                      {comp.componentId}. {comp.componentName}
                    </h4>
                  </div>
                  <div className="text-xs text-slate-600">
                    Liên hệ AI: <span className="font-semibold text-emerald-900">{RELATION_LABELS[comp.relationStrength]}</span>
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono-code text-slate-700">{comp.aiStrandsSummary}</span>
                  </div>
                </div>

                <p className="mt-3 text-xs leading-relaxed text-slate-600">
                  <strong className="font-semibold text-slate-800">Trọng tâm AI:</strong> {comp.aiFocus}
                </p>

                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  {showTc1 && (
                    <div className="rounded-lg bg-slate-50/80 p-3.5">
                      <p className="mb-2 text-xs font-semibold text-emerald-950">
                        Lớp 6–7 (Mức TC1)
                      </p>
                      <ul className="space-y-2 text-xs leading-relaxed text-slate-700">
                        {comp.tc1Indicators.map((ind) => (
                          <li key={ind.code}>
                            <span className="font-mono-code font-semibold text-emerald-900">{ind.code}</span>{' '}
                            <span>{ind.description}</span>
                            {ind.verificationStatus === 'needs_review' && (
                              <span className="ml-1.5 text-[11px] font-medium text-amber-700">
                                [Cần đối chiếu: {ind.reviewNote}]
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {showTc2 && (
                    <div className="rounded-lg bg-slate-50/80 p-3.5">
                      <p className="mb-2 text-xs font-semibold text-emerald-950">
                        Lớp 8–9 (Mức TC2)
                      </p>
                      <ul className="space-y-2 text-xs leading-relaxed text-slate-700">
                        {comp.tc2Indicators.map((ind) => (
                          <li key={ind.code}>
                            <span className="font-mono-code font-semibold text-emerald-900">{ind.code}</span>{' '}
                            <span>{ind.description}</span>
                            {ind.verificationStatus === 'needs_review' && (
                              <span className="ml-1.5 text-[11px] font-medium text-amber-700">
                                [Cần đối chiếu: {ind.reviewNote}]
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                <div className="mt-4 border-t border-slate-100 pt-3">
                  <p className="mb-2 text-xs font-semibold text-slate-800">Mã YCCD AI tương ứng theo khối lớp</p>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    {gradesToShow.map((g) => {
                      const group = comp.aiCodesByGrade[g];
                      return (
                        <div key={g} className="rounded-lg border border-slate-100 bg-emerald-50/30 px-3 py-2 text-xs">
                          <p className="font-semibold text-emerald-950">Lớp {g}</p>
                          <p className="mt-1 font-mono-code text-slate-800">
                            Cốt lõi: {group.core.length > 0 ? group.core.join(', ') : 'Không có'}
                          </p>
                          {group.extended.length > 0 && (
                            <p className="mt-0.5 font-mono-code text-amber-800">
                              MR: {group.extended.join(', ')}
                            </p>
                          )}
                          {group.core.some((c) => aiCodeMap.get(c)?.verificationStatus === 'needs_review') && (
                            <p className="mt-1 text-[11px] text-slate-500">
                              Trạng thái: Cần đối chiếu mô tả gốc Khung AI
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}
