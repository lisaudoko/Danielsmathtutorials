import { auth } from './auth';

// Stripe's publishable key, which starts with pk_. It is meant to be public. The
// secret key (sk_) belongs in Supabase and must never be in this project.
// While this is empty, nobody can buy a plan and the buttons stay hidden.
export const publishableKey: string = 'pk_test_51UrOIQLN7Q7G3SAvgl7hr4u9dkRXkpixJN3WF42phi1nc8KF0EcAYWooditAkktYGfJcM9Sxq7hXRW835bRCFfQH00zdY0Fz2w';

// Payments also stay off on the built website for as long as accounts are.
export const paymentsReady = auth.ready && publishableKey !== '';
