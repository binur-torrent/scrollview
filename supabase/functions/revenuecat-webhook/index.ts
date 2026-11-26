import { createClient } from 'npm:@supabase/supabase-js@2';

function equal(a: string, b: string) {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}

Deno.serve(async request => {
  const secret = Deno.env.get('REVENUECAT_WEBHOOK_SECRET');
  if (!secret || !equal(request.headers.get('authorization') || '', `Bearer ${secret}`)) return new Response('Unauthorized', { status:401 });
  if (request.method !== 'POST') return new Response('Method not allowed', { status:405 });
  let event;
  try { event = (await request.json()).event; } catch { return new Response('Invalid JSON', { status:400 }); }
  const userId = event?.app_user_id;
  if (!/^[0-9a-f-]{36}$/i.test(userId || '')) return new Response('Invalid user', { status:400 });
  if (!event.entitlement_ids?.includes('premium')) return new Response('OK');
  if (!['INITIAL_PURCHASE','RENEWAL','PRODUCT_CHANGE','UNCANCELLATION','EXPIRATION','BILLING_ISSUE','CANCELLATION','NON_RENEWING_PURCHASE','REFUND'].includes(event.type)) return new Response('OK');
  const expiresAt = event.expiration_at_ms ? new Date(event.expiration_at_ms).toISOString() : null;
  const active = !['EXPIRATION','REFUND'].includes(event.type) && (!expiresAt || Date.parse(expiresAt) > Date.now());
  const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { error } = await client.rpc('apply_entitlement_event', { p_user_id:userId, p_active:active, p_product_id:event.product_id || null, p_expires_at:expiresAt, p_event_at_ms:event.event_timestamp_ms || Date.now() });
  return new Response(error ? error.message : 'OK', { status:error ? 502 : 200 });
});
