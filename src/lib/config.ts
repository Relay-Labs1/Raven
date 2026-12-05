// Public, browser-safe settings, read from .env.local (dev) or your
// hosting provider's environment variables (production). See SETUP.md.
export const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? "";
export const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? "";
export const VAPID_PUBLIC_KEY = (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined) ?? "";

export const isConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
