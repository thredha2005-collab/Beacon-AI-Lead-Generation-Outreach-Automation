import * as React from 'react';
import { Circle } from 'lucide-react';

interface ServiceHealthRowProps {
  name: string;
  latencyMs: number | null;
  queueDepth: number | null;
  status: 'healthy' | 'degraded' | 'offline';
}

export function ServiceHealthRow({
  name,
  latencyMs,
  queueDepth,
  status
}: ServiceHealthRowProps) {
  const statusConfig = {
    healthy: {
      label: 'Healthy',
      colorClass: 'text-emerald-500 fill-emerald-500',
      badgeClass: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10'
    },
    degraded: {
      label: 'Degraded',
      colorClass: 'text-amber-500 fill-amber-500',
      badgeClass: 'text-amber-600 dark:text-amber-400 bg-amber-500/10'
    },
    offline: {
      label: 'Offline',
      colorClass: 'text-rose-500 fill-rose-500',
      badgeClass: 'text-rose-600 dark:text-rose-400 bg-rose-500/10'
    }
  };

  const current = statusConfig[status];

  return (
    <div className="flex items-center justify-between py-2 border-b border-border/40 last:border-none last:pb-0 text-sm">
      <div className="flex items-center gap-3">
        {/* Pulsing colored dot */}
        <Circle className={`h-2 w-2 ${current.colorClass}`} />
        <span className="font-semibold text-foreground font-mono text-xs">{name}</span>
      </div>

      <div className="flex items-center gap-4 text-xs font-medium">
        <span className="text-muted-foreground">
          {latencyMs !== null ? `${latencyMs}ms` : '—'}
        </span>
        <span className="text-muted-foreground font-mono">
          {queueDepth !== null ? `q${queueDepth}` : '—'}
        </span>
        <span className={`px-2 py-0.5 rounded-md font-semibold text-[10px] uppercase tracking-wider ${current.badgeClass}`}>
          {current.label}
        </span>
      </div>
    </div>
  );
}
