-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. BUSINESS PROFILES
CREATE TABLE public.business_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  website TEXT,
  offer_description TEXT NOT NULL,
  tone_of_voice TEXT NOT NULL,
  audience_filter JSONB DEFAULT '{}'::jsonb NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- 2. USER ROLES & CUSTOM USERS TABLE
CREATE TYPE public.user_role AS ENUM ('owner', 'manager', 'sdr', 'viewer');

CREATE TABLE public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.user_role DEFAULT 'viewer'::public.user_role NOT NULL,
  active_business_profile_id UUID REFERENCES public.business_profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- RLS Helper function to safely fetch the active profile ID bypassing recursion
CREATE OR REPLACE FUNCTION public.get_active_profile_id()
RETURNS UUID SECURITY DEFINER AS $$
BEGIN
  RETURN (SELECT active_business_profile_id FROM public.users WHERE id = auth.uid());
END;
$$ LANGUAGE plpgsql;

-- Trigger to automatically create a public.users row on auth.users signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER SECURITY DEFINER AS $$
BEGIN
  INSERT INTO public.users (id, role)
  VALUES (new.id, 'owner');
  RETURN new;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 3. LEADS
CREATE TYPE public.lead_status AS ENUM ('new', 'qualified', 'rejected', 'researched', 'ranked', 'drafted', 'approved', 'sent', 'error');

CREATE TABLE public.leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_profile_id UUID REFERENCES public.business_profiles(id) ON DELETE CASCADE NOT NULL,
  name TEXT,
  job_title TEXT,
  company_name TEXT,
  industry TEXT,
  location TEXT,
  company_size TEXT,
  description TEXT,
  email TEXT,
  phone TEXT,
  linkedin_url TEXT,
  funding_stage TEXT,
  raw_extra JSONB DEFAULT '{}'::jsonb NOT NULL,
  scout_score INTEGER,
  lead_score INTEGER,
  fit_narrative TEXT,
  priority_tier TEXT,
  status public.lead_status DEFAULT 'new'::public.lead_status NOT NULL,
  data_origin TEXT NOT NULL,
  model_fallback_used BOOLEAN DEFAULT false NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  UNIQUE(business_profile_id, email)
);

