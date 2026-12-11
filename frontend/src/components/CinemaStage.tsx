import { useRef, useState } from 'react';
import { CheckCircle2, Clapperboard, Download, Loader2, Maximize2, X, XCircle } from 'lucide-react';
import { resolveMediaUrl } from '../api/client';
import type { VideoJob } from '../types/video';

interface CinemaStageProps {
  job: VideoJob | null;
  elapsedSeconds: number;
  onExpand: (job: VideoJob) => void;
  onClear: () => void;
}

export function CinemaStage({ job, elapsedSeconds, onExpand, onClear }: CinemaStageProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [meta, setMeta] = useState<{ duration: string; resolution: string } | null>(null);

  const videoUrl = job ? resolveMediaUrl(job.output_video_url, false) : null;
  const downloadUrl = job ? resolveMediaUrl(job.output_video_url, true) : null;
  const inputImageUrl = job ? resolveMediaUrl(job.input_image_url, false) : null;

  const handleFullscreen = () => {
    if (videoRef.current?.requestFullscreen) {
      void videoRef.current.requestFullscreen();
    }
  };

  return (
    <div className="studio-bezel relative flex h-full flex-col justify-between overflow-hidden rounded-2xl p-4 sm:p-5">
      {/* Subtle ambient studio backlight */}
      <div className="pointer-events-none absolute -top-24 left-1/2 h-48 w-3/4 -translate-x-1/2 rounded-full bg-blue-500/10 blur-3xl" />

      {/* Top Monitor Header */}
      <div className="relative mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]" />
          <span className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
            Cinema Viewport
          </span>
          {job && (
            <span className="rounded bg-white/5 px-2 py-0.5 font-mono text-[11px] text-zinc-400">
              {job.model_name}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {meta && job?.status === 'completed' && (
            <span className="hidden font-mono text-[11px] text-zinc-400 sm:inline">
              {meta.resolution} · {meta.duration}
            </span>
          )}
          {job && (
            <button
              onClick={onClear}
              className="rounded-md p-1 text-zinc-500 transition hover:bg-white/5 hover:text-zinc-200"
              title="Clear viewport"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Main 16:9 Beveled Screen */}
      <div className="relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-[#06070a] shadow-inner">
        {!job && (
          <div className="flex flex-col items-center justify-center px-6 text-center">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.03] shadow-lg">
              <Clapperboard className="h-6 w-6 text-zinc-400" />
            </div>
            <p className="text-sm font-medium text-zinc-200">Studio Monitor Ready</p>
            <p className="mt-1 max-w-xs text-xs text-zinc-500">
              Enter a prompt or upload a reference frame on the left to render directly into this
              viewport.
            </p>
          </div>
        )}

        {job && (job.status === 'queued' || job.status === 'processing') && (
          <div className="flex w-full max-w-md flex-col items-center px-6 text-center">
            <div className="relative mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-blue-500/30 bg-blue-500/10">
              <Loader2 className="h-6 w-6 animate-spin text-blue-400" />
            </div>
            <p className="text-sm font-semibold text-white">Rendering on Cloud GPU...</p>
            <p className="mt-1 font-mono text-xs text-blue-400">{elapsedSeconds}s elapsed</p>

            <div className="mt-4 grid w-full grid-cols-3 gap-2 text-[11px]">
              <div className="rounded-md border border-blue-500/30 bg-blue-500/15 py-1.5 font-medium text-blue-300">
                1. Queued
              </div>
              <div className="rounded-md border border-blue-500/30 bg-blue-500/15 py-1.5 font-medium text-blue-300">
                2. Rendering
              </div>
              <div className="rounded-md border border-white/5 bg-white/[0.03] py-1.5 text-zinc-500">
                3. Saving MP4
              </div>
            </div>
          </div>
        )}

        {job && job.status === 'failed' && (
          <div className="flex max-w-md flex-col items-center px-6 text-center">
            <XCircle className="mb-3 h-9 w-9 text-rose-400" />
            <p className="text-sm font-semibold text-rose-300">
              {job.error_code || 'RENDER_FAILED'}
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
              {job.error_message || 'Video generation could not be completed.'}
            </p>
          </div>
        )}

        {job && job.status === 'completed' && videoUrl && (
          <video
            ref={videoRef}
            key={videoUrl}
            src={videoUrl}
            controls
            autoPlay
            loop
            playsInline
            onLoadedMetadata={(e) => {
              const v = e.currentTarget;
              setMeta({
                duration: `${v.duration.toFixed(1)}s`,
                resolution: `${v.videoWidth}x${v.videoHeight}`,
              });
            }}
            className="h-full w-full object-contain"
          />
        )}
      </div>

      {/* Bottom Transport & Export Bar */}
      <div className="relative mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          {inputImageUrl && (
            <img
              src={inputImageUrl}
              alt="Source"
              className="h-8 w-8 shrink-0 rounded border border-white/15 object-cover"
            />
          )}
          {job ? (
            <div className="flex min-w-0 items-center gap-2">
              {job.status === 'completed' && (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              )}
              <p className="truncate text-xs text-zinc-300">{job.prompt}</p>
            </div>
          ) : (
            <p className="text-xs text-zinc-500">480p · MP4 H.264 · Adaptive 3s Live Sync</p>
          )}
        </div>

        {job?.status === 'completed' && videoUrl && (
          <div className="flex shrink-0 items-center gap-2">
            <button
              onClick={handleFullscreen}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-white/10"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              Fullscreen
            </button>
            <button
              onClick={() => onExpand(job)}
              className="hidden min-h-[34px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-white/10 sm:inline-flex"
            >
              Details
            </button>
            {downloadUrl && (
              <a
                href={downloadUrl}
                download={`chandru-studio-${job.id}.mp4`}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white shadow-lg shadow-blue-600/25 transition hover:bg-blue-500"
              >
                <Download className="h-3.5 w-3.5" />
                Export MP4
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
