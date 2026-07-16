import * as React from 'react';
import { Card } from '@/components/ui/card';
import { Mail, MessageCircle, Quote } from 'lucide-react';

interface LeadConversationCardProps {
  name: string;
  company: string;
  channel: 'email' | 'whatsapp';
  lastMessage: string;
  rank: number;
  rankDelta?: number;
  dealValue: string | number;
  avatarColorClass?: string;
  onClick?: () => void;
}

export function LeadConversationCard({
  name,
  company,
  channel,
  lastMessage,
  rank,
  rankDelta = 0,
  dealValue,
  avatarColorClass = 'bg-indigo-500/10 text-indigo-500',
  onClick
}: LeadConversationCardProps) {
  const initials = name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <Card
      onClick={onClick}
      className="p-4 border border-border/80 bg-card rounded-xl hover:border-primary/50 transition-all cursor-pointer shadow-xs flex flex-col gap-3"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {/* Avatar circle */}
          <div className={`h-8 w-8 rounded-full flex items-center justify-center font-bold text-xs ${avatarColorClass}`}>
            {initials}
          </div>
          <div>
            <h5 className="font-bold text-sm text-foreground truncate max-w-[120px]">{name}</h5>
            <p className="text-xs text-muted-foreground truncate max-w-[120px]">{company}</p>
          </div>
        </div>

        {/* Channel Icon Top-Right */}
        <div className="text-muted-foreground flex-shrink-0">
          {channel === 'email' ? (
            <Mail className="h-4 w-4 text-sky-500" />
          ) : (
            <MessageCircle className="h-4 w-4 text-emerald-500" />
          )}
        </div>
      </div>

      {/* Quoted Last Message */}
      <div className="relative pl-6 py-1">
        <Quote className="absolute left-0 top-1 h-3.5 w-3.5 text-muted-foreground/35 transform rotate-180" />
        <p className="text-xs text-muted-foreground line-clamp-2 italic">
          {lastMessage || 'No conversation history.'}
        </p>
      </div>

      <div className="h-[1px] bg-border/60" />

      {/* Footer statistics */}
      <div className="flex items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-1">
          <span className="text-muted-foreground">Rank</span>
          <span className="font-bold text-foreground">{rank}</span>
          {rankDelta !== 0 && (
            <span className={rankDelta > 0 ? 'text-emerald-500 font-semibold' : 'text-rose-500 font-semibold'}>
              {rankDelta > 0 ? `+${rankDelta}` : rankDelta}
            </span>
          )}
        </div>

        <span className="font-bold text-foreground text-sm">
          {typeof dealValue === 'number' ? `$${dealValue.toLocaleString()}` : dealValue}
        </span>
      </div>
    </Card>
  );
}
