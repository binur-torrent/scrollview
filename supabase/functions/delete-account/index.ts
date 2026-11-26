import { createClient } from 'npm:@supabase/supabase-js@2';

Deno.serve(async request => {
  if (request.method !== 'POST') return new Response('Method not allowed', { status:405 });
  const token = request.headers.get('authorization')?.replace(/^Bearer /, '');
  if (!token) return new Response('Unauthorized', { status:401 });
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return new Response('Unauthorized', { status:401 });
  const deleted = await admin.auth.admin.deleteUser(data.user.id);
  return new Response(deleted.error ? deleted.error.message : 'OK', { status:deleted.error ? 500 : 200 });
});
