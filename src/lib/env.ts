/**
 * Build-time configuration from .env (see .env.example).
 * Expo inlines EXPO_PUBLIC_* variables when the app is bundled, so they must
 * be read with these exact `process.env.NAME` expressions.
 */
export const env = {
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  supabaseKey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
  /** True when talking to `npm run local`; enables developer tools such as fast-forward. */
  localBackend: process.env.EXPO_PUBLIC_LOCAL_BACKEND === 'true',
};

export const isConfigured = env.supabaseUrl.startsWith('http') && env.supabaseKey.length > 0;
