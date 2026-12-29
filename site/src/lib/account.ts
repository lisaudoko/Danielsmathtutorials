import { paymentsReady } from '../data/billing';
import { askStripe } from './billing';
import { supabase } from './supabase';

// Closing an account locks it at once and deletes it for good after 14 days.
// The database does all of this: see "Closing an account" in supabase/schema.sql.

export const inWords = (date: Date) => date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

/** When this closed account will be deleted, null if it is open, or undefined if that is unknown. */
export async function closedUntil(): Promise<Date | null | undefined> {
  const { data, error } = await supabase.from('account_deletions').select('delete_after').maybeSingle();
  if (error) return undefined;
  return data ? new Date(data.delete_after) : null;
}

/** Sends someone whose account is closed to the page where they can reopen it. */
export async function leaveIfClosed(): Promise<void> {
  if (!(await closedUntil())) return;
  location.replace('/restore/');
  await new Promise(() => {}); // Nothing else should run while the page changes.
}

/** Closes the account, logs out every device, and returns the deletion date. */
export async function closeAccount(): Promise<Date> {
  // First stop any plan from renewing. If that fails, the account stays open.
  if (paymentsReady) await askStripe('cancel');
  const { data, error } = await supabase.rpc('close_account');
  if (error) throw error;
  const { error: problem } = await supabase.auth.signOut({ scope: 'global' });
  if (problem) await supabase.auth.signOut({ scope: 'local' });
  return new Date(data);
}
