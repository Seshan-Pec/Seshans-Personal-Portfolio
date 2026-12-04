// Supabase Configuration for your GitHub Pages Portfolio + Admin CMS
// 1. Create a free project at https://supabase.com
// 2. Run supabase_setup.sql in the Supabase SQL Editor
// 3. Replace the three values below with your project's URL, anon key, and your admin email.
//    Leave them empty ('') to run in Local Preview Mode (stored in your browser).

export const SUPABASE_CONFIG = {
  url: 'https://sqnkbljpbnknbkbwkwnk.supabase.co/rest/v1/',       // e.g. 'https://abcdefghijklmno.supabase.co'
  anonKey: 'sb_publishable_q2phopyBPLfKG_qPSoT-rQ_5yLleq5w',   // e.g. 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...'
  adminEmail: 'seshanper07@gmail.com', // e.g. 'you@example.com' (must match the email in supabase_setup.sql)
  storageBucket: 'portfolio-media',
};

export function isSupabaseConfigured() {
  return Boolean(
    SUPABASE_CONFIG.url &&
    SUPABASE_CONFIG.anonKey &&
    SUPABASE_CONFIG.url.startsWith('https://')
  );
}