-- 4. LEAD RESEARCH
CREATE TABLE public.lead_research (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID REFERENCES public.leads(id) ON DELETE CASCADE UNIQUE NOT NULL,
  industry_classification TEXT NOT NULL,
  company_info JSONB DEFAULT '{}'::jsonb NOT NULL,
  tech_stack JSONB DEFAULT '[]'::jsonb NOT NULL,
  funding_info JSONB DEFAULT '{}'::jsonb NOT NULL,
  hiring_activity JSONB DEFAULT '{}'::jsonb NOT NULL,
  public_signals JSONB DEFAULT '{}'::jsonb NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- 5. CAMPAIGNS
CREATE TABLE public.campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_profile_id UUID REFERENCES public.business_profiles(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  sequence_steps JSONB DEFAULT '[]'::jsonb NOT NULL,
  is_active BOOLEAN DEFAULT false NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- 6. MESSAGES
CREATE TABLE public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID REFERENCES public.campaigns(id) ON DELETE CASCADE NOT NULL,
  lead_id UUID REFERENCES public.leads(id) ON DELETE CASCADE NOT NULL,
  sequence_step INTEGER NOT NULL,
  channel TEXT NOT NULL,
  draft_content TEXT NOT NULL,
  approval_status TEXT DEFAULT 'pending'::text NOT NULL,
  generation_mode TEXT NOT NULL,
  sent_at TIMESTAMPTZ,
  conversation_thread JSONB DEFAULT '[]'::jsonb NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- 7. CRM RECORDS
CREATE TABLE public.crm_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID REFERENCES public.leads(id) ON DELETE CASCADE UNIQUE NOT NULL,
  crm_stage TEXT DEFAULT 'lead'::text NOT NULL,
  notes TEXT,
  synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- 8. AGENT LOGS
CREATE TABLE public.agent_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_profile_id UUID REFERENCES public.business_profiles(id) ON DELETE CASCADE NOT NULL,
  agent_type TEXT NOT NULL,
  status TEXT NOT NULL,
  input_payload JSONB DEFAULT '{}'::jsonb NOT NULL,
  output_payload JSONB DEFAULT '{}'::jsonb NOT NULL,
  duration_ms INTEGER NOT NULL,
  error_message TEXT,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- 9. OPTIMIZATION REPORTS
CREATE TABLE public.optimization_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_profile_id UUID REFERENCES public.business_profiles(id) ON DELETE CASCADE NOT NULL,
  report_data JSONB DEFAULT '{}'::jsonb NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- 10. ROW-LEVEL SECURITY ENFORCEMENT
ALTER TABLE public.business_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_research ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.optimization_reports ENABLE ROW LEVEL SECURITY;

-- POLICIES
-- Business Profiles
CREATE POLICY "Users can access their active business profile" 
  ON public.business_profiles FOR ALL TO authenticated 
  USING (id = public.get_active_profile_id());

CREATE POLICY "Users can insert business profiles" 
  ON public.business_profiles FOR INSERT TO authenticated 
  WITH CHECK (true);

-- Users
CREATE POLICY "Users can view their own profile" 
  ON public.users FOR SELECT TO authenticated 
  USING (id = auth.uid());

CREATE POLICY "Users can update their own profile" 
  ON public.users FOR UPDATE TO authenticated 
  USING (id = auth.uid());

-- Leads
CREATE POLICY "Users can access leads of active profile" 
  ON public.leads FOR ALL TO authenticated 
  USING (business_profile_id = public.get_active_profile_id());

-- Lead Research
CREATE POLICY "Users can access lead_research of active profile" 
  ON public.lead_research FOR ALL TO authenticated 
  USING (lead_id IN (SELECT id FROM public.leads WHERE business_profile_id = public.get_active_profile_id()));

-- Campaigns
CREATE POLICY "Users can access campaigns of active profile" 
  ON public.campaigns FOR ALL TO authenticated 
  USING (business_profile_id = public.get_active_profile_id());

-- Messages
CREATE POLICY "Users can access messages of active profile" 
  ON public.messages FOR ALL TO authenticated 
  USING (lead_id IN (SELECT id FROM public.leads WHERE business_profile_id = public.get_active_profile_id()));

-- CRM Records
CREATE POLICY "Users can access crm_records of active profile" 
  ON public.crm_records FOR ALL TO authenticated 
  USING (lead_id IN (SELECT id FROM public.leads WHERE business_profile_id = public.get_active_profile_id()));

-- Agent Logs
CREATE POLICY "Users can access agent_logs of active profile" 
  ON public.agent_logs FOR ALL TO authenticated 
  USING (business_profile_id = public.get_active_profile_id());

-- Optimization Reports
CREATE POLICY "Users can access optimization_reports of active profile" 
  ON public.optimization_reports FOR ALL TO authenticated 
  USING (business_profile_id = public.get_active_profile_id());

-- 11. GIN INDEXES
CREATE INDEX idx_lead_research_company_info ON public.lead_research USING gin (company_info);
CREATE INDEX idx_lead_research_funding_info ON public.lead_research USING gin (funding_info);
CREATE INDEX idx_lead_research_hiring_activity ON public.lead_research USING gin (hiring_activity);
CREATE INDEX idx_lead_research_public_signals ON public.lead_research USING gin (public_signals);
CREATE INDEX idx_messages_conversation_thread ON public.messages USING gin (conversation_thread);
CREATE INDEX idx_business_profiles_audience_filter ON public.business_profiles USING gin (audience_filter);
CREATE INDEX idx_campaigns_sequence_steps ON public.campaigns USING gin (sequence_steps);

-- 12. REALTIME PUBLICATION
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.leads;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.agent_logs;
  END IF;
END $$;

