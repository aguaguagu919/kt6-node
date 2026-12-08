const assert = require('node:assert/strict');
const base = process.env.BASE_URL || 'http://localhost:3000';
const email = 'check-' + Date.now() + '@example.com';
const password = require('node:crypto').randomBytes(24).toString('hex');
let token;
async function call(method, path, body, status) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const response = await fetch(base + path, { method, headers, body: body && JSON.stringify(body) });
  assert.equal(response.status, status, path + ': ' + response.status);
  if (status !== 204) return response.json();
}
async function run() {
  await call('POST', '/auth/register', { name: 'CI', email, password }, 201);
  token = (await call('POST', '/auth/login', { email, password }, 200)).accessToken;
  const post = await call('POST', '/api/posts', { title: 'CI', tags: ['checks'] }, 201);
  await call('PATCH', '/api/posts/' + post.id, { published: true }, 200);
  const list = await call('GET', '/api/posts?search=CI&published=true', null, 200);
  assert.ok(list.data.some(row => row.id === post.id));
  await call('DELETE', '/api/posts/' + post.id, null, 204);
}
run().catch(err => { console.error(err); process.exitCode = 1; });
