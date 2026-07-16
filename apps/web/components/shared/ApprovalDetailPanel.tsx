'use client';

import * as React from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { TagChip } from './TagChip';
import { Mail, MessageCircle, Wand2 } from 'lucide-react';

interface ApprovalDetailPanelProps {
  message: {
    id: string;
    sequence_step: number;
    channel: string;
    draft_content: string;
    approval_status: string;
  };
  lead: {
    id: string;
    name: string;
    company_name: string;
    email: string;
    job_title: string;
    industry?: string;
    company_size?: string;
    funding_stage?: string;
    lead_score?: number;
  };
  onApprove: (id: string) => Promise<void>;
  onReject: (id: string) => Promise<void>;
  onTweak: (id: string, prompt: string) => Promise<void>;
}

export function ApprovalDetailPanel({
  message,
  lead,
  onApprove,
  onReject,
  onTweak
}: ApprovalDetailPanelProps) {
  const [tweakPrompt, setTweakPrompt] = React.useState('');
  const [isTweaking, setIsTweaking] = React.useState(false);
  const [previewContent, setPreviewContent] = React.useState(message.draft_content);

  // Sync state when message changes
  React.useEffect(() => {
    setPreviewContent(message.draft_content);
    setTweakPrompt('');
  }, [message]);

  const handleTweakSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tweakPrompt.trim()) return;
    setIsTweaking(true);
    try {
      await onTweak(message.id, tweakPrompt);
      // Simulate tweak response updating preview
      setPreviewContent((prev) => 
        `[TWEAKED WITH PROMPT: "${tweakPrompt}"]\n\n${prev}`
      );
      setTweakPrompt('');
    } catch (err) {
      console.error(err);
    } finally {
      setIsTweaking(false);
    }
  };

  const emailSubject = `Outreach for ${lead.company_name} - Integration & Synergies`;

  return (
    <Card className="flex-1 flex flex-col border border-border bg-card rounded-xl overflow-hidden shadow-xs h-full">
      {/* Header */}
      <div className="p-6 border-b border-border/60 bg-muted/5 flex items-start justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-lg font-bold text-foreground">
            {lead.name} <span className="text-muted-foreground font-normal text-sm">at {lead.company_name}</span>
          </h3>
          <p className="text-xs text-muted-foreground font-medium">{lead.job_title} | {lead.email}</p>
        </div>

        {/* Lead Score Indicator */}
        <div className="flex flex-col items-end gap-1 flex-shrink-0">
          <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground">Lead Score</span>
          <span className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
            {lead.lead_score || '75'}/100
          </span>
        </div>
      </div>

      {/* Tabs for Email vs WhatsApp */}
      <div className="p-6 flex-1 flex flex-col gap-6 overflow-y-auto">
        <Tabs defaultValue={message.channel === 'email' ? 'email' : 'whatsapp'} className="w-full flex-1 flex flex-col">
          <TabsList className="grid grid-cols-2 max-w-[280px]">
            <TabsTrigger value="email" disabled={message.channel !== 'email'} className="flex items-center gap-1.5 text-xs">
              <Mail className="h-3.5 w-3.5" />
              <span>Email</span>
            </TabsTrigger>
            <TabsTrigger value="whatsapp" disabled={message.channel !== 'whatsapp'} className="flex items-center gap-1.5 text-xs">
              <MessageCircle className="h-3.5 w-3.5" />
              <span>WhatsApp</span>
            </TabsTrigger>
          </TabsList>

          {/* Email Preview */}
          <TabsContent value="email" className="mt-4 flex-1 flex flex-col gap-3">
            <div className="p-3 border border-border/80 rounded-lg bg-muted/10 text-xs text-foreground font-medium">
              <span className="text-muted-foreground">Subject: </span>
              {emailSubject}
            </div>
            <textarea
              value={previewContent}
              onChange={(e) => setPreviewContent(e.target.value)}
              className="w-full flex-1 min-h-[180px] p-4 border border-border/80 rounded-lg bg-card text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-emerald-500 font-mono resize-none"
            />
          </TabsContent>

          {/* WhatsApp Preview */}
          <TabsContent value="whatsapp" className="mt-4 flex-1 flex flex-col">
            <textarea
              value={previewContent}
              onChange={(e) => setPreviewContent(e.target.value)}
              className="w-full flex-1 min-h-[220px] p-4 border border-border/80 rounded-lg bg-card text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-emerald-500 font-mono resize-none"
            />
          </TabsContent>
        </Tabs>

        {/* WHY THIS MESSAGE (Signals tags) */}
        <div className="space-y-2">
          <h5 className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground">Why this message?</h5>
          <div className="flex flex-wrap gap-2">
            <TagChip label={lead.industry || 'Technology'} colorClass="bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20" />
            <TagChip label={lead.company_size || '50-100'} colorClass="bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20" />
            <TagChip label={lead.funding_stage || 'Series A'} colorClass="bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20" />
            <TagChip label="High Interest Match" colorClass="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20" />
          </div>
        </div>

        {/* Dynamic Prompt Tweaker */}
        <form onSubmit={handleTweakSubmit} className="space-y-2">
          <label className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground flex items-center gap-1.5">
            <Wand2 className="h-3 w-3 text-indigo-500" />
            <span>Tweak message with a prompt</span>
          </label>
          <div className="flex gap-2">
            <Input
              value={tweakPrompt}
              onChange={(e) => setTweakPrompt(e.target.value)}
              placeholder="e.g. 'Make it sound more casual', 'Focus on our custom integrations'"
              className="h-9 flex-1 bg-card text-sm"
              disabled={isTweaking}
            />
            <Button type="submit" size="sm" className="h-9 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold gap-1" disabled={isTweaking}>
              <span>{isTweaking ? 'Tuning...' : 'Apply'}</span>
            </Button>
          </div>
        </form>
      </div>

      {/* Action buttons footer */}
      <div className="p-6 border-t border-border/60 bg-muted/5 flex items-center justify-between gap-4">
        <Button variant="outline" onClick={() => onReject(message.id)} className="text-rose-600 border-rose-500/20 hover:bg-rose-500/10 h-10 px-4 font-semibold text-xs">
          Reject Draft
        </Button>
        
        <div className="flex items-center gap-3">
          <Button variant="outline" className="h-10 px-4 font-semibold text-xs bg-card">Hold</Button>
          <Button onClick={() => onApprove(message.id)} className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold h-10 px-5 text-xs">
            Approve & Schedule
          </Button>
        </div>
      </div>
    </Card>
  );
}
