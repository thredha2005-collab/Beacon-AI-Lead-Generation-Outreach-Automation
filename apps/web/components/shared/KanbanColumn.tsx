import * as React from 'react';

interface KanbanColumnProps {
  name: string;
  count: number;
  value: string;
  dotColorClass?: string;
  children: React.ReactNode;
}

export function KanbanColumn({
  name,
  count,
  value,
  dotColorClass = 'bg-primary',
  children
}: KanbanColumnProps) {
  return (
    <div className="flex flex-col gap-4 flex-1 min-w-[280px] bg-muted/20 p-4 rounded-xl border border-border/40">
      {/* Column Header */}
      <div className="flex items-center justify-between border-b border-border/60 pb-3">
        <div className="flex items-center gap-2">
          <span className={`h-2.5 w-2.5 rounded-full ${dotColorClass}`} />
          <h4 className="font-bold text-sm text-foreground">{name}</h4>
          <span className="text-[10px] font-bold bg-muted/65 text-muted-foreground px-2 py-0.5 rounded-full">
            {count}
          </span>
        </div>
        <span className="text-xs font-bold text-muted-foreground font-mono">{value}</span>
      </div>

      {/* Card List Area */}
      <div className="flex-1 flex flex-col gap-3.5 overflow-y-auto max-h-[620px] scrollbar-thin">
        {React.Children.count(children) === 0 ? (
          <div className="text-center py-8 text-xs text-muted-foreground italic border border-dashed border-border/60 rounded-xl">
            No leads in this stage.
          </div>
        ) : (
          children
        )}
      </div>
    </div>
  );
}
