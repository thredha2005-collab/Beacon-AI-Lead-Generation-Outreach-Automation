import * as React from 'react';
import { Card } from '@/components/ui/card';
import { LucideIcon } from 'lucide-react';

interface StatCardProps {
  icon: LucideIcon;
  label: string;
  value: string | number;
  trend?: {
    value: string | number;
    isPositive: boolean;
  };
  iconColorClass?: string; // e.g. "bg-emerald-500/10 text-emerald-500"
}

export function StatCard({
  icon: Icon,
  label,
  value,
  trend,
  iconColorClass = 'bg-primary/10 text-primary'
}: StatCardProps) {
  return (
    <Card className="p-5 flex items-center justify-between border border-border/80 bg-card rounded-xl shadow-xs">
      <div className="flex items-center gap-4">
        {/* Rounded square icon container */}
        <div className={`p-3 rounded-lg ${iconColorClass}`}>
          <Icon className="h-5 w-5" />
        </div>
        
        <div className="space-y-0.5">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{label}</p>
          <h3 className="text-2xl font-bold tracking-tight text-foreground">{value}</h3>
        </div>
      </div>

      {trend && (
        <span
          className={`text-xs font-medium px-2 py-1 rounded-full border ${
            trend.isPositive
              ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
              : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20'
          }`}
        >
          {trend.isPositive ? '↑' : '↓'} {trend.value}
        </span>
      )}
    </Card>
  );
}
