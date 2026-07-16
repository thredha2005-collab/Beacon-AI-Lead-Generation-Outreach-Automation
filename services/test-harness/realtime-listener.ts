import { createBrowserClient } from '../../apps/web/lib/supabase/client';

console.log('=====================================================');
console.log('      BEACON REALTIME LISTENER CLI HARNESS           ');
console.log('=====================================================\n');

const supabase = createBrowserClient();

// Subscribe to leads table events
supabase
  .channel('realtime:leads')
  .on(
    'postgres_changes',
    { event: '*', schema: 'public', table: 'leads' },
    (payload: any) => {
      console.log(`[REALTIME EVENT: leads] eventType=${payload.eventType}`);
      if (payload.new) {
        console.log(`  - Lead ID  : ${payload.new.id}`);
        console.log(`  - Name     : ${payload.new.name || 'N/A'}`);
        console.log(`  - Company  : ${payload.new.company_name || 'N/A'}`);
        console.log(`  - Status   : ${payload.new.status}`);
        console.log(`  - Score    : Scout: ${payload.new.scout_score || '-'} | Lead: ${payload.new.lead_score || '-'}`);
      }
      console.log('----------------------------------------------------');
    }
  )
  .subscribe();

// Subscribe to messages table events
supabase
  .channel('realtime:messages')
  .on(
    'postgres_changes',
    { event: '*', schema: 'public', table: 'messages' },
    (payload: any) => {
      console.log(`[REALTIME EVENT: messages] eventType=${payload.eventType}`);
      if (payload.new) {
        console.log(`  - Message ID : ${payload.new.id}`);
        console.log(`  - Lead ID    : ${payload.new.lead_id}`);
        console.log(`  - Step/Chan  : Step ${payload.new.sequence_step} (${payload.new.channel})`);
        console.log(`  - Status     : ${payload.new.approval_status}`);
        console.log(`  - Gen Mode   : ${payload.new.generation_mode}`);
      }
      console.log('----------------------------------------------------');
    }
  )
  .subscribe();

// Subscribe to agent_logs table events
supabase
  .channel('realtime:agent_logs')
  .on(
    'postgres_changes',
    { event: '*', schema: 'public', table: 'agent_logs' },
    (payload: any) => {
      console.log(`[REALTIME EVENT: agent_logs] eventType=${payload.eventType}`);
      if (payload.new) {
        console.log(`  - Agent Type : ${payload.new.agent_type.toUpperCase()}`);
        console.log(`  - Status     : ${payload.new.status}`);
        console.log(`  - Duration   : ${payload.new.duration_ms} ms`);
        if (payload.new.error_message) {
          console.log(`  - Error      : ${payload.new.error_message}`);
        }
      }
      console.log('----------------------------------------------------');
    }
  )
  .subscribe();

console.log('[INFO] Listening for realtime updates... Press Ctrl+C to stop.\n');

// Keep process alive
setInterval(() => {}, 1000);
