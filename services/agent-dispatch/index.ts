export interface DispatchMessage {
  id: string;
  campaign_id: string;
  lead_id: string;
  sequence_step: number;
  channel: 'email' | 'linkedin' | 'whatsapp' | string;
  draft_content: string;
  approval_status: string;
}

export interface DispatchLead {
  id: string;
  name?: string;
  email?: string;
  phone?: string;
  linkedin_url?: string;
  company_name?: string;
  job_title?: string;
}

export interface DispatchResult {
  messageId: string;
  leadId: string;
  channel: string;
  status: 'sent' | 'bounced' | 'failed';
  sentAt: string;
  errorMessage?: string;
  deliveryDetails?: {
    provider: string;
    messageId?: string;
    recipientContact: string;
    rateLimitDelayMs?: number;
  };
}

export interface DispatchOptions {
  rateLimitDelayMs?: number;
  simulateBounceRate?: number; // float 0 to 1
  simulateFailureRate?: number; // float 0 to 1
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Mock SMTP Delivery Service
 */
async function sendSMTP(
  to: string,
  subject: string,
  body: string
): Promise<{ success: boolean; bounce: boolean; errorMessage?: string; providerMessageId?: string }> {
  console.log(`[SMTP Provider] Connecting to SMTP server...`);
  console.log(`[SMTP Provider] Sending email to <${to}> with subject: "${subject}"`);
  
  if (!to || !to.includes('@')) {
    return { success: false, bounce: false, errorMessage: 'Invalid recipient email address format' };
  }

  // Pre-configured bounce indicators
  if (to.toLowerCase().includes('bounce')) {
    return { success: false, bounce: true, errorMessage: 'SMTP 550: Recipient address rejected: User unknown or mailbox unavailable' };
  }

  if (to.toLowerCase().includes('fail')) {
    return { success: false, bounce: false, errorMessage: 'SMTP 554: Transaction failed: Connection refused by host' };
  }

  const mockMsgId = `smtp-${Math.random().toString(36).substr(2, 9)}@beacon-smtp.net`;
  return { success: true, bounce: false, providerMessageId: mockMsgId };
}

/**
 * Mock LinkedIn Messaging API Service
 */
async function sendLinkedIn(
  linkedinUrl: string,
  content: string
): Promise<{ success: boolean; bounce: boolean; errorMessage?: string; providerMessageId?: string }> {
  console.log(`[LinkedIn API Provider] Initializing API Session for profile: ${linkedinUrl}...`);
  
  if (!linkedinUrl || !linkedinUrl.startsWith('http')) {
    return { success: false, bounce: false, errorMessage: 'Invalid or missing LinkedIn URL' };
  }

  // Pre-configured failures
  if (linkedinUrl.toLowerCase().includes('bounce') || linkedinUrl.toLowerCase().includes('invalid')) {
    return { success: false, bounce: true, errorMessage: 'LinkedIn API: Profile is inactive or network connection is restricted' };
  }

  if (linkedinUrl.toLowerCase().includes('fail')) {
    return { success: false, bounce: false, errorMessage: 'LinkedIn API 403: Forbidden - Rate limit exceeded or API token invalid' };
  }

  const mockMsgId = `li-msg-${Math.random().toString(36).substr(2, 9)}`;
  return { success: true, bounce: false, providerMessageId: mockMsgId };
}

/**
 * Mock WhatsApp Cloud API Service
 */
async function sendWhatsApp(
  phone: string,
  content: string
): Promise<{ success: boolean; bounce: boolean; errorMessage?: string; providerMessageId?: string }> {
  console.log(`[WhatsApp API Provider] Sending template-free payload to phone: ${phone}...`);
  
  if (!phone) {
    return { success: false, bounce: false, errorMessage: 'Missing recipient phone number' };
  }

  // Pre-configured failures
  if (phone.includes('9999') || phone.toLowerCase().includes('bounce')) {
    return { success: false, bounce: true, errorMessage: 'WhatsApp API: Phone number not registered on WhatsApp network' };
  }

  if (phone.includes('0000') || phone.toLowerCase().includes('fail')) {
    return { success: false, bounce: false, errorMessage: 'WhatsApp API 400: Bad Request - Message format rejected by carrier' };
  }

  const mockMsgId = `wa-msg-${Math.random().toString(36).substr(2, 9)}`;
  return { success: true, bounce: false, providerMessageId: mockMsgId };
}

/**
 * Runs the Dispatch Agent to execute delivery for approved outreach messages.
 * 
 * @param messages List of approved messages to deliver.
 * @param leads List of leads context containing contact details.
 * @param options Rate-limiting and simulation settings.
 */
export async function runDispatchAgent(
  messages: DispatchMessage[],
  leads: DispatchLead[],
  options: DispatchOptions = {}
): Promise<DispatchResult[]> {
  const rateLimitDelayMs = options.rateLimitDelayMs ?? 150; // Default 150ms delay between sending to simulate rate limits
  const simulateBounceRate = options.simulateBounceRate ?? 0.02; // Default 2% random bounce rate
  const simulateFailureRate = options.simulateFailureRate ?? 0.01; // Default 1% random system failure rate

  console.log(`[INFO] Dispatch Agent: Initializing sending queue for ${messages.length} messages...`);
  console.log(`[INFO] Rate limit settings: Delaying ${rateLimitDelayMs}ms between deliveries.`);

  const results: DispatchResult[] = [];

  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i];
    
