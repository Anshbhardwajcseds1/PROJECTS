const test = require('node:test');
const assert = require('node:assert');
const { toView } = require('../utils/status');

const hour = 3600000;
const at = (h) => new Date(Date.now() + h * hour);
const view = (extra) => toView({ toObject: () => ({ is24x7: true, openTime: '00:00', closeTime: '00:00', location: { coordinates: [79, 29] }, statusUpdatedAt: at(-48), ...extra }) });

test('24/7 shop with active closure is temporarily closed', () =>
  assert.equal(view({ closure: { from: at(-1), reopenAt: at(1), reason: 'Wedding' } }).status, 'TEMPORARILY_CLOSED'));
test('non 24/7 shop outside hours is closed', () => assert.equal(view({ is24x7: false }).status, 'CLOSED'));
test('expired closure reopens and updates the timestamp', () => {
  const reopenAt = at(-1);
  const result = view({ closure: { from: at(-3), reopenAt, reason: 'Festival' } });
  assert.equal(result.status, 'OPEN');
  assert.equal(result.lastUpdated.getTime(), reopenAt.getTime());
});
test('extended closure stays closed with the new date', () => {
  const reopenAt = at(72);
  assert.equal(view({ closure: { from: at(-3), reopenAt, reason: 'Wedding' } }).reopenAt, reopenAt);
});
test('future closure is only upcoming', () => {
  const result = view({ closure: { from: at(1), reopenAt: at(2), reason: 'Other' } });
  assert.equal(result.status, 'OPEN');
  assert.ok(result.upcomingClosure);
});
test('open-ended closure stays closed', () => assert.equal(view({ closure: { from: at(-100) } }).status, 'TEMPORARILY_CLOSED'));
test('admin fields are not public', () => {
  const result = view({ adminNote: 'x', history: [], rejection: {}, licenseNumber: 'L' });
  for (const key of ['adminNote', 'history', 'rejection', 'licenseNumber']) assert.ok(!(key in result));
});
