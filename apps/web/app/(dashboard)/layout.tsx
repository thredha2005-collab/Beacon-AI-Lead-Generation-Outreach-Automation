/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import * as React from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { createBrowserClient } from '@/lib/supabase/client';
import { NavItem } from '@/components/shared/NavItem';
import { Button } from '@/components/ui/button';
import {
  LayoutDashboard,
  Users,
  Mail,
  Sliders,
  BarChart3,
  Settings,
  Search,
  SearchCode,
  Flame,
  Plus,
  ChevronsUpDown,
  Sparkles,
  LogOut,
  Building,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const supabase = createBrowserClient();

  // 1. Fetch current authenticated user
  const { data: authUser, isLoading: isAuthLoading } = useQuery({
    queryKey: ['authUser'],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      return user;
    }
  });

  // 2. Fetch public user profile role and active profile id
  const { data: userProfile, isLoading: isProfileLoading } = useQuery({
    queryKey: ['userProfile', authUser?.id],
    enabled: !!authUser?.id,
    queryFn: async () => {
      const { data } = await supabase
        .from('users')
        .select('*, active_business_profile_id')
        .eq('id', authUser!.id)
        .maybeSingle();
      return data;
    }
  });

  // 3. Fetch all business profiles the user has access to
  const { data: profiles } = useQuery({
    queryKey: ['businessProfiles'],
    enabled: !!authUser?.id,
    queryFn: async () => {
      const { data } = await supabase.from('business_profiles').select('*');
      return data || [];
    }
  });

  // 4. Switch active profile mutation
  const switchProfileMutation = useMutation({
    mutationFn: async (profileId: string) => {
      const { data, error } = await supabase
        .from('users')
        .update({ active_business_profile_id: profileId })
        .eq('id', authUser!.id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['userProfile'] });
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      queryClient.invalidateQueries({ queryKey: ['campaigns'] });
      queryClient.invalidateQueries({ queryKey: ['messages'] });
      router.refresh();
    }
  });

  // 5. Check redirect to onboarding
  React.useEffect(() => {
    if (!isAuthLoading && !isProfileLoading && authUser) {
      if (!userProfile?.active_business_profile_id && pathname !== '/onboarding') {
        router.push('/onboarding');
      }
    }
  }, [authUser, userProfile, isAuthLoading, isProfileLoading, pathname, router]);

  const activeProfile = React.useMemo(() => {
    return profiles?.find((p: any) => p.id === userProfile?.active_business_profile_id);
  }, [profiles, userProfile]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  };

  const userInitials = authUser?.email
    ? authUser.email.slice(0, 2).toUpperCase()
    : 'US';

  const userDisplayName = authUser?.email?.split('@')[0] || 'User';

  if (isAuthLoading || isProfileLoading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-background gap-3">
        <Sparkles className="h-6 w-6 text-emerald-500 animate-spin" />
        <span className="text-sm font-semibold text-muted-foreground">Loading Platform...</span>
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-zinc-50 dark:bg-zinc-950">
      {/* 240px Sidebar */}
      <aside className="w-[240px] border-r border-border/80 bg-card flex flex-col flex-shrink-0">
        
        {/* Workspace/Switcher Header */}
        <div className="p-4 border-b border-border/60">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="w-full flex items-center justify-between gap-2 px-3 py-2 border border-border/60 hover:bg-muted/30 rounded-xl transition-all">
                <div className="flex items-center gap-2 overflow-hidden text-left">
                  <Building className="h-4 w-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                  <span className="font-bold text-xs text-foreground truncate uppercase tracking-wider">
                    {activeProfile?.name || 'No Profile'}
                  </span>
                </div>
                <ChevronsUpDown className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-[200px] p-1">
              {profiles?.map((p: any) => (
                <DropdownMenuItem
                  key={p.id}
                  onClick={() => switchProfileMutation.mutate(p.id)}
                  className={`text-xs font-semibold tracking-wide uppercase ${
                    p.id === activeProfile?.id ? 'text-emerald-500 font-bold' : ''
                  }`}
                >
                  {p.name}
                </DropdownMenuItem>
              ))}
              <div className="h-[1px] bg-border/60 my-1" />
              <DropdownMenuItem onClick={() => router.push('/onboarding')} className="text-xs font-semibold text-indigo-500">
                <Plus className="h-3.5 w-3.5 mr-1" />
                Create Profile
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Navigation Area */}
        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
          
          {/* WORKSPACE group */}
          <div className="space-y-1.5">
            <p className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground/60 px-3.5">
              Workspace
            </p>
            <div className="space-y-1">
              <NavItem href="/dashboard" icon={LayoutDashboard} label="Dashboard" />
              <NavItem href="/reports" icon={BarChart3} label="Reports" />
              <NavItem href="/settings" icon={Settings} label="Settings" />
            </div>
          </div>

          {/* PIPELINE group */}
          <div className="space-y-1.5">
            <p className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground/60 px-3.5">
              Pipeline
            </p>
            <div className="space-y-1">
              <NavItem href="/leads" icon={Search} label="Lead Scouting" />
              <NavItem href="/research" icon={SearchCode} label="Research & Curation" />
              <NavItem href="/crm" icon={Users} label="CRM & Follow-up" />
            </div>
          </div>

          {/* CAMPAIGNS group */}
          <div className="space-y-1.5">
            <p className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground/60 px-3.5">
              Campaigns
            </p>
            <div className="space-y-1">
              <NavItem href="/campaigns" icon={Mail} label="Campaign Studio" />
              <NavItem href="/approval" icon={Sliders} label="Dispatch & Approval" />
              <NavItem href="/optimization" icon={Flame} label="Optimization" />
            </div>
          </div>

          {/* AGENTS group */}
          <div className="space-y-1.5">
            <p className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground/60 px-3.5">
              Agents
            </p>
            <div className="space-y-1">
              <NavItem href="/agents" icon={Sparkles} label="Control Room" />
            </div>
          </div>

        </div>

        {/* User Card Pinned Bottom */}
        <div className="p-4 border-t border-border/60 bg-muted/5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 overflow-hidden">
            {/* Round Initials Avatar */}
            <div className="h-9 w-9 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-extrabold text-xs flex items-center justify-center flex-shrink-0">
              {userInitials}
            </div>
            
            <div className="overflow-hidden text-left">
              <h5 className="font-bold text-xs text-foreground truncate capitalize">{userDisplayName}</h5>
              <p className="text-[9px] uppercase font-bold tracking-wider text-muted-foreground truncate">
                {userProfile?.role || 'Owner'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => router.push('/settings')}
              className="h-8 w-8 text-muted-foreground hover:text-foreground"
            >
              <Settings className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={handleLogout}
              className="h-8 w-8 text-rose-500 hover:text-rose-600 hover:bg-rose-500/5"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>

      </aside>

      {/* Main Content Pane */}
      <main className="flex-1 flex flex-col overflow-hidden bg-zinc-50 dark:bg-zinc-950 p-6 md:p-8 overflow-y-auto">
        {children}
      </main>
    </div>
  );
}