    // Strict approval enforcement
    if (msg.approval_status !== 'approved') {
      const errMsg = `Rejected: Message ${msg.id} cannot be dispatched because its status is '${msg.approval_status}'. Message must be in 'approved' status.`;
      console.error(`[ERROR] Dispatch: ${errMsg}`);
      throw new Error(errMsg);
    }

    const lead = leads.find((l) => l.id === msg.lead_id);
    
    // Throttle send rate to prevent spam/blocking
    if (i > 0 && rateLimitDelayMs > 0) {
      console.log(`[INFO] Dispatch Queue: Throttling for rate-limiting... [Waiting ${rateLimitDelayMs}ms]`);
      await sleep(rateLimitDelayMs);
    }

    const startSend = Date.now();
    console.log(`\n--- Dispatching Message ${i + 1}/${messages.length} (ID: ${msg.id}) ---`);
    console.log(`Channel: ${msg.channel.toUpperCase()} | Campaign ID: ${msg.campaign_id}`);
    
    if (!lead) {
      console.error(`[ERROR] Dispatch: Lead context not found for lead ID: ${msg.lead_id}`);
      results.push({
        messageId: msg.id,
        leadId: msg.lead_id,
        channel: msg.channel,
        status: 'failed',
        sentAt: new Date().toISOString(),
        errorMessage: 'Lead context not found in database',
      });
      continue;
    }

    console.log(`Recipient: ${lead.name || 'Unknown'} (${lead.company_name || 'No Company'})`);

    // Simulate system failure rate
    if (Math.random() < simulateFailureRate) {
      console.warn(`[WARNING] Dispatch System: Simulated transmission failure occurred.`);
      results.push({
        messageId: msg.id,
        leadId: msg.lead_id,
        channel: msg.channel,
        status: 'failed',
        sentAt: new Date().toISOString(),
        errorMessage: 'Connection timed out during dispatch payload transmission',
      });
      continue;
    }

    // Simulate random bounce rate
    if (Math.random() < simulateBounceRate) {
      console.warn(`[WARNING] Dispatch System: Simulated message bounce occurred.`);
      results.push({
        messageId: msg.id,
        leadId: msg.lead_id,
        channel: msg.channel,
        status: 'bounced',
        sentAt: new Date().toISOString(),
        errorMessage: 'Delivery failed: Remote host rejected the communication',
      });
      continue;
    }

