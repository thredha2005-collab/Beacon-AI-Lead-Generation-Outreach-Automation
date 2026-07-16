import * as React from 'react';

interface TagChipProps {
  label: string;
  colorClass?: string;
}

export function TagChip({
  label,
  colorClass = 'bg-zinc-500/10 text-zinc-700 dark:text-zinc-300 border-zinc-500/20'
}: TagChipProps) {
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] uppercase font-bold tracking-wider border ${colorClass}`}>
      {label}
    </span>
  );
}
