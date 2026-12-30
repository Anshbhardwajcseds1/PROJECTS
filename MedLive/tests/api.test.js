const test = require('node:test');
const assert = require('node:assert');

const base = process.env.TEST_URL;
const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;

const call = async (path, method = 'GET', body, headers = {}) => {
  const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body && JSON.stringify(body) });
  return { status: res.status, data: await res.json(), cookie: res.headers.get('set-cookie') };
};

test('owner, search, closure and admin flow', { skip: !(base && ADMIN_EMAIL && ADMIN_PASSWORD) }, async () => {
  const id = Date.now();
  const user = { name: 'Test', email: `t${id}@example.com`, password: 'Password123' };
  assert.equal((await call('/api/auth/register', 'POST', user)).status, 201);
  assert.equal((await call('/api/auth/login', 'POST', { ...user, password: 'wrong-password' })).status, 401);
  const owner = { Authorization: `Bearer ${(await call('/api/auth/login', 'POST', user)).data.token}` };
  assert.equal((await call('/api/owner/pharmacy')).status, 401);

  const shop = { name: `Test ${id}`, address: 'Test Road', phone: '9999999999', licenseNumber: `T-${id}`, lat: 10, lng: 10, is24x7: true };
  const created = await call('/api/owner/pharmacy', 'POST', shop, owner);
  assert.equal(created.status, 201);
  const search = async () => (await call(`/api/pharmacies?lat=10&lng=10&radius=1&q=${id}`)).data;
  assert.equal((await search())[0].status, 'OPEN');

  await call('/api/owner/closure', 'PUT', { reopenAt: new Date(Date.now() + 3000), reason: 'Wedding' }, owner);
  assert.equal((await search())[0].status, 'TEMPORARILY_CLOSED');
  await new Promise((done) => setTimeout(done, 3500));
  assert.equal((await search())[0].status, 'OPEN');

  assert.equal((await call('/api/admin/stats')).status, 401);
  assert.equal((await call('/api/admin/stats', 'GET', undefined, owner)).status, 401);
  const login = await call('/api/admin/login', 'POST', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  assert.match(login.cookie, /HttpOnly/i);
  const admin = { Cookie: login.cookie.split(';')[0] };
  const url = `/api/admin/pharmacies/${created.data.id}`;

  assert.equal((await call(`${url}/verify`, 'PATCH', { isVerified: true }, admin)).status, 200);
  assert.equal((await search())[0].isVerified, true);
  await call('/api/owner/pharmacy', 'PUT', { address: 'New Road' }, owner);
  assert.equal((await search())[0].isVerified, false);
  await call(`${url}/verify`, 'PATCH', { isVerified: true }, admin);
  await call(`${url}/verify`, 'PATCH', { isVerified: false }, admin);
  assert.equal((await search())[0].isVerified, false);
  await call(`${url}/reject`, 'PATCH', { reason: 'Invalid license' }, admin);
  assert.equal((await search()).length, 0);
  await call('/api/owner/pharmacy', 'PUT', { address: 'Another Road' }, owner);
  assert.equal((await search()).length, 0);
  assert.equal((await call('/api/owner/pharmacy', 'GET', undefined, owner)).data.rejectionReason, 'Invalid license');
});
