import { useEffect, useState } from 'react';
import type { AiCompetencyCode, ComponentMatrixEntry, DomainOverview, SubjectOption } from '../shared/types.ts';
import type { SampleDescriptor } from '../server/services/sampleGenerator.ts';
import { CompetencyExplorer } from './components/CompetencyExplorer.tsx';
import { IntegrationWorkspace } from './components/IntegrationWorkspace.tsx';
import { StudentStoragePortal } from './components/StudentStoragePortal.tsx';
import { TopBar, type AppView } from './components/TopBar.tsx';
import { UsageGuide } from './components/UsageGuide.tsx';
import { apiFetch } from './utils/sessionClient.ts';

interface CompetencyCatalogPayload {
  version: string;
  sourceDocument: string;
  domains: DomainOverview[];
  components: ComponentMatrixEntry[];
  aiCodes: AiCompetencyCode[];
  subjects: SubjectOption[];
  samples: SampleDescriptor[];
}

function getInitialStorageKey(): string | null {
  if (typeof window === 'undefined') return null;
  const val = new URLSearchParams(window.location.search).get('san-pham');
  return val && val.trim() ? val.trim() : null;
}

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('workspace');
  const [storageKey, setStorageKey] = useState<string | null>(() => getInitialStorageKey());
  const [catalog, setCatalog] = useState<CompetencyCatalogPayload | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [resetSignal, setResetSignal] = useState(0);

  useEffect(() => {
    let cancelled = false;
    apiFetch('/api/competencies')
      .then(async (res) => {
        if (!res.ok) throw new Error('Không thể tải cơ sở dữ liệu năng lực số và AI.');
        return (await res.json()) as CompetencyCatalogPayload;
      })
      .then((data) => {
        if (!cancelled) setCatalog(data);
      })
      .catch((err) => {
        if (!cancelled) setLoadError((err as Error).message);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleLeavePortal = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('san-pham');
    window.history.replaceState({}, '', url.pathname + url.search);
    setStorageKey(null);
    setActiveView('workspace');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#f8faf9] text-slate-900">
      <TopBar
        activeView={activeView}
        onNavigate={(view) => {
          if (storageKey) handleLeavePortal();
          setActiveView(view);
        }}
        onResetWorkspace={() => {
          if (storageKey) handleLeavePortal();
          setResetSignal((n) => n + 1);
        }}
      />

      <div className="flex-1">
        {storageKey ? (
          <StudentStoragePortal storageKey={storageKey} onBackToApp={handleLeavePortal} />
        ) : (
          <>
            {loadError && (
              <div className="mx-auto mt-6 max-w-3xl rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                {loadError}
              </div>
            )}

            {!catalog && !loadError && (
              <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
                <div className="h-40 rounded-2xl bg-emerald-900/10" />
              </div>
            )}

            {catalog && activeView === 'workspace' && (
              <IntegrationWorkspace
                subjects={catalog.subjects}
                samples={catalog.samples}
                resetSignal={resetSignal}
              />
            )}

            {catalog && activeView === 'database' && (
              <CompetencyExplorer
                version={catalog.version}
                sourceDocument={catalog.sourceDocument}
                domains={catalog.domains}
                components={catalog.components}
                aiCodes={catalog.aiCodes}
              />
            )}

            {activeView === 'guide' && <UsageGuide />}
          </>
        )}
      </div>

      <footer className="border-t border-slate-200 bg-white py-5 text-center text-xs text-slate-500">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <span>TÍCH HỢP NĂNG LỰC SỐ - AI</span>
          <span aria-hidden="true"> · </span>
          <span className="italic">By your side, through thick and thin.</span>
          <span aria-hidden="true"> · </span>
          <span>Hệ thống tự động xóa tệp tạm sau 2 giờ</span>
        </div>
      </footer>
    </div>
  );
}
