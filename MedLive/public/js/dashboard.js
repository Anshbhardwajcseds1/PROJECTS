let shop = null;

const formatDate = (value) =>
  new Date(value).toLocaleString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

const localInput = (date) => new Date(date - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

const line = (text, className = '') => Object.assign(document.createElement('p'), { textContent: text, className });

const render = () => {
  const user = session.user;
  $('owner').textContent = `Signed in as ${user.name} (${user.email})`;
  $('title').textContent = shop ? shop.name : 'Add your pharmacy';
  document.querySelectorAll('[data-shop]').forEach((section) => { section.hidden = !shop; });
  $('editTitle').textContent = shop ? 'Edit pharmacy details' : 'Pharmacy details';
  $('saveBtn').textContent = shop ? 'Save changes' : 'Register pharmacy';
  if (!shop) return $('info').replaceChildren(line('Fill in the details below to appear on the public site.'));

  const open = shop.status === 'OPEN';
  const label = open ? 'OPEN' : shop.status === 'CLOSED' ? 'CLOSED (outside business hours)' : 'TEMPORARILY CLOSED';
  $('info').classList.toggle('closed', !open);
  const next = shop.upcomingClosure;
  $('info').replaceChildren(...[
    line(shop.verificationStatus === 'rejected' ? 'Hidden from public search' : `Customers see: ${label}`, 'status'),
    shop.status === 'TEMPORARILY_CLOSED' && line(`Reason: ${shop.reason}${shop.reopenAt ? `. Reopens on ${formatDate(shop.reopenAt)}` : ''}`),
    next && line(`Scheduled: ${next.reason}, ${formatDate(next.from)} to ${formatDate(next.reopenAt)}`),
    line(shop.address),
    line(`Phone: ${shop.phone}`),
    shop.verificationStatus === 'rejected'
      ? line(`Verification rejected: ${shop.rejectionReason}. Your shop stays hidden until an admin approves it. Correct your details below for review.`, 'error')
      : line(`Verification: ${shop.isVerified ? 'Approved ✓' : 'Pending admin approval'}`),
    line(`24/7: ${shop.is24x7 ? 'Yes' : `No, ${shop.openTime} to ${shop.closeTime}`}`),
    shop.statusNote && line(`Note: ${shop.statusNote}`),
    line(`Last updated: ${formatDate(shop.lastUpdated)}`, 'muted')
  ].filter(Boolean));
  $('openBtn').classList.toggle('active', shop.status !== 'TEMPORARILY_CLOSED');
  $('closeBtn').classList.toggle('active', shop.status === 'TEMPORARILY_CLOSED');
};

const fillForms = () => {
  const form = $('editForm');
  ['name', 'address', 'phone', 'licenseNumber', 'lat', 'lng', 'openTime', 'closeTime'].forEach((key) => {
    form.elements[key].value = shop[key] ?? '';
  });
  form.elements.is24x7.checked = shop.is24x7;
  $('closeForm').elements.note.value = shop.statusNote;
};

const refresh = async () => {
  try {
    shop = await api('/api/owner/pharmacy');
  } catch (error) {
    if (error.status !== 404) throw error;
    shop = null;
  }
  render();
};

const update = async (url, method, body, message) => {
  await api(url, method, body);
  await refresh();
  toast(message);
};

$('openBtn').addEventListener('click', async () => {
  if (shop.upcomingClosure && !confirm('This also cancels your scheduled closure. Continue?')) return;
  $('openBtn').disabled = true;
  try {
    $('closeForm').hidden = true;
    await update('/api/owner/status', 'PATCH', { status: 'OPEN', note: '' }, 'Status set to open');
    fillForms();
    if (shop.status === 'CLOSED') toast('Saved. Customers see Closed until your business hours start.');
  } catch (error) {
    toast(error.message);
  } finally {
    $('openBtn').disabled = false;
  }
});

$('closeBtn').addEventListener('click', () => { $('closeForm').hidden = false; });

submit($('closeForm'), async (form) => {
  if (shop.reopenAt && !confirm('This removes your reopening date. Continue?')) return;
  await update('/api/owner/status', 'PATCH', { status: 'CLOSED', note: form.elements.note.value.trim() }, 'Status set to closed');
  form.hidden = true;
});

submit($('closureForm'), async (form) => {
  const { from, reopenAt, reason, note } = form.elements;
  const start = new Date(from.value);
  const end = new Date(reopenAt.value);
  if (end <= start || end <= new Date()) throw new Error('Reopening must be in the future and after the start');
  if (!confirm(`Close from ${formatDate(start)} to ${formatDate(end)}?`)) return;
  await update('/api/owner/closure', 'PUT', { from: start.toISOString(), reopenAt: end.toISOString(), reason: reason.value, note: note.value.trim() }, 'Closure saved');
  fillForms();
});

submit($('editForm'), async (form) => {
  const data = readPharmacy(form);
  if (!shop) {
    await update('/api/owner/pharmacy', 'POST', data, 'Pharmacy registered');
    return fillForms();
  }
  const changed = Object.fromEntries(Object.entries(data).filter(([key, value]) => value !== shop[key]));
  if ('lat' in changed || 'lng' in changed) Object.assign(changed, { lat: data.lat, lng: data.lng });
  if (!Object.keys(changed).length) return toast('Nothing to save');
  const resets = ['name', 'address', 'licenseNumber', 'lat'].some((key) => key in changed);
  if (shop.isVerified && resets && !confirm('This change removes your Verified badge until an admin approves it again. Save?')) return;
  await update('/api/owner/pharmacy', 'PUT', changed, 'Changes saved');
  fillForms();
});

$('logout').addEventListener('click', () => {
  if (!confirm('Log out?')) return;
  session.clear();
  location.replace('owner-login.html');
});

(async () => {
  if (!session.token) return location.replace('owner-login.html');
  $('closureForm').elements.from.value = localInput(new Date());
  try {
    await refresh();
    if (shop) fillForms();
    $('dash').hidden = false;
    setInterval(() => {
      if (!document.hidden) refresh().catch((error) => toast(error.message));
    }, 30000);
  } catch (error) {
    showError(`${error.message} Reload the page to try again.`);
  } finally {
    $('loader').hidden = true;
  }
})();
