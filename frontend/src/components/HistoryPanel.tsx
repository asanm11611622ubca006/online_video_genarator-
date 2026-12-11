import { useState } from 'react';
import { Download, Film, Play, RefreshCw, Search, Trash2 } from 'lucide-react';
import { resolveMediaUrl } from '../api/client';
import type { VideoJob } from '../types/video';

interface HistoryPanelProps {
  jobs: VideoJob[];
  galleryMode?: boolean;
  loading?: boolean;
  onSelectJob: (job: VideoJob) => void;
  onDeleteJob: (jobId: string) => Promise<void>;
  onRefresh: () => void;
}

type FilterTab = 'all' | 't2v' | 'i2v' | 'completed' | 'failed';

export function HistoryPanel({
  jobs,
  galleryMode = false,
  loading = false,
  onSelectJob,
  onDeleteJob,
  onRefresh,
}: HistoryPanelProps) {
  const [filter, setFilter] = useState<FilterTab>('all');
  const [search, setSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filtered = jobs.filter((job) => {
    if (filter === 't2v' && job.generation_type !== 't2v') return false;
    if (filter === 'i2v' && job.generation_type !== 'i2v') return false;
    if (filter === 'completed' && job.status !== 'completed') return false;
    if (filter === 'failed' && job.status !== 'failed') return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        job.prompt.toLowerCase().includes(q) ||
        job.model_name.toLowerCase().includes(q) ||
        job.id.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const badgeStyle = (status: VideoJob['status']) => {
    switch (status) {
      case 'completed':
        return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20';
      case 'failed':
        return 'bg-rose-500/10 text-rose-400 border-rose-500/20';
      default:
        return 'bg-amber-500/10 text-amber-400 border-amber-500/20';
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteId) return;
    setDeleting(true);
    try {
      await onDeleteJob(confirmDeleteId);
      setConfirmDeleteId(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="rounded-xl border border-zinc-800 bg-[#14161c] p-4 sm:p-5">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-zinc-100">
            {galleryMode ? 'Media Library' : 'Recent Generations'}
          </h2>
          <p className="text-xs text-zinc-500">
            {galleryMode
              ? 'Search, preview, download, or manage your generated clips'
              : 'Latest renders from your workspace'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {galleryMode && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search prompts..."
                className="w-44 rounded-md border border-zinc-800 bg-[#0b0c10] py-1.5 pl-8 pr-2.5 text-xs text-zinc-200 placeholder-zinc-600 focus:border-blue-500 focus:outline-none"
              />
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1">
            {(['all', 't2v', 'i2v', 'completed', 'failed'] as FilterTab[]).map((tab) => (
              <button
                key={tab}
                onClick={() => setFilter(tab)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium capitalize transition ${
                  filter === tab
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {tab === 't2v' || tab === 'i2v' ? tab.toUpperCase() : tab}
              </button>
            ))}
            <button
              onClick={onRefresh}
              className="rounded-md bg-zinc-900 p-1.5 text-zinc-400 hover:text-zinc-100"
              title="Refresh"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </div>

      {loading && jobs.length === 0 ? (
        <div className="space-y-2.5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-lg border border-zinc-800 bg-[#0b0c10]" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-zinc-800 py-10 text-center">
          <Film className="mb-2 h-6 w-6 text-zinc-600" />
          <p className="text-xs font-medium text-zinc-400">No videos match this filter</p>
          <p className="mt-0.5 text-[11px] text-zinc-600">
            Generated videos will appear here automatically.
          </p>
        </div>
      ) : galleryMode ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((job) => {
            const videoUrl = resolveMediaUrl(job.output_video_url, false);
            const downloadUrl = resolveMediaUrl(job.output_video_url, true);
            return (
              <div
                key={job.id}
                className="flex flex-col justify-between overflow-hidden rounded-xl border border-zinc-800 bg-[#0b0c10] transition hover:border-zinc-700"
              >
                <div className="relative aspect-video bg-black">
                  {job.status === 'completed' && videoUrl ? (
                    <video
                      src={videoUrl}
                      preload="metadata"
                      muted
                      playsInline
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-xs text-zinc-600">
                      {job.status.toUpperCase()}
                    </div>
                  )}
                  <span
                    className={`absolute left-2.5 top-2.5 rounded border px-1.5 py-0.5 text-[10px] font-medium uppercase backdrop-blur-sm ${badgeStyle(
                      job.status
                    )}`}
                  >
                    {job.status}
                  </span>
                </div>

                <div className="flex flex-1 flex-col justify-between p-3.5">
                  <div>
                    <p className="line-clamp-2 text-xs font-medium text-zinc-200">{job.prompt}</p>
                    <p className="mt-1.5 font-mono text-[10px] text-zinc-500">
                      {job.model_name} · {new Date(job.created_at).toLocaleDateString()}
                    </p>
                    {job.error_message && (
                      <p className="mt-1 line-clamp-2 text-[11px] text-rose-400">
                        {job.error_message}
                      </p>
                    )}
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-zinc-800/80 pt-2.5">
                    <div className="flex items-center gap-1.5">
                      {job.status === 'completed' && videoUrl && (
                        <>
                          <button
                            onClick={() => onSelectJob(job)}
                            className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-zinc-800"
                          >
                            <Play className="h-3 w-3" />
                            Preview
                          </button>
                          {downloadUrl && (
                            <a
                              href={downloadUrl}
                              download={`chandru-studio-${job.id}.mp4`}
                              className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-blue-500"
                            >
                              <Download className="h-3 w-3" />
                              MP4
                            </a>
                          )}
                        </>
                      )}
                    </div>
                    <button
                      onClick={() => setConfirmDeleteId(job.id)}
                      className="rounded-md p-1.5 text-zinc-500 hover:bg-rose-500/10 hover:text-rose-400"
                      title="Delete video"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="divide-y divide-zinc-800/80 rounded-lg border border-zinc-800/80 bg-[#0b0c10]">
          {filtered.map((job) => {
            const downloadUrl = resolveMediaUrl(job.output_video_url, true);
            return (
              <div
                key={job.id}
                className="flex flex-col justify-between gap-3 p-3.5 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-medium uppercase ${badgeStyle(
                        job.status
                      )}`}
                    >
                      {job.status}
                    </span>
                    <span className="font-mono text-[11px] text-zinc-400">{job.model_name}</span>
                    <span className="text-[11px] text-zinc-600">
                      {new Date(job.created_at).toLocaleString()}
                    </span>
                  </div>
                  <p className="truncate text-sm text-zinc-200">{job.prompt}</p>
                  {job.error_message && (
                    <p className="text-xs text-rose-400">{job.error_message}</p>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {job.status === 'completed' && job.output_video_url && (
                    <>
                      <button
                        onClick={() => onSelectJob(job)}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                      >
                        <Play className="h-3.5 w-3.5" />
                        Watch
                      </button>
                      {downloadUrl && (
                        <a
                          href={downloadUrl}
                          download={`chandru-studio-${job.id}.mp4`}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-500"
                        >
                          <Download className="h-3.5 w-3.5" />
                          MP4
                        </a>
                      )}
                    </>
                  )}
                  <button
                    onClick={() => setConfirmDeleteId(job.id)}
                    className="rounded-md p-2 text-zinc-500 hover:bg-rose-500/10 hover:text-rose-400"
                    title="Delete"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => !deleting && setConfirmDeleteId(null)}
        >
          <div
            className="w-full max-w-sm rounded-xl border border-zinc-800 bg-[#14161c] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-sm font-semibold text-zinc-100">Delete Video?</h3>
            <p className="mt-1.5 text-xs text-zinc-400">
              This will permanently remove the video and job record from Cloudflare D1 and KV.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setConfirmDeleteId(null)}
                disabled={deleting}
                className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                onClick={() => void handleConfirmDelete()}
                disabled={deleting}
                className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-500 disabled:opacity-50"
              >
                {deleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
