/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import * as React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { createBrowserClient } from '@/lib/supabase/client';
import { PageTopBar } from '@/components/shared/PageTopBar';
import { ApprovalListItem } from '@/components/shared/ApprovalListItem';
import { ApprovalDetailPanel } from '@/components/shared/ApprovalDetailPanel';
import { Button } from '@/components/ui/button';
import { Sparkles, Check, Clock } from 'lucide-react';

export default function DispatchApprovalPage() {
  const supabase = createBrowserClient();
  const queryClient = useQueryClient();

  const [selectedMessageId, setSelectedMessageId] = React.useState<string | null>(null);

  // Fetch user active profile
  const { data: profile } = useQuery({
    queryKey: ['activeBusinessProfileContext'],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return null;
      const { data: u } = await supabase.from('users').select('active_business_profile_id').eq('id', user.id).maybeSingle();
      return u?.active_business_profile_id || null;
    }
  });

  // Fetch leads of active profile to filter messages
  const { data: leads = [] } = useQuery({
    queryKey: ['approval_leads', profile],
    enabled: !!profile,
    queryFn: async () => {
      const { data } = await supabase.from('leads').select('*').eq('business_profile_id', profile);
      return data || [];
    }
  });

  // Fetch messages awaiting approval
  const { data: messages = [], isLoading } = useQuery({
    queryKey: ['approval_messages', leads],
    enabled: leads.length > 0,
    queryFn: async () => {
      const leadIds = leads.map((l: any) => l.id);
      const { data } = await supabase
        .from('messages')
        .select('*')
        .eq('approval_status', 'pending')
        .filter('lead_id', 'in', `(${leadIds.join(',')})`);
      return data || [];
    }
  });

  // Set first message as selected by default
  React.useEffect(() => {
    if (messages.length > 0 && !selectedMessageId) {
      setSelectedMessageId(messages[0].id);
    }
  }, [messages, selectedMessageId]);

  // Realtime refetch
  React.useEffect(() => {
    const channel = supabase
      .channel('approval_realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'messages' },
        () => {
          queryClient.invalidateQueries({ queryKey: ['approval_messages'] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient, supabase]);

  // Mutations
  const updateStatusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: 'approved' | 'rejected' }) => {
      const { data, error } = await supabase
        .from('messages')
        .update({ approval_status: status })
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;

      // When approved, also create a CRM record so the lead appears in CRM Kanban
      if (status === 'approved' && data) {
        const leadId = data.lead_id;
        // Check if a CRM record already exists for this lead
        const { data: existingCrm } = await supabase
          .from('crm_records')
          .select('id')
          .eq('lead_id', leadId)
          .maybeSingle();

        if (!existingCrm) {
          const lead = leads.find((l: any) => l.id === leadId);
          const dealValue = (lead?.lead_score || 70) * 150;
          await supabase.from('crm_records').insert({
            lead_id: leadId,
            crm_stage: 'Contacted',
            notes: `Outreach approved and dispatched. Score: ${lead?.lead_score || 'N/A'}. Estimated deal value: $${dealValue}.`,
            synced_at: new Date().toISOString()
          });
        }
      }

      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['approval_messages'] });
      queryClient.invalidateQueries({ queryKey: ['crm_records_list'] });
      if (selectedMessageId === data.id) {
        const remaining = messages.filter((m: any) => m.id !== data.id);
        setSelectedMessageId(remaining.length > 0 ? remaining[0].id : null);
      }
    }
  });

  const tweakMessageMutation = useMutation({
    mutationFn: async ({ id, prompt }: { id: string; prompt: string }) => {
      const msg = messages.find((m: any) => m.id === id);
      if (!msg) return;
      const tweakedContent = `[AI Tweak Instructions: "${prompt}"]\n\n${msg.draft_content}`;
      const { data, error } = await supabase
        .from('messages')
        .update({ draft_content: tweakedContent })
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['approval_messages'] });
    }
  });

  const handleApproveAll = async () => {
    for (const m of messages) {
      await updateStatusMutation.mutateAsync({ id: m.id, status: 'approved' });
    }
  };

  const selectedMessage = React.useMemo(() => {
    return messages.find((m: any) => m.id === selectedMessageId);
  }, [messages, selectedMessageId]);

  const selectedLead = React.useMemo(() => {
    if (!selectedMessage) return null;
    return leads.find((l: any) => l.id === selectedMessage.lead_id);
  }, [leads, selectedMessage]);

  return (
    <div className="flex flex-col gap-6 h-full">
      
      {/* PageTopBar Layout */}
      <PageTopBar
        title="Dispatch & Approval"
        subtitle={`${messages.length} campaign drafts awaiting manual check-off.`}
      />

      {/* Campaign Actions bar */}
      <div className="flex items-center justify-between bg-card border border-border/80 p-4 rounded-xl gap-4">
        <span className="text-xs text-muted-foreground font-semibold">Bulk Actions Queue</span>
        
        <div className="flex items-center gap-3">
          <Button variant="outline" className="h-9 px-4 font-semibold text-xs bg-card flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Schedule Send</span>
          </Button>
          <Button
            onClick={handleApproveAll}
            disabled={messages.length === 0}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold h-9 px-4 text-xs flex items-center gap-1.5"
          >
            <Check className="h-3.5 w-3.5" />
            <span>Approve All</span>
          </Button>
        </div>
      </div>

      {/* Main Split View */}
      {isLoading ? (
        <div className="flex-1 flex items-center justify-center py-20 text-sm text-muted-foreground">
          <Sparkles className="h-5 w-5 mr-2 animate-spin text-emerald-500" />
          <span>Loading approval queue...</span>
        </div>
      ) : messages.length === 0 ? (
        <div className="flex-1 border border-dashed border-border/80 bg-card rounded-xl p-12 text-center flex flex-col items-center justify-center gap-3">
          <span className="text-sm font-semibold text-muted-foreground">No outreach messages awaiting approval.</span>
          <p className="text-xs text-muted-foreground max-w-sm">
            Import new leads under the <strong>Lead Scouting</strong> tab to automatically trigger generation.
          </p>
        </div>
      ) : (
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-3 gap-6 items-start h-[calc(100vh-270px)] overflow-hidden">
          
          {/* Left scrollable list */}
          <div className="lg:col-span-1 flex flex-col gap-3 overflow-y-auto pr-2 h-full scrollbar-thin">
            {messages.map((msg: any) => {
              const lead = leads.find((l: any) => l.id === msg.lead_id);
              return (
                <ApprovalListItem
                  key={msg.id}
                  name={lead?.name || 'N/A'}
                  company={lead?.company_name || 'N/A'}
                  previewText={msg.draft_content}
                  channel={msg.channel}
                  isSelected={msg.id === selectedMessageId}
                  onClick={() => setSelectedMessageId(msg.id)}
                />
              );
            })}
          </div>

          {/* Right Detail Pane */}
          <div className="lg:col-span-2 h-full overflow-hidden">
            {selectedMessage && selectedLead && (
              <ApprovalDetailPanel
                message={selectedMessage}
                lead={selectedLead}
                onApprove={async (id) => {
                  await updateStatusMutation.mutateAsync({ id, status: 'approved' });
                }}
                onReject={async (id) => {
                  await updateStatusMutation.mutateAsync({ id, status: 'rejected' });
                }}
                onTweak={async (id, prompt) => {
                  await tweakMessageMutation.mutateAsync({ id, prompt });
                }}
              />
            )}
          </div>

        </div>
      )}

    </div>
  );
}
