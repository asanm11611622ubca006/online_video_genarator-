import { useState, type FormEvent } from 'react';
import { ArrowRight, ChevronDown, ChevronUp, Loader2, SlidersHorizontal, Type } from 'lucide-react';
import type { AspectRatio, Resolution, T2VPayload } from '../types/video';

interface TextToVideoFormProps {
  isSubmitting: boolean;
  onSubmit: (payload: T2VPayload) => Promise<void>;
}

const CAMERA_MOTIONS = [
  { label: 'Default', suffix: '' },
  { label: 'Push In', suffix: ', smooth slow camera push in' },
  { label: 'Pan Right', suffix: ', steady cinematic pan right' },
  { label: 'Orbit', suffix: ', subtle 3D orbit camera movement' },
  { label: 'Drone', suffix: ', sweeping aerial drone shot' },
];

export function TextToVideoForm({ isSubmitting, onSubmit }: TextToVideoFormProps) {
  const [prompt, setPrompt] = useState('');
  const [cameraMotion, setCameraMotion] = useState('');
  const [model, setModel] = useState('LTX-Video-Distilled (ZeroGPU)');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [resolution] = useState<Resolution>('480p');
  const [durationSeconds, setDurationSeconds] = useState(5);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [negativePrompt, setNegativePrompt] = useState('');
  const [guidanceScale, setGuidanceScale] = useState(1.0);
  const [steps, setSteps] = useState(9);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || isSubmitting) return;
    const fullPrompt = `${prompt.trim()}${cameraMotion}`.slice(0, 500);
    await onSubmit({
      prompt: fullPrompt,
      model,
      aspect_ratio: aspectRatio,
      resolution,
      duration_seconds: durationSeconds,
      negative_prompt: negativePrompt.trim() || undefined,
      guidance_scale: guidanceScale,
      steps,
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="studio-panel flex h-full flex-col justify-between rounded-2xl p-4 sm:p-5"
    >
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-800/80 text-zinc-200">
              <Type className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">Text-to-Video Studio</h3>
              <p className="text-xs text-zinc-500">Generate video clips from text</p>
            </div>
          </div>
          <select
            value={model}
            onChange={(e) => setModel(e.target.value)}
            aria-label="Text-to-Video Model"
            className="rounded-md border border-zinc-800 bg-zinc-900 px-2 py-1 font-mono text-[11px] text-zinc-300 focus:border-blue-500 focus:outline-none"
          >
            <option value="LTX-Video-Distilled (ZeroGPU)">LTX-Video (ZeroGPU)</option>
            <option value="Wan2.1-T2V-1.3B">Wan2.1-T2V-1.3B</option>
          </select>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="text-xs font-medium text-zinc-400">Prompt</label>
            <span className="font-mono text-[11px] text-zinc-500">{prompt.length}/500</span>
          </div>
          <textarea
            rows={4}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="e.g. Handheld camera following a cyclist along a coastal road at dusk..."
            className="w-full resize-none rounded-lg border border-zinc-800 bg-[#0b0c10] px-3 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 focus:border-blue-500 focus:outline-none"
            required
            minLength={3}
            maxLength={500}
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-zinc-400">Camera Motion</label>
          <div className="flex flex-wrap gap-1.5">
            {CAMERA_MOTIONS.map((cam) => (
              <button
                key={cam.label}
                type="button"
                onClick={() => setCameraMotion(cam.suffix)}
                className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition ${
                  cameraMotion === cam.suffix
                    ? 'border-blue-500/60 bg-blue-500/15 text-blue-300'
                    : 'border-zinc-800 bg-[#0b0c10] text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                }`}
              >
                {cam.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">Aspect</label>
            <select
              value={aspectRatio}
              onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}
              className="min-h-[40px] w-full rounded-lg border border-zinc-800 bg-[#0b0c10] px-2.5 text-xs text-zinc-100 focus:border-blue-500 focus:outline-none"
            >
              <option value="16:9">16:9</option>
              <option value="9:16">9:16</option>
              <option value="1:1">1:1</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">Resolution</label>
            <select
              value={resolution}
              disabled
              className="min-h-[40px] w-full rounded-lg border border-zinc-800/70 bg-[#0b0c10]/60 px-2.5 text-xs text-zinc-500"
            >
              <option value="480p">480p</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">Duration</label>
            <select
              value={durationSeconds}
              onChange={(e) => setDurationSeconds(Number(e.target.value))}
              className="min-h-[40px] w-full rounded-lg border border-zinc-800 bg-[#0b0c10] px-2.5 text-xs text-zinc-100 focus:border-blue-500 focus:outline-none"
            >
              <option value={3}>3 sec</option>
              <option value={4}>4 sec</option>
              <option value={5}>5 sec</option>
            </select>
          </div>
        </div>

        {/* Collapsible Advanced Generation Settings */}
        <div className="rounded-lg border border-zinc-800/80 bg-[#0b0c10]/70">
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="flex w-full items-center justify-between px-3 py-2 text-xs font-medium text-zinc-400 hover:text-zinc-200"
          >
            <span className="inline-flex items-center gap-1.5">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Advanced Settings
            </span>
            {showAdvanced ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>

          {showAdvanced && (
            <div className="space-y-3 border-t border-zinc-800/80 p-3">
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Negative Prompt</label>
                <input
                  type="text"
                  value={negativePrompt}
                  onChange={(e) => setNegativePrompt(e.target.value)}
                  placeholder="blurry, jittery, watermark, low quality"
                  maxLength={500}
                  className="w-full rounded-md border border-zinc-800 bg-[#14161c] px-2.5 py-1.5 text-xs text-zinc-200 placeholder-zinc-600 focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-400">
                    Guidance Scale ({guidanceScale})
                  </label>
                  <input
                    type="range"
                    min={1}
                    max={10}
                    step={0.5}
                    value={guidanceScale}
                    onChange={(e) => setGuidanceScale(Number(e.target.value))}
                    className="w-full accent-blue-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-400">Steps ({steps})</label>
                  <input
                    type="range"
                    min={4}
                    max={20}
                    step={1}
                    value={steps}
                    onChange={(e) => setSteps(Number(e.target.value))}
                    className="w-full accent-blue-500"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <button
        type="submit"
        disabled={isSubmitting || prompt.trim().length < 3}
        className="mt-4 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isSubmitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Submitting to GPU...
          </>
        ) : (
          <>
            Generate Video
            <ArrowRight className="h-4 w-4" />
          </>
        )}
      </button>
    </form>
  );
}
