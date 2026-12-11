import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Film,
  FolderOpen,
  Home,
  Image as ImageIcon,
  Info,
  Loader2,
  LogOut,
  Palette,
  RefreshCw,
  Type,
} from 'lucide-react';
import {
  deleteJob,
  extractApiError,
  fetchCurrentUser,
  fetchJobs,
  fetchJobStatus,
  fetchSystemStatus,
  generateImageToVideo,
  generateTextToVideo,
  getAuthToken,
  setAuthToken,
} from './api/client';
import { AuthPage } from './components/AuthPage';
import { CinemaStage } from './components/CinemaStage';
import { DashboardStats } from './components/DashboardStats';
import { HistoryPanel } from './components/HistoryPanel';
import { ImageToVideoForm } from './components/ImageToVideoForm';
import { Sidebar, type NavTab } from './components/Sidebar';
import { SystemPage } from './components/SystemPage';
import { TextToVideoForm } from './components/TextToVideoForm';
import { ToastContainer } from './components/ToastContainer';
import { VideoPreviewModal } from './components/VideoPreviewModal';
import type {
  AuthUser,
  DashboardStatsData,
  SystemStatusData,
  T2VPayload,
  ToastItem,
  VideoJob,
} from './types/video';

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [studioMode, setStudioMode] = useState<'t2v' | 'i2v'>('t2v');
  const [theme, setTheme] = useState<'amber' | 'cobalt' | 'emerald'>('amber');
  const [jobs, setJobs] = useState<VideoJob[]>([]);
  const [stats, setStats] = useState<DashboardStatsData>({
    total: 0,
    completed: 0,
    processing: 0,
    failed: 0,
  });
  const [system, setSystem] = useState<SystemStatusData | null>(null);
  const [loadingJobs, setLoadingJobs] = useState(true);
  const [loadingSystem, setLoadingSystem] = useState(false);
  const [activeJob, setActiveJob] = useState<VideoJob | null>(null);
  const [modalJob, setModalJob] = useState<VideoJob | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback((toast: Omit<ToastItem, 'id'>) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  }, []);

  const loadHistory = useCallback(async () => {
    setLoadingJobs(true);
    try {
      const data = await fetchJobs();
      setJobs(data.jobs);
      setStats(data.stats);
      setIsOnline(true);
      setErrorBanner(null);
      setActiveJob((prev) => prev ?? data.jobs.find((j) => j.status === 'completed') ?? null);
    } catch (err) {
      setIsOnline(false);
      setErrorBanner(extractApiError(err));
    } finally {
      setLoadingJobs(false);
    }
  }, []);

  const loadSystem = useCallback(async () => {
    setLoadingSystem(true);
    try {
      const data = await fetchSystemStatus();
      setSystem(data);
      setIsOnline(data.backend_connected);
    } catch {
      setIsOnline(false);
    } finally {
      setLoadingSystem(false);
    }
  }, []);

  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      setAuthChecking(false);
      return;
    }
    fetchCurrentUser()
      .then((u) => setUser(u))
      .catch(() => setAuthToken(null))
      .finally(() => setAuthChecking(false));
  }, []);

  useEffect(() => {
    if (!user) return;
    void loadHistory();
    void loadSystem();
  }, [user, loadHistory, loadSystem]);

  const handleLogout = () => {
    setAuthToken(null);
    setUser(null);
    setJobs([]);
    setActiveJob(null);
  };

  useEffect(() => {
    if (!activeJob || (activeJob.status !== 'queued' && activeJob.status !== 'processing')) {
      setElapsedSeconds(0);
      return;
    }
    const start = Date.now();
    const tick = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - start) / 1000));
    }, 1000);
    return () => window.clearInterval(tick);
  }, [activeJob?.id, activeJob?.status]);

  useEffect(() => {
    if (!activeJob || (activeJob.status !== 'queued' && activeJob.status !== 'processing')) {
      return;
    }

    const timer = window.setInterval(async () => {
      try {
        const updated = await fetchJobStatus(activeJob.id);
        setActiveJob(updated);
        if (updated.status === 'completed') {
          pushToast({ type: 'success', title: 'Render complete', message: updated.prompt });
          void loadHistory();
        } else if (updated.status === 'failed') {
          pushToast({
            type: 'error',
            title: updated.error_code || 'Render failed',
            message: updated.error_message || 'ZeroGPU could not complete the request.',
          });
          void loadHistory();
        }
      } catch (err) {
        setErrorBanner(extractApiError(err));
      }
    }, 3000);

    return () => window.clearInterval(timer);
  }, [activeJob, loadHistory, pushToast]);

  const handleT2VSubmit = async (payload: T2VPayload) => {
    setErrorBanner(null);
    setIsSubmitting(true);
    try {
      const job = await generateTextToVideo(payload);
      setActiveJob(job);
      pushToast({ type: 'info', title: 'Text-to-Video queued', message: 'Polling GPU status...' });
      void loadHistory();
    } catch (err) {
      const msg = extractApiError(err);
      setErrorBanner(msg);
      pushToast({ type: 'error', title: 'Submission failed', message: msg });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleI2VSubmit = async (formData: FormData) => {
    setErrorBanner(null);
    setIsSubmitting(true);
    try {
      const job = await generateImageToVideo(formData);
      setActiveJob(job);
      pushToast({ type: 'info', title: 'Image-to-Video queued', message: 'Polling GPU status...' });
      void loadHistory();
    } catch (err) {
      const msg = extractApiError(err);
      setErrorBanner(msg);
      pushToast({ type: 'error', title: 'Submission failed', message: msg });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteJob = async (jobId: string) => {
    try {
      await deleteJob(jobId);
      if (activeJob?.id === jobId) setActiveJob(null);
      if (modalJob?.id === jobId) setModalJob(null);
      pushToast({ type: 'success', title: 'Video deleted' });
      await loadHistory();
    } catch (err) {
      const msg = extractApiError(err);
      pushToast({ type: 'error', title: 'Delete failed', message: msg });
    }
  };

  if (authChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#090a0f] text-zinc-400">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  if (!user) {
    return <AuthPage onAuthenticated={(u) => setUser(u)} />;
  }

  return (
    <div
      data-theme={theme}
      className="flex min-h-screen flex-col pb-16 text-zinc-100 transition-colors duration-300 lg:flex-row lg:pb-0"
      style={{ backgroundColor: 'var(--studio-bg)' }}
    >
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        isOnline={isOnline}
        user={user}
        onLogout={handleLogout}
      />
      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
      <VideoPreviewModal job={modalJob} onClose={() => setModalJob(null)} />

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-white/[0.06] bg-black/50 px-4 py-3 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-100 text-zinc-950 lg:hidden">
              <Film className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-tight text-white sm:text-lg">
                Chandru Video Studio
              </h1>
              <p className="hidden text-xs text-zinc-400 sm:block">
                3D Cinema Workspace · Text-to-Video &amp; Image-to-Video
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="hidden items-center gap-1 rounded-full border border-white/10 bg-white/[0.03] px-2 py-1 sm:flex">
              <Palette className="h-3.5 w-3.5 text-zinc-400" />
              {(['amber', 'cobalt', 'emerald'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setTheme(t)}
                  title={`${t} theme`}
                  className={`h-3.5 w-3.5 rounded-full transition ${
                    t === 'amber'
                      ? 'bg-amber-400'
                      : t === 'cobalt'
                        ? 'bg-blue-500'
                        : 'bg-emerald-400'
                  } ${theme === t ? 'ring-2 ring-white ring-offset-1 ring-offset-black' : 'opacity-60 hover:opacity-100'}`}
                />
              ))}
            </div>

            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
                isOnline
                  ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-400'
                  : 'border-rose-500/25 bg-rose-500/10 text-rose-400'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${isOnline ? 'bg-emerald-400' : 'bg-rose-400'}`}
              />
              {isOnline ? 'Connected' : 'Offline'}
            </span>
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-zinc-300 hover:bg-white/10 lg:hidden"
              title="Sign Out"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </header>

        <main className="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
          {/* Top-of-Session Cinematic Banner */}
          {activeTab === 'dashboard' && (
            <div className="studio-panel relative overflow-hidden rounded-2xl">
              <img
                src="/studio-hero.jpg"
                alt="Chandru Video Studio Banner"
                className="h-32 w-full object-cover opacity-75 sm:h-40"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/55 to-transparent" />
              <div className="absolute inset-0 flex flex-col justify-center px-5 sm:px-7">
                <span className="mb-1 inline-flex w-fit items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-500/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                  Live Production Session
                </span>
                <h2 className="text-lg font-bold tracking-tight text-white sm:text-2xl">
                  Direct Your Scene in 480p Cinema Quality
                </h2>
                <p className="mt-1 max-w-lg text-xs text-zinc-300 sm:text-sm">
                  Switch between Text-to-Video and Image-to-Video, preview renders in real time, and
                  export MP4s directly from Cloudflare.
                </p>
              </div>
            </div>
          )}
          {errorBanner && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200 sm:text-sm">
              <div className="flex items-center gap-2.5">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                <span>{errorBanner}</span>
              </div>
              <button
                onClick={() => void loadHistory()}
                className="inline-flex items-center gap-1.5 rounded-md bg-rose-500/20 px-2.5 py-1 text-xs font-medium text-rose-100 hover:bg-rose-500/30"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </button>
            </div>
          )}

          {activeTab === 'dashboard' && (
            <>
              <DashboardStats stats={stats} jobs={jobs} system={system} loading={loadingJobs} />

              {/* Tri-Pane Studio Stage: Control Deck (Left) + 3D Cinema Viewport (Right) */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="space-y-3 lg:col-span-5">
                  <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/[0.08] bg-[#12141b] p-1">
                    <button
                      onClick={() => setStudioMode('t2v')}
                      className={`flex min-h-[38px] items-center justify-center gap-2 rounded-lg text-xs font-semibold transition ${
                        studioMode === 't2v'
                          ? 'bg-blue-600 text-white shadow'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <Type className="h-3.5 w-3.5" />
                      Text-to-Video
                    </button>
                    <button
                      onClick={() => setStudioMode('i2v')}
                      className={`flex min-h-[38px] items-center justify-center gap-2 rounded-lg text-xs font-semibold transition ${
                        studioMode === 'i2v'
                          ? 'bg-zinc-100 text-zinc-950 shadow'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <ImageIcon className="h-3.5 w-3.5" />
                      Image-to-Video
                    </button>
                  </div>

                  {studioMode === 't2v' ? (
                    <TextToVideoForm isSubmitting={isSubmitting} onSubmit={handleT2VSubmit} />
                  ) : (
                    <ImageToVideoForm isSubmitting={isSubmitting} onSubmit={handleI2VSubmit} />
                  )}
                </div>

                <div className="lg:col-span-7">
                  <CinemaStage
                    job={activeJob}
                    elapsedSeconds={elapsedSeconds}
                    onExpand={setModalJob}
                    onClear={() => setActiveJob(null)}
                  />
                </div>
              </div>

              <HistoryPanel
                jobs={jobs}
                loading={loadingJobs}
                onSelectJob={(job) => setActiveJob(job)}
                onDeleteJob={handleDeleteJob}
                onRefresh={() => void loadHistory()}
              />
            </>
          )}

          {activeTab === 'videos' && (
            <HistoryPanel
              jobs={jobs}
              galleryMode
              loading={loadingJobs}
              onSelectJob={setModalJob}
              onDeleteJob={handleDeleteJob}
              onRefresh={() => void loadHistory()}
            />
          )}

          {activeTab === 'about' && (
            <SystemPage system={system} loading={loadingSystem} onRefresh={() => void loadSystem()} />
          )}
        </main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-3 border-t border-white/[0.08] bg-[#101217]/95 backdrop-blur-md lg:hidden">
        {(
          [
            { id: 'dashboard', label: 'Studio', icon: Home },
            { id: 'videos', label: 'Library', icon: FolderOpen },
            { id: 'about', label: 'System', icon: Info },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-medium ${
                active ? 'text-blue-400' : 'text-zinc-500'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
