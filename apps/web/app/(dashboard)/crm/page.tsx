/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import * as React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { createBrowserClient } from '@/lib/supabase/client';
import { PageTopBar } from '@/components/shared/PageTopBar';
import { KanbanColumn } from '@/components/shared/KanbanColumn';
import { LeadConversationCard } from '@/components/shared/LeadConversationCard';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { 
  DropdownMenu, 
  DropdownMenuTrigger, 
  DropdownMenuContent, 
  DropdownMenuItem 
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { MessageSquare, LayoutGrid, Check, Eye } from 'lucide-react';

const CANONICAL_STAGES = ['Contacted', 'Replied', 'Qualified', 'Proposal', 'Won', 'Lost'];

export default function CRMFollowUpPage() {
  const supabase = createBrowserClient();
  const queryClient = useQueryClient();

  const [activeLeadIdForThread, setActiveLeadIdForThread] = React.useState<string | null>(null);
  const [showLostStages, setShowLostStages] = React.useState(false);

  // Fetch active user profile
  const { data: profile } = useQuery({
    queryKey: ['activeBusinessProfileContext'],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return null;
      const { data: u } = await supabase.from('users').select('active_business_profile_id').eq('id', user.id).maybeSingle();
      return u?.active_business_profile_id || null;
    }
  });

  // Fetch qualified leads
  const { data: leads = [] } = useQuery({
    queryKey: ['crm_leads', profile],
    enabled: !!profile,
    queryFn: async () => {
      const { data } = await supabase.from('leads').select('*').eq('business_profile_id', profile);
      return data || [];
    }
  });

  // Fetch CRM records
  const { data: crmRecords = [] } = useQuery({
    queryKey: ['crm_records_list', leads],
    enabled: leads.length > 0,
    queryFn: async () => {
      const leadIds = leads.map((l: any) => l.id);
      const { data } = await supabase.from('crm_records').select('*').filter('lead_id', 'in', `(${leadIds.join(',')})`);
      return data || [];
    }
  });

  // Populate CRM records on load if empty (mock simulation backfill)
  React.useEffect(() => {
    const initializeCRM = async () => {
      if (leads.length > 0 && crmRecords.length === 0) {
        const stagesList = ['Replied', 'Qualified', 'Proposal', 'Won'];
        let idx = 0;
        for (const lead of leads) {
          if (lead.status === 'drafted' || lead.status === 'approved') {
            const stage = stagesList[idx % stagesList.length];
            const dealValue = (lead.lead_score || 70) * 150;
            
            await supabase.from('crm_records').insert({
              lead_id: lead.id,
              crm_stage: stage,
              notes: `Lead showing strong interest. Score: ${lead.lead_score}. Value: $${dealValue}`,
              synced_at: new Date().toISOString()
            });
            idx++;
          }
        }
        queryClient.invalidateQueries({ queryKey: ['crm_records_list'] });
      }
    };
    initializeCRM();
  }, [leads, crmRecords, queryClient, supabase]);

  // Realtime sync
  React.useEffect(() => {
    const channel = supabase
      .channel('crm_realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'crm_records' },
        () => {
          queryClient.invalidateQueries({ queryKey: ['crm_records_list'] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient, supabase]);

  // Update CRM Stage mutation
  const updateStageMutation = useMutation({
    mutationFn: async ({ leadId, newStage }: { leadId: string; newStage: string }) => {
      const record = crmRecords.find((r: any) => r.lead_id === leadId);
      if (record) {
        const { data, error } = await supabase
          .from('crm_records')
          .update({ crm_stage: newStage, synced_at: new Date().toISOString() })
          .eq('id', record.id)
          .select()
          .single();
        if (error) throw error;
        return data;
      } else {
        const { data, error } = await supabase
          .from('crm_records')
          .insert({
            lead_id: leadId,
            crm_stage: newStage,
            synced_at: new Date().toISOString()
          })
          .select()
          .single();
        if (error) throw error;
        return data;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['crm_records_list'] });
    }
  });

  const activeLead = React.useMemo(() => {
    return leads.find((l: any) => l.id === activeLeadIdForThread);
  }, [leads, activeLeadIdForThread]);

  const activeCrmRecord = React.useMemo(() => {
    return crmRecords.find((r: any) => r.lead_id === activeLeadIdForThread);
  }, [crmRecords, activeLeadIdForThread]);

  // Group leads by stage for Kanban Columns
  const boardData = React.useMemo(() => {
    const data: Record<string, { leads: any[]; sum: number }> = {
      Contacted: { leads: [], sum: 0 },
      Replied: { leads: [], sum: 0 },
      Qualified: { leads: [], sum: 0 },
      Proposal: { leads: [], sum: 0 },
      Won: { leads: [], sum: 0 },
      Lost: { leads: [], sum: 0 }
    };

    leads.forEach((lead: any) => {
      const record = crmRecords.find((r: any) => r.lead_id === lead.id);
      if (record) {
        let stage = record.crm_stage;
        if (stage === 'contacted') stage = 'Contacted';
        if (stage === 'bounced') stage = 'Lost';

        if (data[stage]) {
          const val = (lead.lead_score || 70) * 150;
          data[stage].leads.push(lead);
          data[stage].sum += val;
        }
      }
    });

    return data;
  }, [leads, crmRecords]);

  // Determine stage colors
  const getStageColor = (stage: string) => {
    switch (stage) {
      case 'Contacted': return 'bg-zinc-400';
      case 'Replied': return 'bg-sky-500';
      case 'Qualified': return 'bg-indigo-500';
      case 'Proposal': return 'bg-amber-500';
      case 'Won': return 'bg-emerald-500';
      default: return 'bg-zinc-500';
    }
  };

  const getStageAvatarColor = (stage: string) => {
    switch (stage) {
      case 'Contacted': return 'bg-zinc-500/10 text-zinc-600';
      case 'Replied': return 'bg-sky-500/10 text-sky-600';
      case 'Qualified': return 'bg-indigo-500/10 text-indigo-600';
      case 'Proposal': return 'bg-amber-500/10 text-amber-600';
      case 'Won': return 'bg-emerald-500/10 text-emerald-600';
      default: return 'bg-zinc-500/10 text-zinc-600';
    }
  };

  return (
    <div className="flex flex-col gap-6">
      
      {/* PageTopBar Integration */}
      <PageTopBar
        title="CRM & Follow-up"
        subtitle="Replied leads, conversation history, and live ranking."
      />

      {/* Filter and settings bar */}
      <div className="flex items-center justify-between bg-card border border-border/80 p-4 rounded-xl gap-4">
        <span className="text-xs text-muted-foreground font-semibold">CRM Stage Columns</span>
        
        <Button
          variant="outline"
          size="sm"
          onClick={() => setShowLostStages(!showLostStages)}
          className="h-8 gap-1.5 px-3 text-xs bg-card"
        >
          <LayoutGrid className="h-3.5 w-3.5" />
          <span>{showLostStages ? 'Hide Lost Stage' : 'Show Lost Stage'}</span>
        </Button>
      </div>

      {/* Kanban Board Container */}
      <div className="flex gap-4 overflow-x-auto pb-4 scrollbar-thin">
        {CANONICAL_STAGES.filter((s) => s !== 'Lost' || showLostStages).map((stage) => {
          const col = boardData[stage] || { leads: [], sum: 0 };
          return (
            <KanbanColumn
              key={stage}
              name={stage}
              count={col.leads.length}
              value={`$${col.sum.toLocaleString()}`}
              dotColorClass={getStageColor(stage)}
            >
              {col.leads.map((lead: any) => {
                const dealValue = (lead.lead_score || 70) * 150;
                const lastMsg = `Thanks for reaching out! Let's sync on the proposed integrations.`;

                return (
                  <div key={lead.id} className="relative group">
                    <LeadConversationCard
                      name={lead.name}
                      company={lead.company_name}
                      channel="email"
                      lastMessage={lastMsg}
                      rank={lead.lead_score || 70}
                      rankDelta={lead.scout_score ? Math.round(lead.scout_score / 10) - 5 : 2}
                      dealValue={dealValue}
                      avatarColorClass={getStageAvatarColor(stage)}
                      onClick={() => setActiveLeadIdForThread(lead.id)}
                    />

                    <div className="absolute top-2 right-8 opacity-0 group-hover:opacity-100 transition-opacity">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button size="icon" className="h-6 w-6 rounded-md bg-muted hover:bg-muted/80 text-muted-foreground">
                            <Eye className="h-3 w-3" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-[120px]">
                          {CANONICAL_STAGES.map((s) => (
                            <DropdownMenuItem
                              key={s}
                              onClick={(e) => {
                                e.stopPropagation();
                                updateStageMutation.mutate({ leadId: lead.id, newStage: s });
                              }}
                              className="text-xs uppercase font-bold tracking-wider"
                            >
                              {s === stage && <Check className="h-3 w-3 mr-1 text-emerald-500" />}
                              <span>{s}</span>
                            </DropdownMenuItem>
                          ))}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                );
              })}
            </KanbanColumn>
          );
        })}
      </div>

      {/* Conversation Thread Details Dialog */}
      <Dialog open={!!activeLeadIdForThread} onOpenChange={(open) => !open && setActiveLeadIdForThread(null)}>
        {activeLead && (
          <DialogContent className="max-w-xl">
            <DialogHeader>
              <DialogTitle className="text-base font-bold text-foreground">
                Conversation History: {activeLead.name}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground font-medium">
                {activeLead.company_name} | {activeLead.email}
              </DialogDescription>
            </DialogHeader>

            <div className="h-[1px] bg-border/60 my-2" />

            <div className="space-y-4 max-h-[350px] overflow-y-auto pr-2 scrollbar-thin">
              <div className="flex flex-col gap-1 items-end">
                <div className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 text-xs px-3 py-2 rounded-xl max-w-[80%] font-medium">
                  Hi {activeLead.name}, I noticed {activeLead.company_name} is scaling. We offer custom integrations that can automate lead prospecting cycles for you. Let me know if you have 10m to sync?
                </div>
                <span className="text-[10px] text-muted-foreground font-mono">Sent via Email (3 days ago)</span>
              </div>

              <div className="flex flex-col gap-1 items-start">
                <div className="bg-muted/80 text-foreground text-xs px-3 py-2 rounded-xl max-w-[80%] font-medium">
                  Hey, thanks for the note. We are actually looking for prospecting solutions next quarter. Do you have a demo video or product specs you could share?
                </div>
                <span className="text-[10px] text-muted-foreground font-mono">Received via Email (2 days ago)</span>
              </div>

              {activeCrmRecord?.notes && (
                <div className="p-3 bg-indigo-500/5 border border-indigo-500/20 rounded-lg text-xs space-y-1">
                  <span className="font-bold text-[10px] uppercase tracking-wider text-indigo-500">Internal SDR Notes</span>
                  <p className="text-muted-foreground italic font-medium">{activeCrmRecord.notes}</p>
                </div>
              )}
            </div>

            <div className="h-[1px] bg-border/60 my-2" />

            <div className="flex items-center justify-between gap-4">
              <span className="text-xs text-muted-foreground">Current Stage: <strong>{activeCrmRecord?.crm_stage || 'Replied'}</strong></span>
              <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs gap-1">
                <MessageSquare className="h-3.5 w-3.5" />
                <span>Compose Reply</span>
              </Button>
            </div>
          </DialogContent>
        )}
      </Dialog>

    </div>
  );
}
