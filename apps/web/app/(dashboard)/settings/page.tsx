/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import * as React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { createBrowserClient } from '@/lib/supabase/client';
import { PageTopBar } from '@/components/shared/PageTopBar';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { createBusinessProfile, switchActiveBusinessProfile } from '@/lib/services/platform-service';
import { User, Building, ShieldAlert, BellRing, Sparkles } from 'lucide-react';

export default function SettingsPage() {
  const supabase = createBrowserClient();
  const queryClient = useQueryClient();

  const [newProfileName, setNewProfileName] = React.useState('');
  const [offerDesc, setOfferDesc] = React.useState('');
  const [tone, setTone] = React.useState('professional');

  // Fetch current user active session
  const { data: authUser } = useQuery({
    queryKey: ['authUser'],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      return user;
    }
  });

  // Fetch user profile details
  const { data: userProfile } = useQuery({
    queryKey: ['userProfile', authUser?.id],
    enabled: !!authUser?.id,
    queryFn: async () => {
      const { data } = await supabase.from('users').select('*').eq('id', authUser!.id).maybeSingle();
      return data;
    }
  });

  // Fetch profiles roster
  const { data: profiles = [] } = useQuery({
    queryKey: ['businessProfiles'],
    enabled: !!authUser?.id,
    queryFn: async () => {
      const { data } = await supabase.from('business_profiles').select('*');
      return data || [];
    }
  });

  // Switch Profile mutation
  const switchMutation = useMutation({
    mutationFn: async (id: string) => {
      return await switchActiveBusinessProfile(authUser!.id, id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['userProfile'] });
    }
  });

  // Create Profile mutation
  const createMutation = useMutation({
    mutationFn: async () => {
      if (!newProfileName.trim() || !offerDesc.trim()) return;
      const profile = await createBusinessProfile({
        name: newProfileName,
        offer_description: offerDesc,
        tone_of_voice: tone
      });
      await switchActiveBusinessProfile(authUser!.id, profile.id);
      return profile;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['businessProfiles'] });
      queryClient.invalidateQueries({ queryKey: ['userProfile'] });
      setNewProfileName('');
      setOfferDesc('');
      alert('Business Profile created and selected!');
    }
  });

  return (
    <div className="flex flex-col gap-6">
      <PageTopBar
        title="Settings"
        subtitle="Manage corporate profiles settings, credentials, and notification thresholds."
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        
        {/* Left/Middle Column: switch profile, credentials switcher */}
        <div className="lg:col-span-2 space-y-6">
          
          {/* Profile Switcher Card */}
          <Card className="p-6 border border-border bg-card rounded-xl shadow-xs space-y-5">
            <h3 className="font-bold text-sm text-foreground uppercase tracking-wider flex items-center gap-2">
              <Building className="h-4.5 w-4.5 text-primary" />
              <span>Workspace Management</span>
            </h3>

            <div className="space-y-4">
              <div className="space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Select Active Corporate Profile</span>
                <Select
                  value={userProfile?.active_business_profile_id || ''}
                  onValueChange={(val) => switchMutation.mutate(val)}
                >
                  <SelectTrigger className="h-10 bg-card text-sm">
                    <SelectValue placeholder="No profile selected" />
                  </SelectTrigger>
                  <SelectContent>
                    {profiles.map((p: any) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="h-[1px] bg-border/60" />

              {/* Create new Profile subform */}
              <div className="space-y-3">
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Create New Corporate Profile</span>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] text-muted-foreground uppercase font-semibold">Profile Name</label>
                    <Input
                      value={newProfileName}
                      onChange={(e) => setNewProfileName(e.target.value)}
                      placeholder="e.g. Acme SaaS Ltd"
                      className="h-10 bg-card text-sm"
                    />
                  </div>
                  
                  <div className="space-y-1">
                    <label className="text-[10px] text-muted-foreground uppercase font-semibold">Tone of Voice</label>
                    <Select value={tone} onValueChange={setTone}>
                      <SelectTrigger className="h-10 bg-card text-sm">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="professional">Professional</SelectItem>
                        <SelectItem value="casual">Casual</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] text-muted-foreground uppercase font-semibold">Offer description</label>
                  <Input
                    value={offerDesc}
                    onChange={(e) => setOfferDesc(e.target.value)}
                    placeholder="Describe your SaaS product solution and targets..."
                    className="h-10 bg-card text-sm"
                  />
                </div>

                <Button
                  onClick={() => createMutation.mutate()}
                  disabled={!newProfileName.trim() || !offerDesc.trim()}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold h-10 px-4 text-xs gap-1.5"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Create & Select Profile</span>
                </Button>
              </div>
            </div>
          </Card>

          {/* Integration Credentials Section */}
          <Card className="p-6 border border-border bg-card rounded-xl shadow-xs space-y-5">
            <h3 className="font-bold text-sm text-foreground uppercase tracking-wider flex items-center gap-2">
              <ShieldAlert className="h-4.5 w-4.5 text-primary" />
              <span>Outreach Integrations (API Keys)</span>
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Email SMTP Provider Token</label>
                <Input
                  type="password"
                  value="••••••••••••••••••••"
                  disabled
                  className="h-10 bg-muted/20 text-sm"
                />
                <span className="text-[10px] text-muted-foreground">Configured in app server environment configuration.</span>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">WhatsApp API Access Token</label>
                <Input
                  type="password"
                  value="••••••••••••••••••••"
                  disabled
                  className="h-10 bg-muted/20 text-sm"
                />
                <span className="text-[10px] text-muted-foreground">Configured in cloud dashboard parameters.</span>
              </div>
            </div>
          </Card>

        </div>

        {/* Right Column: Profile details & Preferences */}
        <div className="space-y-6">
          <Card className="p-5 border border-border bg-card rounded-xl shadow-xs space-y-4">
            <h4 className="font-bold text-xs uppercase text-muted-foreground tracking-wider flex items-center gap-1.5">
              <User className="h-4 w-4" />
              <span>Account Credentials</span>
            </h4>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between border-b border-border/40 pb-2">
                <span className="text-muted-foreground">User ID</span>
                <span className="font-mono font-semibold text-foreground truncate max-w-[120px]">{authUser?.id}</span>
              </div>
              <div className="flex justify-between border-b border-border/40 pb-2">
                <span className="text-muted-foreground">Role Scope</span>
                <span className="font-semibold text-foreground uppercase">{userProfile?.role || 'owner'}</span>
              </div>
              <div className="flex justify-between last:pb-0">
                <span className="text-muted-foreground">Registered Email</span>
                <span className="font-semibold text-foreground truncate max-w-[120px]">{authUser?.email}</span>
              </div>
            </div>
          </Card>

          <Card className="p-5 border border-border bg-card rounded-xl shadow-xs space-y-4">
            <h4 className="font-bold text-xs uppercase text-muted-foreground tracking-wider flex items-center gap-1.5">
              <BellRing className="h-4 w-4" />
              <span>Notifications Cadence</span>
            </h4>
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-foreground">Outreach Approval Alerts</span>
                <span className="text-[10px] text-emerald-600 font-bold uppercase">Enabled</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-semibold text-foreground">Weekly Funnel Reports</span>
                <span className="text-[10px] text-emerald-600 font-bold uppercase">Enabled</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-semibold text-foreground">Agents Execution Failures</span>
                <span className="text-[10px] text-emerald-600 font-bold uppercase">Enabled</span>
              </div>
            </div>
          </Card>
        </div>

      </div>
    </div>
  );
}
