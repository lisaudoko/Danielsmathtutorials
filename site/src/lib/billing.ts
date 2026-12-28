import type { PlanId } from '../data/plans';
import { supabase } from './supabase';

// Payments. The service in supabase/functions/stripe talks to Stripe and writes
// the plan to the database. Nothing here decides what anyone has paid for.

export interface Billing {
  plan: PlanId;
  /** Paid through Stripe. False for Free, and for plans the owner gave by hand. */
  stripe: boolean;
  /** Paid until this date. */
  until: string | null;
  /** Ends on that date instead of renewing. */
  cancels: boolean;
  /** The last payment failed. */
  past_due: boolean;
}

export async function getBilling(): Promise<Billing> {
  const { data, error } = await supabase.rpc('my_billing');
  if (error) throw error;
  return data;
}

/** Asks the payment service. Throws an Error whose message is its code. */
export async function askStripe(action: 'checkout' | 'portal' | 'cancel' | 'refresh', details: Record<string, unknown> = {}) {
  const { data, error } = await supabase.functions.invoke('stripe', { body: { action, ...details } });
  if (!error) return data;
  const answer = await error.context?.json?.().catch(() => null);
  throw new Error(answer?.error ?? 'failed');
}

/** Opens Stripe's page for changing a plan or card, or cancelling. */
export async function openPortal(): Promise<void> {
  const { url } = await askStripe('portal');
  location.assign(url);
}