    let success = false;
    let bounce = false;
    let errorMessage: string | undefined;
    let providerMessageId: string | undefined;
    let contactInfo = '';

    try {
      if (msg.channel === 'email') {
        contactInfo = lead.email || '';
        console.log(`[MOCK SENDER] would send "${msg.draft_content}" to ${contactInfo} via ${msg.channel}`);
        const subject = `Proposal for ${lead.company_name || 'your company'}`;
        const delivery = await sendSMTP(contactInfo, subject, msg.draft_content);
        success = delivery.success;
        bounce = delivery.bounce;
        errorMessage = delivery.errorMessage;
        providerMessageId = delivery.providerMessageId;
      } else if (msg.channel === 'linkedin') {
        contactInfo = lead.linkedin_url || '';
        console.log(`[MOCK SENDER] would send "${msg.draft_content}" to ${contactInfo} via ${msg.channel}`);
        const delivery = await sendLinkedIn(contactInfo, msg.draft_content);
        success = delivery.success;
        bounce = delivery.bounce;
        errorMessage = delivery.errorMessage;
        providerMessageId = delivery.providerMessageId;
      } else if (msg.channel === 'whatsapp') {
        contactInfo = lead.phone || '';
        console.log(`[MOCK SENDER] would send "${msg.draft_content}" to ${contactInfo} via ${msg.channel}`);
        const delivery = await sendWhatsApp(contactInfo, msg.draft_content);
        success = delivery.success;
        bounce = delivery.bounce;
        errorMessage = delivery.errorMessage;
        providerMessageId = delivery.providerMessageId;
      } else {
        throw new Error(`Unsupported outreach channel: ${msg.channel}`);
      }

      if (success) {
        console.log(`[SUCCESS] Message delivered successfully. Remote Ref: ${providerMessageId}`);
        results.push({
          messageId: msg.id,
          leadId: msg.lead_id,
          channel: msg.channel,
          status: 'sent',
          sentAt: new Date().toISOString(),
          deliveryDetails: {
            provider: msg.channel === 'email' ? 'SMTP' : msg.channel.toUpperCase(),
            messageId: providerMessageId,
            recipientContact: contactInfo,
            rateLimitDelayMs,
          },
        });
      } else if (bounce) {
        console.warn(`[BOUNCE] Message bounced during transmission. Reason: ${errorMessage}`);
        results.push({
          messageId: msg.id,
          leadId: msg.lead_id,
          channel: msg.channel,
          status: 'bounced',
          sentAt: new Date().toISOString(),
          errorMessage,
          deliveryDetails: {
            provider: msg.channel === 'email' ? 'SMTP' : msg.channel.toUpperCase(),
            recipientContact: contactInfo,
          },
        });
      } else {
        console.error(`[FAILURE] Message transmission failed. Error: ${errorMessage}`);
        results.push({
          messageId: msg.id,
          leadId: msg.lead_id,
          channel: msg.channel,
          status: 'failed',
          sentAt: new Date().toISOString(),
          errorMessage: errorMessage || 'Unknown delivery provider failure',
          deliveryDetails: {
            provider: msg.channel === 'email' ? 'SMTP' : msg.channel.toUpperCase(),
            recipientContact: contactInfo,
          },
        });
      }
    } catch (err: any) {
      console.error(`[FATAL] Error executing message delivery: ${err.message}`);
      results.push({
        messageId: msg.id,
        leadId: msg.lead_id,
        channel: msg.channel,
        status: 'failed',
        sentAt: new Date().toISOString(),
        errorMessage: err.message,
      });
    }
  }

  console.log(`\n[INFO] Dispatch Agent: Queue processing complete. Sent: ${results.filter(r => r.status === 'sent').length}, Bounced: ${results.filter(r => r.status === 'bounced').length}, Failed: ${results.filter(r => r.status === 'failed').length}`);
  return results;
}
