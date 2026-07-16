export interface UserProfile {
  id: string;
  email: string;
  fullName?: string;
  createdAt: string;
}

export interface Lead {
  id: string;
  companyName: string;
  website: string;
  contactName: string;
  contactEmail: string;
  status: 'scouted' | 'researching' | 'researched' | 'copy_generated' | 'dispatched' | 'responded';
  createdAt: string;
}

export interface AgentConfig {
  id: string;
  agentType: 'scout' | 'research' | 'persona' | 'copy' | 'dispatch' | 'optimizer';
  settings: Record<string, any>;
  isActive: boolean;
}
