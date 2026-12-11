import { Activity, Cpu, Database, RefreshCw, Server } from 'lucide-react';
import type { SystemStatusData } from '../types/video';

interface SystemPageProps {
  system: SystemStatusData | null;
  loading: boolean;
  onRefresh: () => void;
}

export function SystemPage({ system, loading, onRefresh }: SystemPageProps) {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-[#14161c] p-5">
        <div>
          <h2 className="text-base font-semibold text-zinc-100">System &amp; Infrastructure Health</h2>
          <p className="mt-0.5 text-xs text-zinc-400">
            Live telemetry from Cloudflare Worker, D1, KV, and Hugging Face Spaces API
          </p>
        </div>
        <button
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Status
        </button>
      </div>

      {!system ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-32 animate-pulse rounded-xl border border-zinc-800 bg-[#14161c]" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Backend & API Health */}
          <div className="rounded-xl border border-zinc-800 bg-[#14161c] p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
                <Server className="h-4 w-4 text-blue-400" />
                Backend &amp; API Gateway
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                  system.backend_connected
                    ? 'bg-emerald-500/10 text-emerald-400'
                    : 'bg-rose-500/10 text-rose-400'
                }`}
              >
                {system.status.toUpperCase()}
              </span>
            </div>
            <dl className="space-y-2 text-xs">
              <div className="flex justify-between">
                <dt className="text-zinc-500">Backend Connection</dt>
                <dd className="text-zinc-200">
                  {system.backend_connected ? 'Connected (Cloudflare Worker)' : 'Disconnected'}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-zinc-500">Real-Time Updates</dt>
                <dd className="text-zinc-200">Adaptive HTTP Polling (3s active)</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-zinc-500">Last Checked</dt>
                <dd className="font-mono text-zinc-400">
                  {new Date(system.checked_at).toLocaleTimeString()}
                </dd>
              </div>
            </dl>
          </div>

          {/* Queue & Storage Usage */}
          <div className="rounded-xl border border-zinc-800 bg-[#14161c] p-5">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-zinc-100">
              <Database className="h-4 w-4 text-emerald-400" />
              Queue &amp; Storage (D1 + KV)
            </div>
            <dl className="space-y-2 text-xs">
              <div className="flex justify-between">
                <dt className="text-zinc-500">Active Queue (Queued / Processing)</dt>
                <dd className="font-mono text-amber-400">{system.stats.processing}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-zinc-500">Completed Videos Stored</dt>
                <dd className="font-mono text-emerald-400">{system.stats.completed}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-zinc-500">Total Database Records</dt>
                <dd className="font-mono text-zinc-200">{system.stats.total}</dd>
              </div>
            </dl>
          </div>

          {/* T2V & I2V GPU Space Availability */}
          {[
            { title: 'Text-to-Video GPU Space', info: system.spaces.t2v },
            { title: 'Image-to-Video GPU Space', info: system.spaces.i2v },
          ].map(({ title, info }) => (
            <div key={title} className="rounded-xl border border-zinc-800 bg-[#14161c] p-5">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
                  <Cpu className="h-4 w-4 text-zinc-300" />
                  {title}
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                    info.available
                      ? 'bg-emerald-500/10 text-emerald-400'
                      : 'bg-rose-500/10 text-rose-400'
                  }`}
                >
                  <Activity className="h-3 w-3" />
                  {info.stage}
                </span>
              </div>
              <dl className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <dt className="text-zinc-500">Space ID</dt>
                  <dd className="font-mono text-zinc-200">{info.space_id}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-zinc-500">Model</dt>
                  <dd className="text-zinc-200">{info.model_name}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-zinc-500">GPU Hardware</dt>
                  <dd className="font-mono text-zinc-300">{info.hardware}</dd>
                </div>
              </dl>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
