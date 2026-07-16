import * as React from 'react';
import { Mail, MessageCircle } from 'lucide-react';

interface ApprovalListItemProps {
  name: string;
  company: string;
  previewText: string;
  channel: 'email' | 'whatsapp';
  isSelected: boolean;
  onClick?: () => void;
}

export function ApprovalListItem({
  name,
  company,
  previewText,
  channel,
  isSelected,
  onClick
}: ApprovalListItemProps) {
  const initials = name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div
      onClick={onClick}
      className={`p-4 border rounded-xl cursor-pointer transition-all flex gap-3.5 items-start ${
        isSelected
          ? 'bg-emerald-500/5 border-emerald-500/50 shadow-xs'
          : 'bg-card border-border hover:border-border-hover/80 hover:bg-muted/10'
      }`}
    >
      {/* Circle Initials Avatar */}
      <div className={`h-9 w-9 rounded-full flex items-center justify-center font-bold text-xs flex-shrink-0 ${
        isSelected 
          ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400' 
          : 'bg-zinc-500/10 text-zinc-600 dark:text-zinc-400'
      }`}>
        {initials}
      </div>

      <div className="flex-1 space-y-1 overflow-hidden">
        <div className="flex items-center justify-between gap-2">
          <h5 className="font-bold text-sm text-foreground truncate">{name}</h5>
          <span className="text-muted-foreground flex-shrink-0">
            {channel === 'email' ? (
              <Mail className="h-3.5 w-3.5 text-sky-500" />
            ) : (
              <MessageCircle className="h-3.5 w-3.5 text-emerald-500" />
            )}
          </span>
        </div>
        <p className="text-xs font-semibold text-muted-foreground truncate">{company}</p>
        <p className="text-xs text-muted-foreground line-clamp-1">{previewText}</p>
      </div>
    </div>
  );
}
