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

    // Pull the matching profile row
    const { data, error: profileError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single();

    setIsLoading(false);

    if (profileError) {
      setError(profileError.message);
      return;
    }

    setProfile(data);
  }, []);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  return { profile, isLoading, error, refresh: fetchProfile };
}