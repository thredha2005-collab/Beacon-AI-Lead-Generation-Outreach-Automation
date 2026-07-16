import * as React from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Play, Pause, LucideIcon } from 'lucide-react';

interface AgentStatusCardProps {
  icon: LucideIcon;
  name: string;
  role: string;
  status: 'working' | 'idle' | 'error';
  currentTask: string;
  throughput: string;
  iconColorClass?: string;
  onToggleStatus?: () => void;
}

export function AgentStatusCard({
  icon: Icon,
  name,
  role,
  status,
  currentTask,
  throughput,
  iconColorClass = 'bg-primary/10 text-primary',
  onToggleStatus
}: AgentStatusCardProps) {
  const statusConfig = {
    working: {
      text: 'Working',
      classes: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
    },
    idle: {
      text: 'Idle',
      classes: 'bg-zinc-500/10 text-zinc-600 dark:text-zinc-400 border-zinc-500/20'
    },
    error: {
      text: 'Error',
      classes: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20'
    }
  };

  const currentStatus = statusConfig[status];

  return (
    <Card className="p-5 border border-border bg-card rounded-xl flex flex-col gap-4 shadow-xs">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          {/* Agent Icon */}
          <div className={`p-2.5 rounded-lg ${iconColorClass} flex-shrink-0`}>
            <Icon className="h-5 w-5" />
          </div>
          <div>
            <h4 className="font-bold text-sm text-foreground">{name}</h4>
            <p className="text-xs text-muted-foreground">{role}</p>
          </div>
        </div>

        {/* Status Pill */}
        <span className={`text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full border ${currentStatus.classes}`}>
          {currentStatus.text}
        </span>
      </div>

      <div className="space-y-1">
        <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">Current Task</p>
        <p className="text-xs text-foreground truncate font-medium">
          {currentTask || 'Waiting in queue...'}
        </p>
      </div>

      <div className="h-[1px] bg-border/60" />

      <div className="flex items-center justify-between gap-4">
        <div className="text-xs">
          <span className="text-muted-foreground">Throughput: </span>
          <span className="font-semibold text-foreground">{throughput}</span>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={onToggleStatus}
          className="h-8 gap-1.5 px-3 text-xs bg-card"
        >
          {status === 'working' ? (
            <>
              <Pause className="h-3 w-3" />
              <span>Pause</span>
            </>
          ) : (
            <>
              <Play className="h-3 w-3" />
              <span>Resume</span>
            </>
          )}
        </Button>
      </div>
    </Card>
  );
}
