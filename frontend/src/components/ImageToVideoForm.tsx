import { useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import { ArrowRight, Image as ImageIcon, Loader2, RefreshCw, Trash2, Upload } from 'lucide-react';
import type { AspectRatio } from '../types/video';

interface ImageToVideoFormProps {
  isSubmitting: boolean;
  onSubmit: (formData: FormData) => Promise<void>;
}

const MAX_MB = 10;
const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png'];
const DEFAULT_I2V_PROMPT = 'smooth natural camera movement, subtle realistic motion';

export function ImageToVideoForm({ isSubmitting, onSubmit }: ImageToVideoFormProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [prompt, setPrompt] = useState('');
  const [model, setModel] = useState('Wan2.1-I2V-14B-480P');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [durationSeconds, setDurationSeconds] = useState(5);
  const [isDragging, setIsDragging] = useState(false);

  const acceptFile = (selected: File | undefined) => {
    setFileError(null);
    if (!selected) return;

    if (!ALLOWED_TYPES.includes(selected.type.toLowerCase())) {
      setFileError('Only JPG, JPEG, and PNG images are allowed.');
      return;
    }
    if (selected.size > MAX_MB * 1024 * 1024) {
      setFileError(`Image size must be ${MAX_MB} MB or less.`);
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(selected);
    setPreviewUrl(URL.createObjectURL(selected));
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    acceptFile(e.target.files?.[0]);
  };

  const handleDrop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDragging(false);
    acceptFile(e.dataTransfer.files?.[0]);
  };

  const clearFile = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(null);
    setPreviewUrl(null);
    setFileError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!file || isSubmitting) return;

    const formData = new FormData();
    formData.append('image', file);
    formData.append('prompt', prompt.trim() || DEFAULT_I2V_PROMPT);
    formData.append('aspect_ratio', aspectRatio);
    formData.append('resolution', '480p');
    formData.append('duration_seconds', String(durationSeconds));

    await onSubmit(formData);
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
              <ImageIcon className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">Image-to-Video Studio</h3>
              <p className="text-xs text-zinc-500">Animate a still image</p>
            </div>
          </div>
          <select
            value={model}
            onChange={(e) => setModel(e.target.value)}
            aria-label="Image-to-Video Model"
            className="rounded-md border border-zinc-800 bg-zinc-900 px-2 py-1 font-mono text-[11px] text-zinc-300 focus:border-blue-500 focus:outline-none"
          >
            <option value="Wan2.1-I2V-14B-480P">Wan2.1-I2V-14B-480P</option>
          </select>
        </div>

        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".jpg,.jpeg,.png,image/jpeg,image/png"
            onChange={handleFileChange}
            className="hidden"
          />

          {!previewUrl ? (
            <label
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`flex h-36 cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed px-4 text-center transition ${
                isDragging
                  ? 'border-blue-500 bg-blue-500/5'
                  : 'border-zinc-700 bg-[#0b0c10] hover:border-zinc-500'
              }`}
            >
              <Upload className="mb-2 h-5 w-5 text-zinc-400" />
              <span className="text-xs font-medium text-zinc-200">
                Drag &amp; drop image or click to upload
              </span>
              <span className="mt-1 text-[11px] text-zinc-500">
                JPG, JPEG, PNG · Max {MAX_MB} MB
              </span>
            </label>
          ) : (
            <div className="space-y-2">
              <div className="relative h-36 overflow-hidden rounded-lg border border-zinc-700 bg-[#0b0c10]">
                <img src={previewUrl} alt="Source preview" className="h-full w-full object-contain" />
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="truncate text-zinc-400">{file?.name}</span>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-zinc-800"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Replace
                  </button>
                  <button
                    type="button"
                    onClick={clearFile}
                    className="inline-flex items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] font-medium text-rose-300 hover:bg-rose-500/20"
                  >
                    <Trash2 className="h-3 w-3" />
                    Remove
                  </button>
                </div>
              </div>
            </div>
          )}
          {fileError && <p className="mt-1.5 text-xs text-rose-400">{fileError}</p>}
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-zinc-400">
            Motion Prompt <span className="text-zinc-600">(Optional)</span>
          </label>
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="e.g. Gentle camera push-in, wind in trees..."
            maxLength={500}
            className="min-h-[40px] w-full rounded-lg border border-zinc-800 bg-[#0b0c10] px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 focus:border-blue-500 focus:outline-none"
          />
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
            <label className="mb-1 block text-xs font-medium text-zinc-400">Quality</label>
            <select
              value="480p"
              disabled
              className="min-h-[40px] w-full rounded-lg border border-zinc-800/70 bg-[#0b0c10]/60 px-2.5 text-xs text-zinc-500"
            >
              <option value="480p">480p</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">Length</label>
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
      </div>

      <button
        type="submit"
        disabled={isSubmitting || !file}
        className="mt-4 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-zinc-100 px-4 py-2.5 text-sm font-medium text-zinc-950 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
      >
        {isSubmitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Uploading &amp; Submitting...
          </>
        ) : (
          <>
            Animate Image
            <ArrowRight className="h-4 w-4" />
          </>
        )}
      </button>
    </form>
  );
}
