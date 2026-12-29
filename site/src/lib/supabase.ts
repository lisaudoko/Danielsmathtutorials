import { createClient } from '@supabase/supabase-js';

// The publishable key is meant to be public. The database rules in
// supabase/schema.sql are what protect people's data. Never put a secret or
// service_role key in this project.
export const supabase = createClient(
  'https://ilyflfplqonsiifcreph.supabase.co',
  'sb_publishable_z075iOGuJtG2fffP_pP5MA_l2ykWM2P',
  // Header.astro looks for this name to decide which links to show.
  { auth: { storageKey: 'dmt-auth' } },
);

/** Where to go after login. Only accepts addresses on this website. */
export function nextPage(): string {
  const next = new URLSearchParams(location.search).get('next');
  if (!next) return '/learn/';
  const url = new URL(next, location.origin);
  return url.origin === location.origin ? url.pathname + url.search : '/learn/';
}

/** Turns Supabase's error into something a visitor can act on. */
export function explain(error: { code?: string; message: string }): string {
  switch (error.code) {
    case 'invalid_credentials': return 'That email and password do not match. Please try again.';
    case 'email_not_confirmed': return 'Please confirm your email first. Look for our message in your inbox or spam folder.';
    case 'weak_password': return 'Please choose a stronger password.';
    case 'same_password': return 'Please choose a password you have not used here before.';
    case 'email_address_invalid':
    case 'email_address_not_authorized': return 'We cannot send email to that address. Please check it.';
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit': return 'Too many tries. Please wait a while, then try again.';
    default: return 'Something went wrong and nothing was saved. Please try again.';
  }
}
