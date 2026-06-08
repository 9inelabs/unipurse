import { useState, useEffect, useCallback } from 'react';
import { supabase } from './supabase';

/**
 * Fetches the currently signed-in user's profile from Supabase.
 * Returns { profile, isLoading, error, refresh } so screens can:
 *   - display the data
 *   - show a loading state
 *   - show errors
 *   - manually refresh after updates (call refresh())
 *
 * Usage:
 *   const { profile, isLoading } = useProfile();
 *   if (isLoading || !profile) return <Loading />;
 *   return <Text>{profile.first_name}</Text>;
 */
export function useProfile() {
  const [profile, setProfile] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchProfile = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    // Get the current authenticated user
    const { data: { user }, error: userError } = await supabase.auth.getUser();

    if (userError || !user) {
      setIsLoading(false);
      setError('Not signed in');
      return;
    }

    // Pull the safe fields from `profiles` and the owner-only sensitive fields
    // from `profiles_private` (both keyed on the user's id), then merge them
    // into the single profile object the rest of the app already expects.
    // profiles_private is owner-only, so this only ever returns the current
    // user's row. We never select pin_hash.
    const [
      { data: safeData, error: profileError },
      { data: privateData, error: privateError },
    ] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', user.id).single(),
      supabase
        .from('profiles_private')
        .select(
          'phone, phone_number, date_of_birth, gender, bvn, nin, bank_name, bank_code, bank_account_number, bank_account_name, home_address, state, address_proof_url, selfie_url'
        )
        .eq('id', user.id)
        .maybeSingle(),
    ]);

    setIsLoading(false);

    if (profileError) {
      setError(profileError.message);
      return;
    }
    // A missing profiles_private row (brand-new user) is not fatal — just merge
    // whatever safe fields we have. Only surface a hard read error.
    if (privateError) {
      setError(privateError.message);
      return;
    }

    setProfile({ ...(safeData || {}), ...(privateData || {}) });
  }, []);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  return { profile, isLoading, error, refresh: fetchProfile };
}