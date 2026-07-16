/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import * as React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { createBrowserClient } from '@/lib/supabase/client';
import { PageTopBar } from '@/components/shared/PageTopBar';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { 
  AlertCircle, 
  Flame, 
  ThermometerSnowflake, 
  Activity, 
  RefreshCw, 
  Sparkles, 
  Lightbulb, 
  Sliders,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';

export default function OptimizationCenterPage() {
  const supabase = createBrowserClient();
  const queryClient = useQueryClient();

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

  // Query optimization reports
  const { data: reports = [], isLoading, isRefetching } = useQuery({
    queryKey: ['optimization_reports_list', profile],
    enabled: !!profile,
    queryFn: async () => {
      const { data } = await supabase
        .from('optimization_reports')
        .select('*')
        .eq('business_profile_id', profile)
        .order('created_at', { ascending: false });
      return data || [];
    }
  });

  // Mutation to run Optimizer Agent
  const runOptimizationMutation = useMutation({
    mutationFn: async () => {
      if (!profile) throw new Error('No active business profile');
      const response = await fetch('/api/optimize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profileId: profile })
      });
      if (!response.ok) {
        throw new Error('Failed to run optimization');
      }
      return await response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['optimization_reports_list'] });
    }
  });

  const latestReport = reports[0];
  const reportData = latestReport?.report_data || null;

  return (
    <div className="flex flex-col gap-6 h-full">
      <PageTopBar
        title="Optimization Center"
        subtitle="Analyses leads responses velocity, sentiment classifications, and optimal sends timing."
      />

      {/* Action Bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between bg-card border border-border/80 p-4 rounded-xl gap-4">
        <div className="space-y-1">
          <span className="text-xs text-muted-foreground font-semibold">Model Status</span>
          <p className="text-[10px] text-muted-foreground">
            {latestReport 
              ? `Last calculated report: ${new Date(latestReport.created_at).toLocaleString()}`
              : 'No optimization reports generated yet.'}
          </p>
        </div>

        <Button
          onClick={() => runOptimizationMutation.mutate()}
          disabled={runOptimizationMutation.isPending || isRefetching || !profile}
          className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold h-9 px-4 text-xs flex items-center gap-1.5 self-end sm:self-auto"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${runOptimizationMutation.isPending ? 'animate-spin' : ''}`} />
          <span>{runOptimizationMutation.isPending ? 'Analyzing metrics...' : 'Calculate Suggestions'}</span>
        </Button>
      </div>

      {isLoading ? (
        <div className="flex-1 flex items-center justify-center py-20 text-sm text-muted-foreground">
          <Sparkles className="h-5 w-5 mr-2 animate-spin text-emerald-500" />
          <span>Loading optimization stats...</span>
        </div>
      ) : !reportData ? (
        <Card className="p-12 border border-dashed border-border/80 rounded-xl text-center flex flex-col items-center justify-center gap-3 text-xs italic text-muted-foreground">
          <AlertCircle className="h-7 w-7 text-muted-foreground/60 animate-pulse" />
          <div className="space-y-2 max-w-sm">
            <span className="font-bold text-foreground not-italic text-sm">No optimization data yet</span>
            <p className="text-[10px] text-muted-foreground not-italic">
              You need to send outreach messages and receive replies, opens, or clicks to calculate engagement segments.
            </p>
            <Button
              onClick={() => runOptimizationMutation.mutate()}
              disabled={runOptimizationMutation.isPending || !profile}
              variant="outline"
              className="h-8 mt-2 text-xs font-semibold px-4"
            >
              Run Mock Analysis Now
            </Button>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          
          {/* Left Columns - Lead Tabs */}
          <div className="lg:col-span-2 space-y-4">
            <Tabs defaultValue="hot" className="w-full">
              <TabsList className="grid grid-cols-3 max-w-[400px]">
                <TabsTrigger value="hot" className="flex items-center gap-1.5 text-xs">
                  <Flame className="h-3.5 w-3.5 text-rose-500 fill-rose-500" />
                  <span>Hot ({reportData.hot_leads?.length || 0})</span>
                </TabsTrigger>
                <TabsTrigger value="warm" className="flex items-center gap-1.5 text-xs">
                  <Activity className="h-3.5 w-3.5 text-amber-500" />
                  <span>Warm ({reportData.warm_leads?.length || 0})</span>
                </TabsTrigger>
                <TabsTrigger value="cold" className="flex items-center gap-1.5 text-xs">
                  <ThermometerSnowflake className="h-3.5 w-3.5 text-sky-500" />
                  <span>Cold ({reportData.cold_leads?.length || 0})</span>
                </TabsTrigger>
              </TabsList>

              <div className="mt-4">
                <TabsContent value="hot" className="focus:outline-none space-y-3">
                  {(!reportData.hot_leads || reportData.hot_leads.length === 0) ? (
                    <div className="p-8 text-center text-xs text-muted-foreground border border-dashed border-border/80 rounded-xl bg-card">
                      No highly engaged leads classified yet.
                    </div>
                  ) : (
                    reportData.hot_leads.map((l: any) => (
                      <Card key={l.id} className="p-4 flex items-start justify-between bg-card border-l-4 border-l-rose-500">
                        <div className="space-y-1">
                          <h4 className="font-semibold text-xs text-foreground">{l.name}</h4>
                          <p className="text-[10px] text-muted-foreground">{l.company_name} • Scored Tier: Hot</p>
                        </div>
                        <span className="text-[10px] bg-rose-500/10 text-rose-600 px-2 py-0.5 rounded font-medium">
                          {l.reason}
                        </span>
                      </Card>
                    ))
                  )}
                </TabsContent>

                <TabsContent value="warm" className="focus:outline-none space-y-3">
                  {(!reportData.warm_leads || reportData.warm_leads.length === 0) ? (
                    <div className="p-8 text-center text-xs text-muted-foreground border border-dashed border-border/80 rounded-xl bg-card">
                      No warm engagement leads found.
                    </div>
                  ) : (
                    reportData.warm_leads.map((l: any) => (
                      <Card key={l.id} className="p-4 flex items-start justify-between bg-card border-l-4 border-l-amber-500">
                        <div className="space-y-1">
                          <h4 className="font-semibold text-xs text-foreground">{l.name}</h4>
                          <p className="text-[10px] text-muted-foreground">{l.company_name} • Scored Tier: Warm</p>
                        </div>
                        <span className="text-[10px] bg-amber-500/10 text-amber-600 px-2 py-0.5 rounded font-medium">
                          {l.reason}
                        </span>
                      </Card>
                    ))
                  )}
                </TabsContent>

                <TabsContent value="cold" className="focus:outline-none space-y-3">
                  {(!reportData.cold_leads || reportData.cold_leads.length === 0) ? (
                    <div className="p-8 text-center text-xs text-muted-foreground border border-dashed border-border/80 rounded-xl bg-card">
                      No cold leads registered.
                    </div>
                  ) : (
                    reportData.cold_leads.map((l: any) => (
                      <Card key={l.id} className="p-4 flex items-start justify-between bg-card border-l-4 border-l-sky-500">
                        <div className="space-y-1">
                          <h4 className="font-semibold text-xs text-foreground">{l.name}</h4>
                          <p className="text-[10px] text-muted-foreground">{l.company_name} • Scored Tier: Cold</p>
                        </div>
                        <span className="text-[10px] bg-sky-500/10 text-sky-600 px-2 py-0.5 rounded font-medium">
                          {l.reason}
                        </span>
                      </Card>
                    ))
                  )}
                </TabsContent>
              </div>
            </Tabs>
          </div>

          {/* Right Column - Insights & Suggestions */}
          <div className="lg:col-span-1 space-y-6">
            
            {/* Insights Panel */}
            <Card className="p-4 space-y-3 bg-card border border-border">
              <div className="flex items-center gap-1.5 border-b border-border/80 pb-2">
                <Lightbulb className="h-4 w-4 text-emerald-500" />
                <span className="text-xs font-bold text-foreground">Funnel Insights</span>
              </div>
              <ul className="space-y-2.5">
                {(reportData.insights || []).map((ins: string, i: number) => (
                  <li key={i} className="text-[11px] text-muted-foreground leading-relaxed flex items-start gap-2">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
                    <span>{ins}</span>
                  </li>
                ))}
              </ul>
            </Card>

            {/* Suggestions Panel */}
            <Card className="p-4 space-y-3 bg-card border border-border">
              <div className="flex items-center gap-1.5 border-b border-border/80 pb-2">
                <Sliders className="h-4 w-4 text-emerald-500" />
                <span className="text-xs font-bold text-foreground">Scouting & Copy Adjustments</span>
              </div>
              <ul className="space-y-2.5">
                {(reportData.suggestions || []).map((sug: string, i: number) => {
                  const isSuppressed = sug.includes('[WEIGHT ADJUSTMENTS SUPPRESSED]');
                  return (
                    <li key={i} className="text-[11px] text-muted-foreground leading-relaxed flex items-start gap-2">
                      {isSuppressed ? (
                        <AlertTriangle className="h-3.5 w-3.5 text-amber-500 shrink-0 mt-0.5" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
                      )}
                      <span className={isSuppressed ? 'text-amber-600 font-medium' : ''}>{sug}</span>
                    </li>
                  );
                })}
              </ul>
            </Card>

          </div>

        </div>
      )}
    </div>
  );
}
