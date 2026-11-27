import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  CalendarClock,
  ClipboardCheck,
  FolderUp,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import {
  api,
  clearAuthSession,
  getStoredToken,
  getStoredUser,
  saveAuthSession,
} from './api';
import {
  GlassButton,
  GlassCard,
  GlassInput,
  GlassModal,
  GlassNavigation,
  GlassSkeleton,
} from './components/glass';
import TopicChat from './components/TopicChat';
import Dashboard from './pages/Dashboard';
import GapReport from './pages/GapReport';
import LandingPage from './pages/landing/LandingPage';
import Login from './pages/Login';
import Quiz from './pages/Quiz';
import RevisionPlan from './pages/RevisionPlan';
import Upload from './pages/Upload';

const normalizeRoutePath = (pathname) => {
  if (!pathname || pathname === '/') return '/';
  const cleaned = pathname.replace(/\/+$/, '') || '/';
  if (cleaned === '/login' || cleaned === '/register' || cleaned === '/app') {
    return cleaned;
  }
  return '/';
};

const NAV_TABS = [
  { id: 'upload', label: 'Upload & Map', icon: FolderUp },
  { id: 'quiz', label: 'Quiz', icon: ClipboardCheck },
  { id: 'gap-report', label: 'Gap Report', icon: Stethoscope },
  { id: 'revision-plan', label: 'Revision Plan', icon: CalendarClock },
  { id: 'dashboard', label: 'Progress', icon: BarChart3 },
];

const PAGE_TITLES = {
  upload: 'Upload & Topic Map | GapFinder AI',
  quiz: 'Diagnostic Quiz | GapFinder AI',
  'gap-report': 'Gap Report Diagnosis | GapFinder AI',
  'revision-plan': 'Adaptive Revision Plan | GapFinder AI',
  dashboard: 'Progress Dashboard | GapFinder AI',
};

