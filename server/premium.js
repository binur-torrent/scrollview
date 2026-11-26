const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;

async function supabaseRequest(path, token) {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return null;
  const response = await fetch(`${SUPABASE_URL.replace(/\/$/, '')}${path}`, {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` }
  });
  if (!response.ok) return null;
  return response.json();
}

async function premiumUser(token) {
  if (typeof token !== 'string' || !token) return null;
  const user = await supabaseRequest('/auth/v1/user', token);
  if (!user?.id) return null;
  const rows = await supabaseRequest(`/rest/v1/entitlements?user_id=eq.${encodeURIComponent(user.id)}&select=active,expires_at&limit=1`, token);
  const entitlement = rows?.[0];
  if (!entitlement?.active) return null;
  if (entitlement.expires_at && Date.parse(entitlement.expires_at) <= Date.now()) return null;
  return user.id;
}

module.exports = { premiumUser };
