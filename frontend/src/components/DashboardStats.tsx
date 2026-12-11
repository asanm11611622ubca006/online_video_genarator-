import { Activity, Cpu } from 'lucide-react';
import type { DashboardStatsData, SystemStatusData, VideoJob } from '../types/video';

interface DashboardStatsProps {
  stats: DashboardStatsData;
  jobs: VideoJob[];
  system: SystemStatusData | null;
  loading: boolean;
}

function MiniSparkBars({ color, heights }: { color: string; heights: number[] }) {
  return (
    <div className="flex h-8 items-end gap-1">
      {heights.map((h, idx) => (
        <span
          key={idx}
          style={{ height: `${h}%` }}
          className={`w-1.5 rounded-t-sm ${color} opacity-85`}
        />
      ))}
    </div>
  );
}

export function DashboardStats({ stats, jobs, system, loading }: DashboardStatsProps) {
  if (loading) {
    return (
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} className="h-20 animate-pulse rounded-xl border border-white/10 bg-zinc-900/60" />
        ))}
      </div>
    );
  }

  const items = [
    {
      label: 'Total',
      value: stats.total,
      dot: 'bg-sky-400',
      bar: 'bg-sky-400',
      heights: [35, 55, 45, 70, 85, 100],
    },
    {
      label: 'Completed',
      value: stats.completed,
      dot: 'bg-emerald-400',
      bar: 'bg-emerald-400',
      heights: [25, 40, 60, 50, 80, 95],
    },
    {
      label: 'Processing',
      value: stats.processing,
      dot: 'bg-amber-400',
      bar: 'bg-amber-400',
      heights: [40, 30, 55, 45, 65, 50],
    },
    {
      label: 'Failed',
      value: stats.failed,
      dot: 'bg-rose-400',
      bar: 'bg-rose-400',
      heights: [50, 35, 45, 25, 30, 20],
    },
  ];

  const t2vCount = jobs.filter((j) => j.generation_type === 't2v').length;
  const i2vCount = jobs.filter((j) => j.generation_type === 'i2v').length;
  const completedPct = stats.total === 0 ? 0 : Math.round((stats.completed / stats.total) * 100);
  const radius = 16;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (completedPct / 100) * circumference;

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
      {items.map((item) => (
        <div
          key={item.label}
          className="studio-panel flex items-end justify-between gap-2 rounded-xl px-3.5 py-3 transition hover:border-white/15"
        >
          <div>
            <div className="flex items-center gap-1.5">
              <span className={`h-1.5 w-1.5 rounded-full ${item.dot}`} />
              <span className="text-[11px] font-medium text-zinc-400">{item.label}</span>
            </div>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-white">{item.value}</p>
          </div>
          <MiniSparkBars color={item.bar} heights={item.heights} />
        </div>
      ))}

      {/* Graphical Success Ring + Live GPU Status */}
      <div className="studio-panel col-span-2 flex items-center justify-between gap-3 rounded-xl px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="relative flex h-11 w-11 shrink-0 items-center justify-center">
            <svg className="h-11 w-11 -rotate-90" viewBox="0 0 40 40">
              <circle
                cx="20"
                cy="20"
                r={radius}
                fill="none"
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="4"
              />
              <circle
                cx="20"
                cy="20"
                r={radius}
                fill="none"
                stroke="#34d399"
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className="transition-all duration-500"
              />
            </svg>
            <span className="absolute font-mono text-[10px] font-semibold text-zinc-200">
              {completedPct}%
            </span>
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-300">
              <Activity className="h-3.5 w-3.5 text-amber-400" />
              <span>T2V {t2vCount} · I2V {i2vCount}</span>
            </div>
            <div className="mt-1 flex items-center gap-1.5 font-mono text-[11px] text-zinc-400">
              <Cpu className="h-3 w-3 shrink-0 text-zinc-500" />
              <span className="truncate">
                GPU: {system?.spaces.t2v.stage ?? '—'} / {system?.spaces.i2v.stage ?? '—'}
              </span>
            </div>
          </div>
        </div>

        <span
          className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-medium ${
            system?.status === 'ok'
              ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-400'
              : 'border-amber-500/25 bg-amber-500/10 text-amber-400'
          }`}
        >
          {system ? (system.status === 'ok' ? 'GPU Ready' : 'Degraded') : '...'}
        </span>
      </div>
    </div>
  );
}
