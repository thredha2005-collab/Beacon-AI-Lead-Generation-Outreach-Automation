import * as React from 'react';

interface ProgressFunnelRowProps {
  label: string;
  count: number;
  total: number;
  colorClass?: string; // e.g. "bg-emerald-500"
}

export function ProgressFunnelRow({
  label,
  count,
  total,
  colorClass = 'bg-primary'
}: ProgressFunnelRowProps) {
  const percentage = total > 0 ? Math.round((count / total) * 100) : 0;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium text-foreground">{label}</span>
        <div className="flex items-center gap-2">
          <span className="font-semibold text-foreground">{count}</span>
          <span className="text-xs text-muted-foreground">({percentage}%)</span>
        </div>
      </div>
      
      <div className="h-2 w-full bg-muted/65 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${colorClass}`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}
