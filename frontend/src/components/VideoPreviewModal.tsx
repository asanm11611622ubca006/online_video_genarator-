import { useRef, useState } from 'react';
import { Download, Maximize2, X } from 'lucide-react';
import { resolveMediaUrl } from '../api/client';
import type { VideoJob } from '../types/video';

interface VideoPreviewModalProps {
  job: VideoJob | null;
  onClose: () => void;
}

export function VideoPreviewModal({ job, onClose }: VideoPreviewModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [meta, setMeta] = useState<{ duration: string; resolution: string } | null>(null);

  if (!job) return null;

  const videoUrl = resolveMediaUrl(job.output_video_url, false);
  const downloadUrl = resolveMediaUrl(job.output_video_url, true);
  const inputImageUrl = resolveMediaUrl(job.input_image_url, false);

  const handleFullscreen = () => {
    if (videoRef.current?.requestFullscreen) {
      void videoRef.current.requestFullscreen();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl overflow-hidden rounded-2xl border border-zinc-800 bg-[#14161c] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-3.5">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-zinc-100">{job.prompt}</h3>
            <p className="mt-0.5 font-mono text-[11px] text-zinc-500">
              {job.model_name} · {meta?.resolution ?? job.resolution} ·{' '}
              {meta?.duration ?? `${job.duration_seconds}s`}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="bg-black p-2">
          {videoUrl ? (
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
              className="aspect-video w-full rounded-lg"
            />
          ) : (
            <div className="flex aspect-video items-center justify-center text-xs text-zinc-500">
              Video file unavailable.
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 px-5 py-3.5">
          <div className="flex items-center gap-3">
            {inputImageUrl && (
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <img
                  src={inputImageUrl}
                  alt="Uploaded source"
                  className="h-9 w-9 rounded border border-zinc-700 object-cover"
                />
                <span>Source frame</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            {videoUrl && (
              <button
                onClick={handleFullscreen}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                Fullscreen
              </button>
            )}
            {downloadUrl && (
              <a
                href={downloadUrl}
                download={`chandru-studio-${job.id}.mp4`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-500"
              >
                <Download className="h-3.5 w-3.5" />
                Download MP4
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
