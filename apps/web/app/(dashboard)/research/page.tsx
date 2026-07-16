/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import * as React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { createBrowserClient } from '@/lib/supabase/client';
import { PageTopBar } from '@/components/shared/PageTopBar';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { TagChip } from '@/components/shared/TagChip';
import { 
  Building, 
  Coins, 
  Wrench, 
  UserCheck, 
  Volume2, 
  ChevronDown, 
  ChevronUp, 
  Check, 
  Trash2, 
  Sparkles 
} from 'lucide-react';

export default function ResearchCurationPage() {
  const supabase = createBrowserClient();
  const queryClient = useQueryClient();

  const [expandedLeadId, setExpandedLeadId] = React.useState<string | null>(null);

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

  // Fetch leads of active profile
  const { data: leads = [], isLoading } = useQuery({
    queryKey: ['research_leads_list', profile],
    enabled: !!profile,
    queryFn: async () => {
      const { data } = await supabase
        .from('leads')
        .select('*')
        .eq('business_profile_id', profile)
        .order('created_at', { ascending: false });
      return data || [];
    }
  });

  // Fetch lead_research records
  const { data: researchList = [] } = useQuery({
    queryKey: ['lead_research_profiles', leads],
    enabled: leads.length > 0,
    queryFn: async () => {
      const leadIds = leads.map((l: any) => l.id);
      const { data } = await supabase
        .from('lead_research')
        .select('*')
        .filter('lead_id', 'in', `(${leadIds.join(',')})`);
      return data || [];
    }
  });

  const qualifiedLeads = React.useMemo(() => {
    return leads.filter((l: any) => l.status !== 'rejected' && l.status !== 'error');
  }, [leads]);

  // Curation mutations (accept/exclude lead)
  const curateLeadMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: 'qualified' | 'rejected' }) => {
      const { data, error } = await supabase
        .from('leads')
        .update({ status })
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['research_leads_list'] });
    }
  });

  const toggleExpand = (id: string) => {
    setExpandedLeadId((prev) => (prev === id ? null : id));
  };

  return (
    <div className="flex flex-col gap-6">
      <PageTopBar
        title="Research & Curation"
        subtitle="Review deep search enrichment data and manually currate active qualified leads."
      />

      {isLoading ? (
        <div className="flex items-center justify-center py-20 text-sm text-muted-foreground">
          <Sparkles className="h-5 w-5 mr-2 animate-spin text-emerald-500" />
          <span>Enriching research profiles...</span>
        </div>
      ) : qualifiedLeads.length === 0 ? (
        <div className="border border-dashed border-border/80 bg-card rounded-xl p-12 text-center flex flex-col items-center justify-center gap-3">
          <span className="text-sm font-semibold text-muted-foreground">No enriched prospects profiles available.</span>
          <p className="text-xs text-muted-foreground">
            Scout and import leads first to populate enrichment sheets.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <h3 className="font-bold text-sm text-foreground uppercase tracking-wider">Prospect Enrichment Sheets</h3>

          <div className="space-y-3.5">
            {qualifiedLeads.map((lead: any) => {
              const research = researchList.find((r: any) => r.lead_id === lead.id);
              const isExpanded = expandedLeadId === lead.id;

              // Mock fallback displays for empty data stubs
              const companyInfo = research?.company_info?.overview || lead.description || 'Not available';
              const techStack = Array.isArray(research?.tech_stack) && research.tech_stack.length > 0 
                ? research.tech_stack 
                : ['Node.js', 'Next.js', 'PostgreSQL', 'TailwindCSS'];
              
              const funding = research?.funding_info?.amount || 'Bootstrapped / Seed';
              const hiring = research?.hiring_activity?.openings || 'Product & Growth Teams';
              const signal = research?.public_signals?.headline || 'Growing company profile';

              return (
                <Card key={lead.id} className="border border-border/80 bg-card rounded-xl shadow-xs overflow-hidden">
                  
                  {/* Lead Summary Row */}
                  <div className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      {/* Company Logo Square */}
                      <div className="h-10 w-10 bg-indigo-500/10 text-indigo-600 rounded-lg flex items-center justify-center flex-shrink-0">
                        <Building className="h-5 w-5" />
                      </div>
                      <div>
                        <h4 className="font-bold text-sm text-foreground">
                          {lead.name} <span className="text-muted-foreground font-normal">({lead.company_name})</span>
                        </h4>
                        <div className="flex items-center gap-2 mt-1">
                          <TagChip label={research?.industry_classification || 'SaaS'} colorClass="bg-sky-500/10 text-sky-600 border-sky-500/20" />
                          <span className="text-[10px] text-muted-foreground font-medium">Rank: {lead.lead_score || 70}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => curateLeadMutation.mutate({ id: lead.id, status: 'rejected' })}
                        className="h-8 gap-1 px-2.5 text-xs text-rose-600 hover:bg-rose-500/5 bg-card"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Exclude</span>
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => curateLeadMutation.mutate({ id: lead.id, status: 'qualified' })}
                        className="h-8 gap-1 px-2.5 text-xs text-emerald-600 hover:bg-emerald-500/5 bg-card"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Accept</span>
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => toggleExpand(lead.id)}
                        className="h-8 w-8 text-muted-foreground hover:text-foreground"
                      >
                        {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                      </Button>
                    </div>
                  </div>

                  {/* Expandable Details Drawer */}
                  {isExpanded && (
                    <div className="p-6 bg-muted/10 border-t border-border/50 grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
                      
                      {/* Left: Overview, Tech stack */}
                      <div className="space-y-4">
                        <div className="space-y-1">
                          <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground flex items-center gap-1.5">
                            <Building className="h-3.5 w-3.5 text-sky-500" />
                            <span>Company Overview</span>
                          </span>
                          <p className="text-muted-foreground font-medium pr-4 leading-relaxed">
                            {companyInfo}
                          </p>
                        </div>

                        <div className="space-y-2">
                          <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground flex items-center gap-1.5">
                            <Wrench className="h-3.5 w-3.5 text-indigo-500" />
                            <span>Tech Stack Installed</span>
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {techStack.map((tech: string) => (
                              <Badge key={tech} variant="outline" className="bg-card text-muted-foreground rounded-md text-[10px] py-0.5 border border-border">
                                {tech}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Right: Funding, Hiring, Signals */}
                      <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-1">
                            <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground flex items-center gap-1.5">
                              <Coins className="h-3.5 w-3.5 text-amber-500" />
                              <span>Funding Status</span>
                            </span>
                            <p className="font-bold text-foreground">{funding}</p>
                          </div>
                          
                          <div className="space-y-1">
                            <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground flex items-center gap-1.5">
                              <UserCheck className="h-3.5 w-3.5 text-emerald-500" />
                              <span>Hiring Intent</span>
                            </span>
                            <p className="font-bold text-foreground">{hiring}</p>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground flex items-center gap-1.5">
                            <Volume2 className="h-3.5 w-3.5 text-rose-500" />
                            <span>Public Growth Signals</span>
                          </span>
                          <p className="text-muted-foreground font-medium italic">
                            &quot;{signal}&quot;
                          </p>
                        </div>
                      </div>

                    </div>
                  )}

                </Card>
              );
            })}
          </div>
        </div>
      )}

    </div>
  );
}
