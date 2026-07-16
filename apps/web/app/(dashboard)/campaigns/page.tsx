/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import * as React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { createBrowserClient } from '@/lib/supabase/client';
import { PageTopBar } from '@/components/shared/PageTopBar';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { createCampaign, listLeads } from '@/lib/services/platform-service';
import { Plus, Trash2, AlertCircle, Send } from 'lucide-react';

export default function CampaignStudioPage() {
  const supabase = createBrowserClient();
  const queryClient = useQueryClient();

  const [campaignName, setCampaignName] = React.useState('');
  const [selectedIndustry, setSelectedIndustry] = React.useState('SaaS');
  const [sequence, setSequence] = React.useState<any[]>([
    { step: 1, channel: 'email', delay_hours: 0 },
    { step: 2, channel: 'linkedin', delay_hours: 24 }
  ]);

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

  // Fetch campaigns list
  const { data: campaigns = [] } = useQuery({
    queryKey: ['campaigns_roster', profile],
    enabled: !!profile,
    queryFn: async () => {
      const { data } = await supabase.from('campaigns').select('*').eq('business_profile_id', profile);
      return data || [];
    }
  });

  // Fetch leads of active profile to compile previews
  const { data: leads = [] } = useQuery({
    queryKey: ['campaign_leads_context', profile],
    enabled: !!profile,
    queryFn: async () => {
      return await listLeads(profile!);
    }
  });

  // Create Campaign Mutation
  const saveCampaignMutation = useMutation({
    mutationFn: async (isActive: boolean) => {
      if (!campaignName.trim()) return;
      return await createCampaign({
        business_profile_id: profile!,
        name: campaignName,
        sequence_steps: sequence,
        is_active: isActive
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['campaigns_roster'] });
      setCampaignName('');
      alert('Campaign saved successfully!');
    }
  });

  const addStep = () => {
    setSequence((prev) => [
      ...prev,
      { step: prev.length + 1, channel: 'email', delay_hours: 24 }
    ]);
  };

  const removeStep = (index: number) => {
    const updated = sequence.filter((_, idx) => idx !== index).map((step, idx) => ({
      ...step,
      step: idx + 1
    }));
    setSequence(updated);
  };

  const updateStepChannel = (index: number, channel: 'email' | 'linkedin') => {
    setSequence((prev) => 
      prev.map((step, idx) => idx === index ? { ...step, channel } : step)
    );
  };

  const updateStepDelay = (index: number, hours: number) => {
    setSequence((prev) => 
      prev.map((step, idx) => idx === index ? { ...step, delay_hours: hours } : step)
    );
  };

  // Preview generated email template using first matched lead
  const previewData = React.useMemo(() => {
    const matchedLead = leads.find((l: any) => l.industry === selectedIndustry || l.status === 'qualified') || leads[0];
    if (!matchedLead) return null;

    const sampleStep = sequence[0] || { step: 1, channel: 'email' };

    const subject = `Outreach for ${matchedLead.company_name} - prospecting optimizations`;
    const body = `Dear ${matchedLead.name || 'Prospect'},\n\nI noticed ${matchedLead.company_name} operates within the SaaS segment. With your current team size of ${matchedLead.company_size || '50-100'} and Seed funding alignment, I wanted to reach out.\n\nWe recently launched a platform to help businesses similar to yours: custom AI integrations and automated prospecting.\n\nSincerely,\nBeacon Sales Automation`;

    return { leadName: matchedLead.name, companyName: matchedLead.company_name, channel: sampleStep.channel, subject, body };
  }, [leads, selectedIndustry, sequence]);

  return (
    <div className="flex flex-col gap-6">
      <PageTopBar
        title="Campaign Studio"
        subtitle="Schedule automated message sequences, channels cadence, and draft structures."
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        
        {/* Left Column: Build Form */}
        <Card className="lg:col-span-2 p-6 border border-border bg-card rounded-xl shadow-xs space-y-6">
          <div>
            <h3 className="font-bold text-sm text-foreground uppercase tracking-wider">Configure Campaign Sequence</h3>
            <p className="text-xs text-muted-foreground mt-0.5">Define name, target criteria segment, and timeline delays.</p>
          </div>

          <div className="space-y-4">
            {/* Campaign Name */}
            <div className="space-y-1">
              <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Campaign Name</label>
              <Input
                value={campaignName}
                onChange={(e) => setCampaignName(e.target.value)}
                placeholder="e.g. Q3 SaaS Expansion Outbound"
                className="h-10 bg-card text-sm"
              />
            </div>

            {/* Target Industry Filter */}
            <div className="space-y-1">
              <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Audience Segment (Industry)</label>
              <Select value={selectedIndustry} onValueChange={setSelectedIndustry}>
                <SelectTrigger className="h-10 bg-card text-sm">
                  <SelectValue placeholder="Select target segment..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="SaaS">SaaS Companies</SelectItem>
                  <SelectItem value="Finance">Finance & Fintech</SelectItem>
                  <SelectItem value="Biotech">Biotech & Medical</SelectItem>
                  <SelectItem value="Logistics">Logistics & Delivery</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Sequence Steps Cadet */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Sequence Steps Cadence</label>
                <Button type="button" size="sm" onClick={addStep} className="h-8 text-xs font-bold gap-1 bg-zinc-500/10 hover:bg-zinc-500/15 text-foreground border border-border">
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Step</span>
                </Button>
              </div>

              <div className="space-y-2.5">
                {sequence.map((step, idx) => (
                  <div key={idx} className="p-3 border border-border/80 rounded-xl bg-muted/5 flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-3">
                      <span className="font-bold font-mono h-6 w-6 rounded-full bg-muted flex items-center justify-center text-muted-foreground">
                        {step.step}
                      </span>
                      
                      <div className="flex gap-2">
                        {['email', 'linkedin'].map((chan) => (
                          <button
                            key={chan}
                            type="button"
                            onClick={() => updateStepChannel(idx, chan as any)}
                            className={`px-2.5 py-1 rounded-md border text-[10px] uppercase font-bold tracking-wider transition-all ${
                              step.channel === chan
                                ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20'
                                : 'bg-card text-muted-foreground border-border'
                            }`}
                          >
                            {chan}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1.5">
                        <span className="text-muted-foreground">Delay</span>
                        <Input
                          type="number"
                          value={step.delay_hours}
                          onChange={(e) => updateStepDelay(idx, Number(e.target.value))}
                          className="h-8 w-16 text-center text-xs bg-card"
                        />
                        <span className="text-muted-foreground">hrs</span>
                      </div>

                      <Button variant="ghost" size="icon" onClick={() => removeStep(idx)} className="h-8 w-8 text-rose-500 hover:bg-rose-500/5">
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

          </div>

          <div className="h-[1px] bg-border/60" />

          {/* Form Actions */}
          <div className="flex items-center justify-between gap-4">
            <Button
              onClick={() => saveCampaignMutation.mutate(false)}
              disabled={saveCampaignMutation.isPending || !campaignName.trim()}
              variant="outline"
              className="h-10 px-4 font-semibold text-xs bg-card"
            >
              Save as Draft
            </Button>
            <Button
              onClick={() => saveCampaignMutation.mutate(true)}
              disabled={saveCampaignMutation.isPending || !campaignName.trim()}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold h-10 px-5 text-xs flex items-center gap-1.5"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Approve & Schedule</span>
            </Button>
          </div>
        </Card>

        {/* Right Column: Live Copy Preview */}
        <div className="space-y-4">
          <h3 className="font-bold text-sm text-foreground uppercase tracking-wider">Outreach Copy Preview</h3>
          
          {previewData ? (
            <Card className="p-5 border border-border bg-card rounded-xl shadow-xs space-y-4 flex flex-col min-h-[360px]">
              <div className="space-y-1">
                <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground">Sample Lead Profile</span>
                <h4 className="font-bold text-sm text-foreground">{previewData.leadName}</h4>
                <p className="text-xs text-muted-foreground font-semibold">at {previewData.companyName}</p>
              </div>

              <div className="h-[1px] bg-border/60" />

              <div className="flex-1 flex flex-col gap-3">
                {previewData.channel === 'email' && (
                  <div className="p-3 border border-border/60 rounded-lg bg-muted/10 text-xs text-foreground font-medium truncate">
                    <span className="text-muted-foreground">Subject: </span>
                    {previewData.subject}
                  </div>
                )}
                
                <textarea
                  readOnly
                  value={previewData.body}
                  className="w-full flex-1 min-h-[200px] p-4 border border-border/80 rounded-lg bg-muted/5 text-xs text-foreground font-mono resize-none focus:outline-none"
                />
              </div>
            </Card>
          ) : (
            <Card className="p-8 border border-dashed border-border/80 rounded-xl text-center flex flex-col items-center justify-center gap-3 text-xs italic text-muted-foreground min-h-[220px]">
              <AlertCircle className="h-6 w-6 text-muted-foreground/60" />
              <span>Import leads under Lead Scouting to generate dynamic copywriting previews.</span>
            </Card>
          )}

          {/* Campaigns list display */}
          <Card className="p-5 border border-border bg-card rounded-xl shadow-xs space-y-3.5">
            <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground">Active Campaigns</span>
            <div className="space-y-2">
              {campaigns.length === 0 ? (
                <p className="text-xs text-muted-foreground italic">No campaigns scheduled.</p>
              ) : (
                campaigns.map((camp: any) => (
                  <div key={camp.id} className="flex items-center justify-between text-xs py-1.5 border-b border-border/40 last:border-none last:pb-0">
                    <span className="font-semibold text-foreground truncate max-w-[150px]">{camp.name}</span>
                    <Badge className={camp.is_active ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20' : 'bg-zinc-500/10 text-zinc-600 border border-zinc-500/20'}>
                      {camp.is_active ? 'active' : 'draft'}
                    </Badge>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>

      </div>
    </div>
  );
}
