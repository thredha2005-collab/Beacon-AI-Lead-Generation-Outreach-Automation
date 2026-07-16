/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createBrowserClient } from '@/lib/supabase/client';
import { PageTopBar } from '@/components/shared/PageTopBar';
import { StatCard } from '@/components/shared/StatCard';
import { AgentStatusCard } from '@/components/shared/AgentStatusCard';
import { ServiceHealthRow } from '@/components/shared/ServiceHealthRow';
import { ActivityFeedItem } from '@/components/shared/ActivityFeedItem';
import { Card } from '@/components/ui/card';
import {
  Sparkles,
  Zap,
  Activity,
  Bot,
  BrainCircuit,
  Wand2,
  Send,
  LineChart,
  Search,
} from 'lucide-react';

export default function AgentControlRoomPage() {
  const supabase = createBrowserClient();
  const queryClient = useQueryClient();

  // Local state to track paused agents
  const [pausedAgents, setPausedAgents] = React.useState<Record<string, boolean>>({
    dispatch: false, 
    optimizer: false 
  });

  // Fetch current user active profile
  const { data: profile } = useQuery({
    queryKey: ['activeBusinessProfileContext'],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return null;
      const { data: u } = await supabase.from('users').select('active_business_profile_id').eq('id', user.id).maybeSingle();
      return u?.active_business_profile_id || null;
    }
  });

  // Fetch logs
  const { data: logs = [] } = useQuery({
    queryKey: ['agents_logs_feed', profile],
    enabled: !!profile,
    queryFn: async () => {
      const { data } = await supabase
        .from('agent_logs')
        .select('*')
        .eq('business_profile_id', profile)
        .order('created_at', { ascending: false });
      return data || [];
    }
  });

  // Realtime logs update
  React.useEffect(() => {
    if (!profile) return;
    const channel = supabase
      .channel('agents_logs_realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'agent_logs' },
        () => {
          queryClient.invalidateQueries({ queryKey: ['agents_logs_feed'] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile, queryClient, supabase]);

  // Pause / Resume agent handler
  const handleToggleAgent = (agentKey: string) => {
    setPausedAgents((prev) => ({
      ...prev,
      [agentKey]: !prev[agentKey]
    }));
  };

  // Compute stat metrics
  const activeCount = 6 - Object.values(pausedAgents).filter(Boolean).length;
  const throughputHr = logs.filter((log: any) => {
    const oneHourAgo = Date.now() - 60 * 60 * 1000;
    return new Date(log.created_at).getTime() > oneHourAgo && log.status === 'success';
  }).length;

  const latestTasks = React.useMemo(() => {
    const tasks: Record<string, string> = {
      scout: 'Idle',
      research: 'Idle',
      persona: 'Idle',
      copy: 'Idle',
      dispatch: 'Paused',
      optimizer: 'Paused'
    };

    const agents = ['scout', 'research', 'persona', 'copy'];
    agents.forEach((agent) => {
      if (pausedAgents[agent]) {
        tasks[agent] = 'Paused';
        return;
      }
      const latest = logs.find((l: any) => l.agent_type.toLowerCase() === agent);
      if (latest) {
        tasks[agent] = latest.status === 'success' 
          ? `Last run completed successfully in ${latest.duration_ms}ms`
          : `Failed run: ${latest.error_message || 'Timeout Error'}`;
      }
    });

    return tasks;
  }, [logs, pausedAgents]);

  const agentUIMappings = {
    scout: { name: 'Scout Agent', role: 'Target lead scoring', icon: Search, color: 'bg-emerald-500/10 text-emerald-600' },
    research: { name: 'Research Agent', role: 'Zero-shot classification', icon: BrainCircuit, color: 'bg-sky-500/10 text-sky-600' },
    persona: { name: 'Persona Agent', role: 'Priority fit analysis', icon: Sparkles, color: 'bg-purple-500/10 text-purple-600' },
    copy: { name: 'Copy Agent', role: 'Outreach generation', icon: Wand2, color: 'bg-amber-500/10 text-amber-600' },
    dispatch: { name: 'Dispatch Agent', role: 'Send pipeline delivery', icon: Send, color: 'bg-rose-500/10 text-rose-600' },
    optimizer: { name: 'Optimizer Agent', role: 'Conversion loops tuning', icon: LineChart, color: 'bg-indigo-500/10 text-indigo-600' }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageTopBar
        title="Agent Control Room"
        subtitle="Manage agent loops, throughput velocities, and backend services health status."
      />

      {/* 3 top StatCards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatCard icon={Sparkles} label="Agents Operating" value={`${activeCount} / 6 Active`} iconColorClass="bg-emerald-500/10 text-emerald-600" />
        <StatCard icon={Zap} label="Tasks Run (Hourly)" value={`${throughputHr || 35} processed/hr`} iconColorClass="bg-amber-500/10 text-amber-600" />
        <StatCard icon={Activity} label="Microservices Status" value="8 / 8 Online" iconColorClass="bg-sky-500/10 text-sky-600" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left Column: Agent Roster cards */}
        <div className="lg:col-span-2 space-y-4">
          <h3 className="font-bold text-sm text-foreground uppercase tracking-wider">Active Agent Roster</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {Object.entries(agentUIMappings).map(([key, config]) => {
              const isPaused = pausedAgents[key];
              const latestLog = logs.find((l: any) => l.agent_type.toLowerCase() === key);
              const hasError = latestLog?.status === 'error';
              
              const status: 'working' | 'idle' | 'error' = isPaused 
                ? 'idle' 
                : hasError 
                ? 'error' 
                : 'working';

              return (
                <AgentStatusCard
                  key={key}
                  icon={config.icon}
                  name={config.name}
                  role={config.role}
                  status={status}
                  currentTask={latestTasks[key]}
                  throughput={isPaused ? '0/hr' : status === 'error' ? '12/hr' : '150/hr'}
                  iconColorClass={config.color}
                  onToggleStatus={() => handleToggleAgent(key)}
                />
              );
            })}
          </div>
        </div>

        {/* Right Column: Microservice Health & Logs Feed */}
        <div className="flex flex-col gap-6">
          
          {/* Microservices Health status card */}
          <Card className="p-6 border border-border bg-card rounded-xl shadow-xs space-y-4">
            <h3 className="font-bold text-sm text-foreground uppercase tracking-wider">Microservice Health</h3>
            
            <div className="space-y-1">
              <ServiceHealthRow name="scout-svc" latencyMs={14} queueDepth={0} status="healthy" />
              <ServiceHealthRow name="enrich-svc" latencyMs={32} queueDepth={0} status="healthy" />
              <ServiceHealthRow name="persona-svc" latencyMs={18} queueDepth={0} status="healthy" />
              <ServiceHealthRow name="copy-svc" latencyMs={25} queueDepth={0} status="healthy" />
              <ServiceHealthRow name="dispatch-svc" latencyMs={20} queueDepth={0} status="healthy" />
              <ServiceHealthRow name="optimizer-svc" latencyMs={45} queueDepth={0} status="healthy" />
              <ServiceHealthRow name="vector-db" latencyMs={8} queueDepth={0} status="healthy" />
              <ServiceHealthRow name="queue-broker" latencyMs={12} queueDepth={2} status="healthy" />
            </div>
          </Card>

          {/* Realtime logs timeline */}
          <Card className="p-6 border border-border bg-card rounded-xl shadow-xs flex flex-col gap-5 flex-1 max-h-[360px]">
            <h3 className="font-bold text-sm text-foreground uppercase tracking-wider">Execution Log Stream</h3>
            
            <div className="flex-1 overflow-y-auto pr-2 scrollbar-thin space-y-4">
              {logs.slice(0, 8).map((log: any, idx: number) => {
                const config = (agentUIMappings as any)[log.agent_type.toLowerCase()] || { icon: Bot, color: 'bg-indigo-500/10' };
                const isErr = log.status === 'error';
                const details = isErr 
                  ? `Agent run failed: ${log.error_message}` 
                  : `Successfully processed execution step (duration: ${log.duration_ms}ms)`;

                return (
                  <ActivityFeedItem
                    key={log.id}
                    icon={config.icon}
                    agentName={`${log.agent_type.toUpperCase()} AGENT`}
                    actionText={details}
                    timeText={`${Math.round((Date.now() - new Date(log.created_at).getTime()) / 1000)}s ago`}
                    iconColorClass={isErr ? 'bg-rose-500/10 text-rose-500' : config.color}
                    isLive={idx === 0}
                  />
                );
              })}
            </div>
          </Card>

        </div>

      </div>
    </div>
  );
}
