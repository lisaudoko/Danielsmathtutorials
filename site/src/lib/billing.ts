import { publishableKey } from '../data/billing';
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
export async function askStripe(action: 'checkout' | 'portal' | 'cancel' | 'refresh' | 'tutoring_start' | 'tutoring_pay' | 'tutoring_done', details: Record<string, unknown> = {}) {
  const { data, error } = await supabase.functions.invoke('stripe', { body: { action, ...details } });
  if (!error) return data;
  const answer = await error.context?.json?.().catch(() => null);
  throw new Error(answer?.error ?? 'failed');
}

/** Loads Stripe's payment form, which it requires to come from its own address. */
export function loadStripe(): Promise<any> {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://js.stripe.com/endive/stripe.js';
    script.onload = () => resolve((window as any).Stripe(publishableKey));
    script.onerror = () => reject(new Error('Stripe.js did not load'));
    document.head.append(script);
  });
}

/** Opens Stripe's page for changing a plan or card, or cancelling. */
export async function openPortal(): Promise<void> {
  const { url } = await askStripe('portal');
  location.assign(url);
}
