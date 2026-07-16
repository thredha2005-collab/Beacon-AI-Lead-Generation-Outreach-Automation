import * as React from 'react';
import { LucideIcon } from 'lucide-react';

interface ActivityFeedItemProps {
  icon: LucideIcon;
  agentName: string;
  actionText: string;
  timeText: string;
  iconColorClass?: string; // e.g. "bg-emerald-500/10 text-emerald-500"
  isLive?: boolean;
}

export function ActivityFeedItem({
  icon: Icon,
  agentName,
  actionText,
  timeText,
  iconColorClass = 'bg-primary/10 text-primary',
  isLive = false
}: ActivityFeedItemProps) {
  return (
    <div className="flex gap-4 relative group">
      {/* Tiny connecting vertical line (drawn by CSS border) */}
      <div className="absolute left-[18px] top-9 bottom-[-16px] w-[2px] bg-border/50 group-last:hidden" />

      {/* Tiny live pulsing status dot */}
      {isLive && (
        <span className="absolute -left-1 top-[14px] flex h-2 w-2">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
        </span>
      )}

      {/* Mini agent icon container */}
      <div className={`h-9 w-9 rounded-lg flex items-center justify-center flex-shrink-0 z-10 ${iconColorClass}`}>
        <Icon className="h-4 w-4" />
      </div>

      <div className="flex-1 space-y-0.5 pb-4 border-b border-border/40 group-last:border-none">
        <div className="flex items-center justify-between text-xs gap-2">
          <span className="font-semibold text-foreground">{agentName}</span>
          <span className="text-muted-foreground whitespace-nowrap">{timeText}</span>
        </div>
        <p className="text-sm text-muted-foreground pr-2">{actionText}</p>
      </div>
    </div>
  );
}
