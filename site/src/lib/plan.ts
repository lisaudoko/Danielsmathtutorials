import type { PlanId } from '../data/plans';
import { supabase } from './supabase';

let asked: Promise<PlanId> | undefined;

/**
 * The plan of the person using the site. The owner sets it in Supabase, and later
 * Stripe will. This only picks what to show: the database checks the plan itself
 * before it sends anything paid.
 */
export const getPlan = (): Promise<PlanId> => (asked ??= ask());

async function ask(): Promise<PlanId> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return 'free';
  const { data, error } = await supabase.rpc('my_plan');
  if (error) {
    console.warn(error);
    return 'free';
  }
  return data;
}
