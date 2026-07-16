/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createBrowserClient } from '@/lib/supabase/client';
import { PageTopBar } from '@/components/shared/PageTopBar';
import { DataTable } from '@/components/shared/DataTable';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Search, Sparkles, Upload, FileSpreadsheet,
  CheckCircle, AlertCircle, Loader2, X,
  ArrowRight, Zap, Brain, Star, Mail
} from 'lucide-react';

type ImportStatus = 'idle' | 'loading' | 'success' | 'error';

interface Notification {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
  detail?: string;
  dismissible: boolean;
}

export default function LeadScoutingPage() {
  const supabase = createBrowserClient();
  const queryClient = useQueryClient();

  const [csvStatus, setCsvStatus] = React.useState<ImportStatus>('idle');
  const [hfStatus, setHfStatus] = React.useState<ImportStatus>('idle');
  const [notifications, setNotifications] = React.useState<Notification[]>([]);
  const [pipelineActive, setPipelineActive] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const addNotification = (n: Omit<Notification, 'id'>) => {
    const id = Date.now().toString();
    setNotifications(prev => [...prev, { ...n, id }]);
    // Auto-dismiss success/info after 8 seconds, errors stay until dismissed
    if (n.type !== 'error') {
      setTimeout(() => dismissNotification(id), 8000);
    }
  };

  const dismissNotification = (id: string) => {
    setNotifications(prev => prev.filter(n => n.id !== id));
  };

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

  // Fetch active business profile filters
  const { data: activeProfile } = useQuery({
    queryKey: ['activeProfileObject', profile],
    enabled: !!profile,
    queryFn: async () => {
      const { data } = await supabase.from('business_profiles').select('*').eq('id', profile).maybeSingle();
      return data;
    }
  });

  // Fetch leads of active profile
  const { data: leads = [], isLoading } = useQuery({
    queryKey: ['scouting_leads', profile],
    enabled: !!profile,
    queryFn: async () => {
      const { data } = await supabase
        .from('leads')
        .select('*')
        .eq('business_profile_id', profile)
        .order('created_at', { ascending: false });
      return data || [];
    },
    // Poll every 5 seconds when pipeline is active so scores update live
    refetchInterval: pipelineActive ? 5000 : false,
  });

  // Stop polling once all leads are no longer "new"
  React.useEffect(() => {
    if (leads.length > 0 && pipelineActive) {
      const hasNewLeads = leads.some((l: any) => l.status === 'new');
      if (!hasNewLeads) setPipelineActive(false);
    }
  }, [leads, pipelineActive]);

  // Realtime subscription
  React.useEffect(() => {
    if (!profile) return;
    const channel = supabase
      .channel('leads_scouting_realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'leads' }, () => {
        queryClient.invalidateQueries({ queryKey: ['scouting_leads'] });
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [profile, queryClient, supabase]);

  // ── Shared post-import handler ──────────────────────────────────────────────
  const handleImportResult = (json: any, sourceName: string) => {
    if (json.imported === 0 && json.skipped > 0) {
      addNotification({
        type: 'info',
        message: 'All leads already exist',
        detail: `${json.skipped} duplicate lead(s) were skipped — they are already in your database.`,
        dismissible: true,
      });
      return;
    }

    queryClient.invalidateQueries({ queryKey: ['scouting_leads'] });

    addNotification({
      type: 'success',
      message: `${json.imported} lead${json.imported !== 1 ? 's' : ''} imported from ${sourceName}`,
      detail: json.skipped > 0
        ? `${json.skipped} duplicate(s) skipped. The AI pipeline is now running automatically in the background.`
        : 'The AI pipeline is now running automatically in the background.',
      dismissible: true,
    });

    // Start background pipeline and begin polling
    if (json.imported > 0) {
      setPipelineActive(true);
      triggerPipeline(json.leads || []);
    }
  };

  // ── Trigger orchestration pipeline in background ────────────────────────────
  const triggerPipeline = async (importedLeads: any[]) => {
    if (!importedLeads.length) return;
    // Process leads sequentially to prevent concurrent filesystem write collisions in local mock DB
    for (const lead of importedLeads) {
      try {
        await fetch('/api/orchestrate-lead', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ leadId: lead.id }),
        });
      } catch (err) {
        console.warn(`[Orchestration] Failed to trigger lead ${lead.id}:`, err);
      }
    }
  };

  // ── Hugging Face import ─────────────────────────────────────────────────────
  const handleHuggingFaceImport = async () => {
    if (!profile) {
      addNotification({ type: 'error', message: 'No business profile selected', detail: 'Please complete onboarding first.', dismissible: true });
      return;
    }
    setHfStatus('loading');
    try {
      const res = await fetch('/api/import-leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profileId: profile, source: 'huggingface' }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Import failed');
      handleImportResult(json, 'Hugging Face');
    } catch (err: any) {
      addNotification({
        type: 'error',
        message: 'Hugging Face import failed',
        detail: err.message || 'Unknown error. Check your internet connection.',
        dismissible: true,
      });
    } finally {
      setHfStatus('idle');
    }
  };

  // ── CSV upload ──────────────────────────────────────────────────────────────
  const handleCSVUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // Allow re-selecting same file

    if (!file) return;
    if (!profile) {
      addNotification({ type: 'error', message: 'No business profile selected', detail: 'Please complete onboarding before importing leads.', dismissible: true });
      return;
    }

    const allowedTypes = ['.csv', '.json'];
    const ext = '.' + file.name.split('.').pop()?.toLowerCase();
    if (!allowedTypes.includes(ext)) {
      addNotification({ type: 'error', message: 'Unsupported file type', detail: `Only .csv and .json files are accepted. You uploaded: ${file.name}`, dismissible: true });
      return;
    }

    setCsvStatus('loading');
    try {
      const formData = new FormData();
      formData.append('profileId', profile);
      formData.append('source', 'csv');
      formData.append('file', file);

      const res = await fetch('/api/import-leads', { method: 'POST', body: formData });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Upload failed');
      handleImportResult(json, file.name);
    } catch (err: any) {
      addNotification({
        type: 'error',
        message: `Upload failed: ${file.name}`,
        detail: err.message || 'Could not parse or save the file. Make sure it has the correct format.',
        dismissible: true,
      });
    } finally {
      setCsvStatus('idle');
    }
  };

  const isAnythingLoading = csvStatus === 'loading' || hfStatus === 'loading';

  // Pipeline step summary
  const pipelineSteps = [
    { icon: Search, label: 'Scout', desc: 'Scores & qualifies', color: 'text-sky-500' },
    { icon: Brain, label: 'Research', desc: 'Deep company analysis', color: 'text-violet-500' },
    { icon: Star, label: 'Persona', desc: 'Ranks & prioritizes', color: 'text-amber-500' },
    { icon: Mail, label: 'Copy', desc: 'Drafts outreach', color: 'text-emerald-500' },
  ];

  const statusCounts = React.useMemo(() => {
    const counts: Record<string, number> = { new: 0, qualified: 0, researched: 0, ranked: 0, drafted: 0, rejected: 0, error: 0 };
    leads.forEach((l: any) => { if (counts[l.status] !== undefined) counts[l.status]++; });
    return counts;
  }, [leads]);

  const columns = [
    {
      header: 'Name',
      accessor: (item: any) => (
        <div className="font-semibold text-foreground">{item.name || 'N/A'}</div>
      )
    },
    {
      header: 'Company',
      accessor: (item: any) => (
        <div>
          <span className="font-bold text-xs">{item.company_name}</span>
          {item.location && <span className="text-[10px] text-muted-foreground ml-1">({item.location})</span>}
        </div>
      )
    },
    {
      header: 'Role / Job Title',
      accessor: (item: any) => (
        <div className="text-muted-foreground text-xs">{item.job_title || 'N/A'}</div>
      )
    },
    {
      header: 'Scout Score',
      accessor: (item: any) => (
        item.scout_score !== null ? (
          <span className={`font-bold font-mono ${
            item.scout_score >= 80 ? 'text-emerald-500'
              : item.scout_score >= 60 ? 'text-amber-500'
              : 'text-rose-500'
          }`}>
            {item.scout_score}
          </span>
        ) : (
          <span className="text-muted-foreground/40 font-mono text-xs">—</span>
        )
      )
    },
    {
      header: 'Status',
      accessor: (item: any) => {
        const colors: Record<string, string> = {
          new: 'bg-zinc-500/10 text-zinc-500 border-zinc-500/20',
          qualified: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
          rejected: 'bg-rose-500/10 text-rose-600 border-rose-500/20',
          researched: 'bg-sky-500/10 text-sky-600 border-sky-500/20',
          ranked: 'bg-indigo-500/10 text-indigo-600 border-indigo-500/20',
          drafted: 'bg-amber-500/10 text-amber-600 border-amber-500/20',
          approved: 'bg-emerald-600/10 text-emerald-700 border-emerald-600/20',
          sent: 'bg-teal-500/10 text-teal-600 border-teal-500/20',
          error: 'bg-rose-600/10 text-rose-600 border-rose-600/20',
        };
        const isProcessing = item.status === 'new';
        return (
          <div className="flex items-center gap-1.5">
            {isProcessing && pipelineActive && (
              <Loader2 className="h-3 w-3 animate-spin text-sky-500 flex-shrink-0" />
            )}
            <Badge variant="outline" className={`text-[10px] uppercase font-bold tracking-wider rounded-md py-0.5 border ${colors[item.status] || colors.new}`}>
              {item.status}
            </Badge>
          </div>
        );
      }
    },
    {
      header: 'Origin',
      accessor: (item: any) => (
        <span className="text-[10px] font-semibold text-muted-foreground uppercase font-mono tracking-wider">
          {item.data_origin === 'user_upload' ? '📁 CSV' : '🤗 HF'}
        </span>
      )
    }
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageTopBar
        title="Lead Scouting"
        subtitle="Import leads from CSV files or Hugging Face — the AI pipeline runs automatically after import."
      />

      {/* Notifications stack */}
      {notifications.length > 0 && (
        <div className="flex flex-col gap-2">
          {notifications.map(n => (
            <div key={n.id} className={`flex items-start gap-3 px-4 py-3 rounded-xl border transition-all ${
              n.type === 'success' ? 'bg-emerald-500/10 text-emerald-700 border-emerald-500/20'
              : n.type === 'error' ? 'bg-rose-500/10 text-rose-700 border-rose-500/20'
              : 'bg-sky-500/10 text-sky-700 border-sky-500/20'
            }`}>
              <div className="flex-shrink-0 mt-0.5">
                {n.type === 'success' && <CheckCircle className="h-4 w-4" />}
                {n.type === 'error' && <AlertCircle className="h-4 w-4" />}
                {n.type === 'info' && <Zap className="h-4 w-4" />}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold">{n.message}</p>
                {n.detail && <p className="text-xs opacity-80 mt-0.5">{n.detail}</p>}
              </div>
              {n.dismissible && (
                <button onClick={() => dismissNotification(n.id)} className="flex-shrink-0 opacity-60 hover:opacity-100 transition-opacity">
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Pipeline running banner */}
      {pipelineActive && (
        <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-violet-500/10 border border-violet-500/20 text-violet-700">
          <Loader2 className="h-4 w-4 animate-spin flex-shrink-0" />
          <div className="flex-1">
            <p className="text-sm font-bold">AI Pipeline Running Automatically</p>
            <p className="text-xs opacity-80">Leads are being scored, researched, and drafted — this may take a few minutes. The table updates live.</p>
          </div>
          <div className="hidden md:flex items-center gap-1">
            {pipelineSteps.map((step, i) => (
              <React.Fragment key={step.label}>
                <div className="flex flex-col items-center gap-0.5">
                  <step.icon className={`h-3.5 w-3.5 ${step.color}`} />
                  <span className="text-[9px] font-bold uppercase tracking-wider opacity-70">{step.label}</span>
                </div>
                {i < pipelineSteps.length - 1 && <ArrowRight className="h-3 w-3 opacity-40 mx-1" />}
              </React.Fragment>
            ))}
          </div>
        </div>
      )}

      {/* Upload / Source panel */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        <Card className="lg:col-span-2 p-6 border border-border bg-card rounded-xl flex flex-col gap-6 shadow-xs">
          <div>
            <h3 className="font-bold text-sm text-foreground uppercase tracking-wider">Source Prospects Data</h3>
            <p className="text-xs text-muted-foreground mt-0.5">After import, leads are automatically scored, researched, and outreach drafts are created.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* CSV upload box */}
            <div
              className={`relative border border-dashed rounded-xl p-5 flex flex-col items-center justify-center text-center gap-3 cursor-pointer transition-all min-h-[140px] ${
                csvStatus === 'loading'
                  ? 'border-sky-500/50 bg-sky-500/5 cursor-not-allowed'
                  : 'border-border/80 hover:border-primary/50 bg-muted/5 hover:bg-muted/10 hover:shadow-sm'
              }`}
              onClick={() => !isAnythingLoading && fileInputRef.current?.click()}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.json"
                onChange={handleCSVUpload}
                className="hidden"
                disabled={isAnythingLoading}
              />
              {csvStatus === 'loading' ? (
                <Loader2 className="h-7 w-7 text-sky-500 animate-spin" />
              ) : (
                <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
                  <Upload className="h-5 w-5 text-primary" />
                </div>
              )}
              <div>
                <span className="text-sm font-bold text-foreground">
                  {csvStatus === 'loading' ? 'Uploading & Processing...' : 'Upload CSV or JSON'}
                </span>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Click to browse. Any columns like name, email, company, job title are auto-detected.
                </p>
              </div>
              <span className="text-[10px] font-semibold text-muted-foreground/60 uppercase tracking-wider">
                .csv or .json
              </span>
            </div>

            {/* Hugging Face demo button */}
            <div className="border border-border bg-muted/10 rounded-xl p-5 flex flex-col items-center justify-center text-center gap-3 min-h-[140px]">
              <div className="h-10 w-10 rounded-xl bg-emerald-500/10 flex items-center justify-center">
                <FileSpreadsheet className="h-5 w-5 text-emerald-500" />
              </div>
              <div>
                <span className="text-sm font-bold text-foreground">Hugging Face Dataset</span>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Instantly pull 25 real SaaS B2B company leads as sample data.
                </p>
              </div>
              <Button
                onClick={handleHuggingFaceImport}
                disabled={isAnythingLoading || !profile}
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs h-8 gap-1.5 w-full max-w-[160px]"
              >
                {hfStatus === 'loading' ? (
                  <><Loader2 className="h-3.5 w-3.5 animate-spin" /><span>Fetching...</span></>
                ) : (
                  <><Sparkles className="h-3.5 w-3.5" /><span>Use Sample Data</span></>
                )}
              </Button>
            </div>
          </div>

          {/* Pipeline explanation */}
          <div className="border-t border-border/60 pt-4">
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-3">What happens after import</p>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {pipelineSteps.map((step, i) => (
                <div key={step.label} className="flex items-start gap-2">
                  <div className={`h-6 w-6 rounded-lg flex items-center justify-center flex-shrink-0 ${
                    i === 0 ? 'bg-sky-500/10' : i === 1 ? 'bg-violet-500/10' : i === 2 ? 'bg-amber-500/10' : 'bg-emerald-500/10'
                  }`}>
                    <step.icon className={`h-3.5 w-3.5 ${step.color}`} />
                  </div>
                  <div>
                    <p className="text-[11px] font-bold text-foreground">{i + 1}. {step.label}</p>
                    <p className="text-[10px] text-muted-foreground">{step.desc}</p>
                  </div>
                </div>
              ))}
            </div>
            <p className="text-[10px] text-muted-foreground/70 mt-3">
              ✦ Everything runs automatically — you don&apos;t need to do anything manually.
            </p>
          </div>
        </Card>

        {/* ICP / stats card */}
        <div className="flex flex-col gap-4">
          <Card className="p-5 border border-border bg-card rounded-xl shadow-xs space-y-4">
            <div className="flex items-center gap-2 border-b border-border/60 pb-3">
              <Search className="h-4 w-4 text-primary" />
              <h3 className="font-bold text-sm text-foreground uppercase tracking-wider">Target ICP</h3>
            </div>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Target Titles</span>
                <div className="flex flex-wrap gap-1.5">
                  {(activeProfile?.audience_filter?.roles || ['Founder', 'CEO', 'CTO']).map((role: string) => (
                    <span key={role} className="text-[10px] font-semibold px-2 py-0.5 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 rounded-md">
                      {role}
                    </span>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Industries</span>
                <div className="flex flex-wrap gap-1.5">
                  {(activeProfile?.audience_filter?.industries || ['SaaS', 'Finance', 'Logistics']).map((ind: string) => (
                    <span key={ind} className="text-[10px] font-semibold px-2 py-0.5 bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20 rounded-md">
                      {ind}
                    </span>
                  ))}
                </div>
              </div>
              {!profile && (
                <p className="text-[10px] text-amber-500 font-semibold">⚠ Complete onboarding to enable imports.</p>
              )}
            </div>
          </Card>

          {/* Pipeline progress stats */}
          {leads.length > 0 && (
            <Card className="p-5 border border-border bg-card rounded-xl shadow-xs space-y-3">
              <h3 className="font-bold text-xs text-foreground uppercase tracking-wider">Pipeline Progress</h3>
              {[
                { label: 'New / Pending', count: statusCounts.new, color: 'bg-zinc-400' },
                { label: 'Qualified', count: statusCounts.qualified, color: 'bg-emerald-500' },
                { label: 'Researched', count: statusCounts.researched, color: 'bg-sky-500' },
                { label: 'Ranked', count: statusCounts.ranked, color: 'bg-indigo-500' },
                { label: 'Drafted', count: statusCounts.drafted, color: 'bg-amber-500' },
                { label: 'Rejected', count: statusCounts.rejected, color: 'bg-rose-500' },
              ].filter(s => s.count > 0).map(s => (
                <div key={s.label} className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className={`h-2 w-2 rounded-full ${s.color}`} />
                    <span className="text-[11px] text-muted-foreground">{s.label}</span>
                  </div>
                  <span className="text-[11px] font-bold text-foreground">{s.count}</span>
                </div>
              ))}
            </Card>
          )}
        </div>
      </div>

      {/* Leads table */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-sm text-foreground uppercase tracking-wider">Prospects Database</h3>
          <div className="flex items-center gap-2">
            {pipelineActive && (
              <span className="text-[10px] font-bold text-violet-500 uppercase tracking-wider flex items-center gap-1">
                <Loader2 className="h-3 w-3 animate-spin" /> Pipeline running...
              </span>
            )}
            {leads.length > 0 && (
              <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider bg-muted/30 px-2.5 py-1 rounded-lg">
                {leads.length} leads
              </span>
            )}
          </div>
        </div>
        <DataTable
          columns={columns}
          data={leads}
          isLoading={isLoading}
          emptyStateText="No leads yet. Upload a CSV or use the Hugging Face sample data above."
        />
      </div>
    </div>
  );
}
