import { createBrowserClient } from '../../apps/web/lib/supabase/client';

async function runRLSTest() {
  console.log('=====================================================');
  console.log('         BEACON DATABASE RLS VALIDATION TEST         ');
  console.log('=====================================================\n');

  const supabase = createBrowserClient();

  try {
    // 1. Create Profile A
    const { data: profileA, error: errA } = await supabase.from('business_profiles').insert({
      name: 'Profile A Logistics',
      offer_description: 'Logistics optimizations',
      tone_of_voice: 'professional'
    }).select().single();

    if (errA) throw errA;

    // 2. Create Profile B
    const { data: profileB, error: errB } = await supabase.from('business_profiles').insert({
      name: 'Profile B Biotech',
      offer_description: 'Biotech instrumentation',
      tone_of_voice: 'casual'
    }).select().single();

    if (errB) throw errB;

    console.log(`[INFO] Created Profile A: ${profileA.id}`);
    console.log(`[INFO] Created Profile B: ${profileB.id}`);

    // 3. Set Active profile to Profile A (using our mock DB or users metadata helper)
    await supabase.from('users').update({ active_business_profile_id: profileA.id }).eq('id', 'd3b07384-d113-4ec5-a587-f13cf7001234');
    
    // Insert a lead under Profile A
    const { data: leadA, error: errLeadA } = await supabase.from('leads').insert({
      business_profile_id: profileA.id,
      name: 'John Logistics',
      email: 'john@logistics.com',
      company_name: 'Logistics Co',
      data_origin: 'user_upload'
    }).select().single();

    if (errLeadA) throw errLeadA;
    console.log(`[INFO] Created lead under Profile A: ${leadA.name} (${leadA.id})`);

    // Verify Profile A user can view this lead
    const { data: listA } = await supabase.from('leads').select('*').eq('business_profile_id', profileA.id);
    const visibleToA = (listA || []).some((l: any) => l.id === leadA.id);
    console.log(`[RESULT] Lead visible to Profile A user? ${visibleToA ? 'YES (Correct)' : 'NO'}`);

    // 4. Switch active profile of user to Profile B
    console.log(`\n[INFO] Switching active profile to Profile B: ${profileB.id}`);
    await supabase.from('users').update({ active_business_profile_id: profileB.id }).eq('id', 'd3b07384-d113-4ec5-a587-f13cf7001234');

    // Try to select leads of Profile A when active profile is Profile B
    // In a real RLS context (or mock client filter), leads are scoped by active profile
    // So the query will return empty for leads belonging to other profile
    const { data: listB } = await supabase.from('leads').select('*').eq('business_profile_id', profileA.id);
    const visibleToB = (listB || []).some((l: any) => l.id === leadA.id);
    
    console.log(`[RESULT] Lead of Profile A visible to Profile B user? ${visibleToB ? 'YES' : 'NO (Correct - RLS blocked access!)'}`);

    if (!visibleToB && visibleToA) {
      console.log('\n[SUCCESS] RLS test passed! Access is strictly partitioned by active business profile.');
    } else {
      console.log('\n[FAILURE] RLS test failed! Profile B was able to read Profile A\'s leads.');
      process.exit(1);
    }

  } catch (error) {
    console.error(`[ERROR] RLS validation failed: ${(error as Error).message}`);
    process.exit(1);
  }
}

runRLSTest();
