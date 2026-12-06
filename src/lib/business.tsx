import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './auth';
import { requireSupabase } from './supabase';
import { accountDataError } from './account-data';
import { BusinessProfile, createBusinessService, missingSchema } from './business-data';

type BusinessState = {
  business: BusinessProfile | null;
  loading: boolean;
  /** True when the account should go through onboarding before using the app. */
  needsOnboarding: boolean;
  /** The business_profiles migration hasn't been applied to this Supabase project. */
  schemaMissing: boolean;
  error: string;
  save: (profile: BusinessProfile) => Promise<void>;
  reload: () => Promise<void>;
};
const signedOut: BusinessState = { business: null, loading: false, needsOnboarding: false, schemaMissing: false, error: '',
  save: () => Promise.reject(new Error('Sign in to save your business.')), reload: async () => {} };
const Context = createContext<BusinessState>(signedOut);

function AccountBusiness({ userId, children }: { userId: string; children: React.ReactNode }) {
  const service = useMemo(() => createBusinessService(requireSupabase(), userId), [userId]);
  const [business, setBusiness] = useState<BusinessProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [schemaMissing, setSchemaMissing] = useState(false);
  const [error, setError] = useState('');
  const reload = useCallback(async () => {
    try { setBusiness(await service.load()); setSchemaMissing(false); setError(''); }
    catch (e) { if (missingSchema(e)) setSchemaMissing(true); else setError(accountDataError(e)); }
    finally { setLoading(false); }
  }, [service]);
  useEffect(() => { void reload(); }, [reload]);
  const save = useCallback(async (profile: BusinessProfile) => {
    try { setBusiness(await service.save(profile)); setError(''); }
    catch (e) {
      throw new Error(missingSchema(e) ? 'Your Supabase project is missing the business_profiles table. Run supabase/migrations/202611300001_business_profiles.sql in the SQL Editor, then try again.' : accountDataError(e));
    }
  }, [service]);
  // A load error (e.g. offline) should never trap an existing owner in onboarding.
  const needsOnboarding = !loading && !schemaMissing && !error && !business?.onboardedAt;
  return <Context.Provider value={{ business, loading, needsOnboarding, schemaMissing, error, save, reload }}>{children}</Context.Provider>;
}

export function BusinessProvider({ children }: { children: React.ReactNode }) {
  const { session } = useAuth();
  return session ? <AccountBusiness key={session.user.id} userId={session.user.id}>{children}</AccountBusiness> : <>{children}</>;
}
export const useBusiness = () => useContext(Context);
