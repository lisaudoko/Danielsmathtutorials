// Switches for the login and sign-up pages.
export const auth = {
  // On in the local preview, off on the built website. Change this to true only
  // when accounts are ready for real families: see "Accounts and progress" in
  // docs/features.md for what must happen first.
  ready: import.meta.env.DEV,
  // Below this age a parent or guardian must create the account. 13 is the US
  // rule (COPPA). The database checks it too, in supabase/schema.sql.
  minimumAge: 13,
  // Other ways to sign in, such as { id: 'google', name: 'Google' }. Add one only
  // after it is switched on in Supabase and its button works.
  providers: [] as { id: string; name: string }[],
};
