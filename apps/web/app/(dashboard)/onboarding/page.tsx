'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createBrowserClient } from '@/lib/supabase/client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { 
  createBusinessProfile, 
  switchActiveBusinessProfile 
} from '@/lib/services/platform-service';
import { Building2, SlidersHorizontal, Sparkles, MessageCircle } from 'lucide-react';

export default function OnboardingWizardPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const supabase = createBrowserClient();

  const [step, setStep] = React.useState(1);
  const [formData, setFormData] = React.useState({
    name: '',
    website: '',
    offer_description: '',
    tone_of_voice: 'professional',
    roles: [] as string[],
    industries: [] as string[]
  });

  const availableRoles = ['CEO', 'CTO', 'VP of Sales', 'Director of Product', 'Founder', 'Engineering Manager'];
  const availableIndustries = ['SaaS', 'Finance', 'Biotech', 'Logistics', 'Developer Tools', 'Marketing'];

  const createProfileMutation = useMutation({
    mutationFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('User session not found');

      // 1. Create Profile
      const profile = await createBusinessProfile({
        name: formData.name,
        website: formData.website || undefined,
        offer_description: formData.offer_description,
        tone_of_voice: formData.tone_of_voice,
        audience_filter: {
          roles: formData.roles,
          industries: formData.industries
        }
      });

      // 2. Set as active profile for this user
      await switchActiveBusinessProfile(user.id, profile.id);
      return profile;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['userProfile'] });
      queryClient.invalidateQueries({ queryKey: ['businessProfiles'] });
      router.push('/dashboard');
    }
  });

  const toggleRole = (role: string) => {
    setFormData((prev) => ({
      ...prev,
      roles: prev.roles.includes(role)
        ? prev.roles.filter((r) => r !== role)
        : [...prev.roles, role]
    }));
  };

  const toggleIndustry = (industry: string) => {
    setFormData((prev) => ({
      ...prev,
      industries: prev.industries.includes(industry)
        ? prev.industries.filter((i) => i !== industry)
        : [...prev.industries, industry]
    }));
  };

  const nextStep = () => {
    if (step === 1 && !formData.name.trim()) return;
    if (step === 2 && !formData.offer_description.trim()) return;
    if (step < 3) {
      setStep((prev) => prev + 1);
    } else {
      createProfileMutation.mutate();
    }
  };

  const prevStep = () => {
    if (step > 1) {
      setStep((prev) => prev - 1);
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center py-10 px-4">
      <Card className="w-full max-w-lg p-8 border border-border bg-card rounded-2xl shadow-sm flex flex-col gap-6">
        
        {/* Step Indicator Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-emerald-500 animate-pulse" />
            <span className="font-extrabold text-sm text-foreground uppercase tracking-widest">Setup Workspace</span>
          </div>
          <span className="text-xs font-bold text-muted-foreground font-mono">STEP {step} OF 3</span>
        </div>

        {/* Horizontal Progress Bar */}
        <div className="h-1.5 w-full bg-muted/65 rounded-full overflow-hidden">
          <div
            className="h-full bg-emerald-500 rounded-full transition-all duration-300"
            style={{ width: `${(step / 3) * 100}%` }}
          />
        </div>

        {/* Wizard Forms */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="space-y-1">
              <h2 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
                <Building2 className="h-5 w-5 text-primary" />
                <span>Company Details</span>
              </h2>
              <p className="text-xs text-muted-foreground font-medium">Let&apos;s register your corporate profile.</p>
            </div>
            
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Company Name <span className="text-rose-500">*</span>
                </label>
                <Input
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. Acme Corporation"
                  className="h-10 bg-card text-sm"
                />
              </div>
              
              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Website (Optional)</label>
                <Input
                  value={formData.website}
                  onChange={(e) => setFormData({ ...formData, website: e.target.value })}
                  placeholder="e.g. acme.com"
                  className="h-10 bg-card text-sm"
                />
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div className="space-y-1">
              <h2 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
                <SlidersHorizontal className="h-5 w-5 text-primary" />
                <span>Value Offer & Tone</span>
              </h2>
              <p className="text-xs text-muted-foreground font-medium">Define what you are offering to prospects.</p>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Offer Description <span className="text-rose-500">*</span>
                </label>
                <Textarea
                  value={formData.offer_description}
                  onChange={(e) => setFormData({ ...formData, offer_description: e.target.value })}
                  placeholder="Describe your SaaS product value proposition, solutions, and deal sizes..."
                  className="min-h-[100px] bg-card text-sm resize-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Tone of Voice</label>
                <div className="grid grid-cols-2 gap-3">
                  {['professional', 'casual'].map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setFormData({ ...formData, tone_of_voice: t })}
                      className={`h-10 px-4 rounded-xl border text-xs font-bold uppercase tracking-wider transition-all ${
                        formData.tone_of_voice === t
                          ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                          : 'border-border bg-card text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="space-y-1">
              <h2 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
                <MessageCircle className="h-5 w-5 text-primary" />
                <span>Target Audience (ICP)</span>
              </h2>
              <p className="text-xs text-muted-foreground font-medium">Select roles and industries of target buyers.</p>
            </div>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Job Titles</label>
                <div className="flex flex-wrap gap-2">
                  {availableRoles.map((role) => {
                    const isSel = formData.roles.includes(role);
                    return (
                      <button
                        key={role}
                        type="button"
                        onClick={() => toggleRole(role)}
                        className={`px-3 py-1 rounded-full text-xs border font-medium transition-all ${
                          isSel
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 font-semibold'
                            : 'bg-card text-muted-foreground border-border hover:text-foreground'
                        }`}
                      >
                        {role}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Industries</label>
                <div className="flex flex-wrap gap-2">
                  {availableIndustries.map((ind) => {
                    const isSel = formData.industries.includes(ind);
                    return (
                      <button
                        key={ind}
                        type="button"
                        onClick={() => toggleIndustry(ind)}
                        className={`px-3 py-1 rounded-full text-xs border font-medium transition-all ${
                          isSel
                            ? 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20 font-semibold'
                            : 'bg-card text-muted-foreground border-border hover:text-foreground'
                        }`}
                      >
                        {ind}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="h-[1px] bg-border/60" />

        {/* Stepper actions */}
        <div className="flex items-center justify-between gap-4">
          <Button variant="outline" onClick={prevStep} disabled={step === 1} className="h-10 px-4 text-xs font-semibold bg-card">
            Back
          </Button>

          <Button
            onClick={nextStep}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold h-10 px-5 text-xs"
            disabled={createProfileMutation.isPending}
          >
            {createProfileMutation.isPending 
              ? 'Creating...' 
              : step === 3 
              ? 'Finish & Launch' 
              : 'Continue'}
          </Button>
        </div>

      </Card>
    </div>
  );
}
