const assert = require('node:assert/strict');
process.env.SUPABASE_URL = 'https://example.supabase.co';
process.env.SUPABASE_ANON_KEY = 'public-test-key';
const { premiumUser } = require('../server/premium');

async function test() {
  let calls = [];
  global.fetch = async (url, options) => {
    calls.push({ url, options });
    return { ok:true, json:async () => url.endsWith('/auth/v1/user') ? { id:'user-1' } : [{ active:true, expires_at:new Date(Date.now()+60000).toISOString() }] };
  };
  assert.equal(await premiumUser('valid-token'), 'user-1');
  assert.equal(calls.length, 2);
  assert.equal(calls[0].options.headers.Authorization, 'Bearer valid-token');
  global.fetch = async url => ({ ok:true, json:async () => url.endsWith('/auth/v1/user') ? { id:'user-1' } : [{ active:true, expires_at:new Date(Date.now()-60000).toISOString() }] });
  assert.equal(await premiumUser('expired-token'), null);
  assert.equal(await premiumUser(''), null);
  console.log('PASS: premium access requires a live Supabase entitlement');
}
test().catch(error => { console.error(error); process.exitCode = 1; });
