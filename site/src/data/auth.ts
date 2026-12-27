// Switches for the login and sign-up pages.
// Set `ready` to true only once Supabase is connected and tested. Until then the
// email and password fields stay disabled, so nobody can type a password into
// something that does nothing.
export const auth = {
  ready: false,
  // Below this age a parent or guardian must create the account. 13 is the US
  // rule (COPPA). Confirm it for the owner's country before launch.
  minimumAge: 13,
  // Other ways to sign in. Each one must also be switched on in Supabase, with
  // its logo added to ProviderButtons.astro.
  providers: [{ id: 'google', name: 'Google' }],
};
