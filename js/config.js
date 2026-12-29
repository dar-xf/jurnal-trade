// Konfigurasi publik Supabase (AMAN di frontend selama RLS aktif).
// JANGAN pernah menaruh service_role / secret key di file ini.
export const SUPABASE_URL = 'https://kdflykhpcozngisvdxmv.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_zThUHdeQzYqOAkJXfdToag_5sebrvux';
export const SCREENSHOT_BUCKET = 'trade-screenshots';
export const SUPABASE_CDN_URLS = [
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/+esm',
  'https://esm.sh/@supabase/supabase-js@2.121.0'
];
