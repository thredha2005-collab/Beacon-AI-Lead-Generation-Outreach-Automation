/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import * as React from 'react';
import { useTheme } from 'next-themes';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sun, Moon, Bell, Search, Circle } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { createBrowserClient } from '@/lib/supabase/client';

interface PageTopBarProps {
  title: string;
  subtitle: string;
}

export function PageTopBar({ title, subtitle }: PageTopBarProps) {
  const { theme, setTheme } = useTheme();
  const supabase = createBrowserClient();

  // Fetch active logs to compute active agents (unique agents in last 5 minutes)
  const { data: logs } = useQuery({
    queryKey: ['agent_logs_active_count'],
    queryFn: async () => {
      const { data } = await supabase
        .from('agent_logs')
        .select('agent_type, created_at')
        .order('created_at', { ascending: false });
      return data || [];
    },
    refetchInterval: 5000 // Refresh active count every 5s
  });

  const activeAgentsCount = React.useMemo(() => {
    if (!logs) return 0;
    const fiveMinutesAgo = Date.now() - 5 * 60 * 1000;
    const activeSet = new Set(
      logs
        .filter((log: any) => new Date(log.created_at).getTime() > fiveMinutesAgo)
        .map((log: any) => log.agent_type)
    );
    // If no recent logs, default to 1 active agent for demo simulation
    return activeSet.size > 0 ? activeSet.size : 1;
  }, [logs]);

  return (
    <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-border mb-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">{title}</h1>
        <p className="text-sm text-muted-foreground mt-0.5">{subtitle}</p>
      </div>

      <div className="flex items-center flex-wrap gap-3">
        {/* Search Input */}
        <div className="relative w-full max-w-[240px]">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Search leads, campaigns..."
            className="pl-9 pr-12 h-9 w-full bg-card"
          />
          <kbd className="absolute right-2 top-2 h-5 select-none items-center gap-1 rounded border bg-muted px-1.5 font-mono text-[10px] font-medium text-muted-foreground opacity-100 flex">
            <span className="text-xs">⌘</span>K
          </kbd>
        </div>

        {/* Live Agent Status Pill */}
        <div className="flex items-center gap-1.5 px-3 h-9 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-xs font-semibold">
          <Circle className="h-2 w-2 fill-current animate-pulse text-emerald-500" />
          <span>{activeAgentsCount} Agents Active</span>
        </div>

        {/* Notification Bell */}
        <Button variant="outline" size="icon" className="relative h-9 w-9 bg-card">
          <Bell className="h-4.5 w-4.5 text-muted-foreground" />
          <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-coral-accent bg-rose-500" />
        </Button>

        {/* Theme Toggle */}
        <Button
          variant="outline"
          size="icon"
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          className="h-9 w-9 bg-card"
        >
          <Sun className="h-4.5 w-4.5 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
          <Moon className="absolute h-4.5 w-4.5 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
        </Button>
      </div>
    </header>
  );
}