export default function App() {
  const [token, setToken] = useState(getStoredToken);
  const [user, setUser] = useState(getStoredUser);
  const [routePath, setRoutePath] = useState(() => normalizeRoutePath(window.location.pathname));

  const navigateRoute = useCallback((nextPath) => {
    const normalized = normalizeRoutePath(nextPath);
    if (window.location.pathname !== normalized) {
      window.history.pushState({}, '', normalized);
    }
    setRoutePath(normalized);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setRoutePath(normalizeRoutePath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const [activeTab, setActiveTabState] = useState(() => {
    try {
      return localStorage.getItem('gapfinder_active_tab') || 'upload';
    } catch {
      return 'upload';
    }
  });
  const setActiveTab = useCallback((tab) => {
    setActiveTabState(tab);
    try {
      localStorage.setItem('gapfinder_active_tab', tab);
    } catch {}
  }, []);
  const [selectedDocIds, setSelectedDocIds] = useState([]);
  const [initialLoading, setInitialLoading] = useState(false);

  const [documents, setDocuments] = useState([]);
  const [topics, setTopics] = useState([]);
  const [gapReport, setGapReport] = useState(null);
  const [revisionPlan, setRevisionPlan] = useState(null);
  const [dashboardData, setDashboardData] = useState(null);
  const [ragStatus, setRagStatus] = useState(null);

  const [chatOpen, setChatOpen] = useState(false);
  const [chatTopic, setChatTopic] = useState(null);
  const [pendingQuizTopicIds, setPendingQuizTopicIds] = useState(null);

  const [ragModalOpen, setRagModalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);
  const [themePref, setThemePref] = useState(() => {
    try {
      return localStorage.getItem('color-scheme') || 'dark';
    } catch {
      return 'dark';
    }
  });

  const applyThemePreference = (nextTheme) => {
    setThemePref(nextTheme);
    const meta = document.querySelector('meta[name="color-scheme"]');
    const resolved = nextTheme === 'light' ? 'light' : 'dark';
    if (meta) meta.content = resolved;
    try {
      if (nextTheme === 'light') {
        localStorage.setItem('color-scheme', 'light');
      } else {
        localStorage.removeItem('color-scheme');
      }
    } catch {}
  };

  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === 'color-scheme') {
        applyThemePreference(e.newValue === 'light' ? 'light' : 'dark');
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    if (routePath === '/') {
      document.title = 'GapFinder AI — Stop Studying Everything. Master What Matters.';
    } else if (!user || routePath === '/login' || routePath === '/register') {
      document.title =
        routePath === '/register'
          ? 'Create Account | GapFinder AI'
          : 'Sign In | GapFinder AI';
    } else {
      document.title = PAGE_TITLES[activeTab] || 'GapFinder AI';
    }
  }, [activeTab, routePath, user]);

  const refreshAll = useCallback(async () => {
    if (!token) return null;
    try {
      const [docsRes, topicsRes, gapRes, planRes, dashRes, ragRes] = await Promise.all([
        api.listDocuments(),
        api.listTopics(),
        api.getGapReport(),
        api.getLatestRevisionPlan(),
        api.getDashboard(),
        api.getRagStatus(),
      ]);
      setDocuments(docsRes.documents || []);
      setTopics(topicsRes.topics || []);
      setGapReport(gapRes);
      setRevisionPlan(planRes.plan || null);
      setDashboardData(dashRes);
      setRagStatus(ragRes);
      return { docs: docsRes.documents || [], gap: gapRes };
    } catch (err) {
      if (err.status === 401) {
        clearAuthSession();
        setToken('');
        setUser(null);
      }
      return null;
    }
  }, [token]);

  useEffect(() => {
    if (!token) return;
    setInitialLoading(true);
    api
      .me()
      .then((meUser) => {
        setUser(meUser);
        return refreshAll();
      })
      .then((res) => {
        if (res && res.docs.length === 0) {
          setActiveTab('upload');
        }
      })
      .catch(() => {
        clearAuthSession();
        setToken('');
        setUser(null);
      })
      .finally(() => {
        setInitialLoading(false);
      });
  }, [token, refreshAll]);

  const handleAuthSuccess = (newToken, newUser) => {
    saveAuthSession(newToken, newUser);
    setToken(newToken);
    setUser(newUser);
    setActiveTab('upload');
    navigateRoute('/app');
  };

  const handleLogout = () => {
    clearAuthSession();
    setToken('');
    setUser(null);
    setDocuments([]);
    setTopics([]);
    setGapReport(null);
    setRevisionPlan(null);
    setDashboardData(null);
    navigateRoute('/');
  };

  const handleAskTopic = (topicObj) => {
    setChatTopic(topicObj);
    setChatOpen(true);
  };

  const handleRetestTopic = (topicId) => {
    setPendingQuizTopicIds([topicId]);
    setActiveTab('quiz');
  };

  const handleSaveApiKey = async (e) => {
    e.preventDefault();
    setSavingConfig(true);
    try {
      const nextStatus = await api.updateRagConfig(apiKeyInput);
      setRagStatus(nextStatus);
      setSettingsOpen(false);
    } finally {
      setSavingConfig(false);
    }
  };

  const isAuthenticated = Boolean(token && user);

  if (routePath === '/') {
    return (
      <LandingPage
        isAuthenticated={isAuthenticated}
        onSignIn={() => navigateRoute('/login')}
        onGetStarted={() => navigateRoute('/register')}
        onOpenDashboard={() => navigateRoute('/app')}
      />
    );
  }

  if (!isAuthenticated) {
    return (
      <Login
        initialMode={routePath === '/register' ? 'register' : 'login'}
        onAuthSuccess={handleAuthSuccess}
        onBackToHome={() => navigateRoute('/')}
      />
    );
  }

  return (
    <div className="ambient-canvas h-dvh overflow-hidden flex flex-col">
      <a href="#main-content" className="skip-link visually-hidden">
        Skip to main content
      </a>

      <GlassNavigation
        user={user}
        ragStatus={ragStatus}
        tabs={NAV_TABS}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        chatOpen={chatOpen}
        onToggleChat={() => setChatOpen((prev) => !prev)}
        onOpenRagModal={() => setRagModalOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onLogout={handleLogout}
        onGoHome={() => navigateRoute('/')}
      />

      {/* Main Content Workspace + AI Explain Topic Panel */}
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-[1440px] px-3 sm:px-6 py-6">
        {initialLoading && documents.length === 0 ? (
          <div className="space-y-4">
            <GlassSkeleton className="h-16 w-2/3" />
            <div className="grid gap-4 sm:grid-cols-3">
              <GlassSkeleton className="h-28" />
              <GlassSkeleton className="h-28" />
              <GlassSkeleton className="h-28" />
            </div>
            <GlassSkeleton className="h-72" />
          </div>
        ) : (
          <div className={`grid gap-6 ${chatOpen ? 'xl:grid-cols-12' : ''}`}>
            <main
              id="main-content"
              tabIndex={-1}
              className={`${chatOpen ? 'xl:col-span-8 min-w-0' : 'min-w-0'} animate-view-enter`}
              key={activeTab}
            >
              {activeTab === 'upload' && (
                <Upload
                  documents={documents}
                  topics={topics}
                  selectedDocIds={selectedDocIds}
                  onChangeSelectedDocs={setSelectedDocIds}
                  onRefreshAll={refreshAll}
                  onNavigate={setActiveTab}
                  onAskTopic={handleAskTopic}
                  onQuizTopic={handleRetestTopic}
                />
              )}
              {activeTab === 'quiz' && (
                <Quiz
                  documents={documents}
                  topics={topics}
                  selectedDocIds={selectedDocIds}
                  onChangeSelectedDocs={setSelectedDocIds}
                  pendingQuizTopicIds={pendingQuizTopicIds}
                  onClearPendingTopicIds={() => setPendingQuizTopicIds(null)}
                  onRefreshAll={refreshAll}
                  onNavigate={setActiveTab}
                  onAskTopic={handleAskTopic}
                />
              )}
              {activeTab === 'gap-report' && (
                <GapReport
                  gapReport={gapReport}
                  onNavigate={setActiveTab}
                  onRetestTopic={handleRetestTopic}
                  onAskTopic={handleAskTopic}
                />
              )}
              {activeTab === 'revision-plan' && (
                <RevisionPlan
                  revisionPlan={revisionPlan}
                  onPlanUpdated={(p) => {
                    setRevisionPlan(p);
                    refreshAll();
                  }}
                  onAskTopic={handleAskTopic}
                  onNavigate={setActiveTab}
                />
              )}
              {activeTab === 'dashboard' && (
                <Dashboard dashboard={dashboardData} onNavigate={setActiveTab} />
              )}
            </main>

            {chatOpen && (
              <>
                <div
                  className="xl:hidden fixed inset-0 z-40 bg-black/60 backdrop-blur-sm"
                  onClick={() => setChatOpen(false)}
                  aria-hidden="true"
                />
                <div className="xl:col-span-4 min-w-0 max-xl:fixed max-xl:inset-3 max-xl:z-50">
                  <TopicChat
                    isOpen={chatOpen}
                    onClose={() => setChatOpen(false)}
                    topics={topics}
                    initialTopic={chatTopic}
                  />
                </div>
              </>
            )}
          </div>
        )}
        </div>
      </div>

      {/* RAG Architecture Modal */}
      <GlassModal
        isOpen={ragModalOpen}
        onClose={() => setRagModalOpen(false)}
        title="Two-Stage RAG Architecture & Grounding"
      >
        {ragStatus ? (
          <div className="space-y-4 text-sm">
            <GlassCard accent="brand" className="p-4 space-y-1.5">
              <p className="font-medium flex items-center gap-2 text-[var(--text-primary)]">
                <ShieldCheck className="size-4 text-[var(--accent-emerald)]" strokeWidth={1.5} aria-hidden="true" />
                <span>
                  Active engine: {ragStatus.generation_model} ({ragStatus.embedding_model})
                </span>
              </p>
              <p className="text-xs font-mono-meta text-[var(--text-secondary)]">
                Vector store: {ragStatus.vector_store} • Syllabus{' '}
                {ragStatus.chunk_counts?.syllabus ?? 0} • Notes{' '}
                {ragStatus.chunk_counts?.notes ?? 0} • Past papers{' '}
                {ragStatus.chunk_counts?.past_paper ?? 0}
              </p>
            </GlassCard>

            <GlassCard className="p-4 space-y-1.5">
              <h2 className="font-medium text-base text-[var(--accent-blue)]">
                Stage A — Deterministic retrieval (zero LLM calls)
              </h2>
              <p className="text-xs font-mono-meta text-[var(--text-muted)]">
                {ragStatus.pipeline_separation.stage_a_retrieval.module}
              </p>
              <p className="text-[var(--text-secondary)]">
                {ragStatus.pipeline_separation.stage_a_retrieval.responsibility}
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                <strong className="font-medium text-[var(--text-primary)]">Output:</strong>{' '}
                {ragStatus.pipeline_separation.stage_a_retrieval.output}
              </p>
            </GlassCard>

            <GlassCard className="p-4 space-y-1.5">
              <h2 className="font-medium text-base text-[var(--accent-emerald)]">
                Stage B — Constrained grounded generation
              </h2>
              <p className="text-xs font-mono-meta text-[var(--text-muted)]">
                {ragStatus.pipeline_separation.stage_b_generation.module}
              </p>
              <p className="text-[var(--text-secondary)]">
                {ragStatus.pipeline_separation.stage_b_generation.responsibility}
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                <strong className="font-medium text-[var(--text-primary)]">Guardrail:</strong>{' '}
                {ragStatus.pipeline_separation.stage_b_generation.guardrail}
              </p>
            </GlassCard>

            <div className="glass-subtle p-4 text-xs text-[var(--text-secondary)]">
              <strong className="font-medium text-[var(--text-primary)]">Separation guarantee:</strong>{' '}
              {ragStatus.pipeline_separation.how_kept_separate}
            </div>
          </div>
        ) : (
          <GlassSkeleton className="h-44" />
        )}
      </GlassModal>

      {/* Settings Modal */}
      <GlassModal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title="Workspace Appearance & AI Configuration"
      >
        <div className="space-y-6 text-sm">
          <fieldset className="space-y-2.5">
            <legend className="font-semibold text-base text-[var(--text-primary)]">
              Glass Surface Theme
            </legend>
            <p className="text-xs text-[var(--text-secondary)]">
              Graphite Glass is tuned for low-glare reading; switch to Frosted Light if preferred.
            </p>
            <div className="grid grid-cols-2 gap-3 pt-1">
              {[
                { val: 'dark', label: 'Graphite Glass (Default)' },
                { val: 'light', label: 'Frosted Light' },
              ].map((opt) => (
                <label
                  key={opt.val}
                  className={`flex items-center justify-center gap-2 rounded-xl border px-3.5 py-3 text-xs sm:text-sm font-semibold cursor-pointer transition-colors ${
                    themePref === opt.val
                      ? 'border-[var(--brand-border)] text-[var(--text-primary)]'
                      : 'border-[var(--glass-border)] text-[var(--text-secondary)] hover:bg-[var(--glass-subtle)]'
                  }`}
                  style={themePref === opt.val ? { background: 'var(--brand-bg)' } : undefined}
                >
                  <input
                    type="radio"
                    name="theme_pref"
                    value={opt.val}
                    checked={themePref === opt.val}
                    onChange={() => applyThemePreference(opt.val)}
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <form
            onSubmit={handleSaveApiKey}
            className="space-y-3.5 pt-5 border-t border-[var(--glass-border)]"
          >
            <h2 className="font-semibold text-base text-[var(--text-primary)]">
              Google Gemini API Key (Optional)
            </h2>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              When set, GapFinder uses <code>gemini-4-hydrogen</code> +{' '}
              <code>gemini-embedding-001</code> via the Google GenAI Interactions API. Leave empty
              to run on the zero-key Grounded Local RAG engine.
            </p>
            <div>
              <label
                htmlFor="gemini-key-input"
                className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
              >
                GEMINI_API_KEY
              </label>
              <GlassInput
                id="gemini-key-input"
                type="password"
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder={
                  ragStatus?.gemini_configured
                    ? 'Key currently active (enter new key or clear)'
                    : 'Paste AIza... key to activate Gemini 4 Hydrogen'
                }
              />
            </div>
            <div className="flex justify-end pt-1">
              <GlassButton type="submit" variant="primary" disabled={savingConfig}>
                {savingConfig ? 'Saving...' : 'Apply AI Settings'}
              </GlassButton>
            </div>
          </form>
        </div>
      </GlassModal>
    </div>
  );
}
