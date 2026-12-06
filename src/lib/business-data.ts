import type { SupabaseClient } from '@supabase/supabase-js';
import type { BusinessProfileRow, Database } from './priorities/database.types.ts';

export type BusinessPlan = { summary: string; goals: string[] };
/** onboardedAt is '' until the owner saves or postpones the onboarding chat. */
export type BusinessProfile = { name: string; ownerName: string; industry: string; stage: string; onboardedAt: string; plan: BusinessPlan | null };

export const profileFromRow = (row: BusinessProfileRow): BusinessProfile => ({
  name: row.name, ownerName: row.owner_name, industry: row.industry, stage: row.stage, onboardedAt: row.onboarded_at || '',
  plan: row.plan_summary || row.plan_goals.length ? { summary: row.plan_summary, goals: row.plan_goals } : null,
});
export const profileToRow = (userId: string, profile: BusinessProfile) => ({
  user_id: userId, name: profile.name.trim(), owner_name: profile.ownerName.trim(), industry: profile.industry.trim(), stage: profile.stage.trim(),
  plan_summary: profile.plan?.summary.trim() ?? '', plan_goals: profile.plan?.goals.map(g => g.trim()).filter(Boolean).slice(0, 6) ?? [],
  onboarded_at: profile.onboardedAt || null, updated_at: new Date().toISOString(),
});
/** The table comes from the business_profiles migration; projects that haven't applied it yet must not lock owners out. */
export const missingSchema = (error: unknown) => ['PGRST205', '42P01'].includes((error as { code?: string })?.code || '');

export function createBusinessService(client: SupabaseClient<Database>, userId: string) {
  async function assertAccount() {
    const { data, error } = await client.auth.getUser();
    if (error) throw error;
    if (data.user?.id !== userId) throw new Error('Your account changed. Reopen this screen before saving.');
  }
  return {
    async load(): Promise<BusinessProfile | null> {
      const { data, error } = await client.from('business_profiles').select('*').eq('user_id', userId).maybeSingle();
      if (error) throw error;
      return data ? profileFromRow(data) : null;
    },
    async save(profile: BusinessProfile): Promise<BusinessProfile> {
      await assertAccount();
      const { data, error } = await client.from('business_profiles').upsert(profileToRow(userId, profile)).select('*').single();
      if (error) throw error;
      return profileFromRow(data);
    },
  };
}
