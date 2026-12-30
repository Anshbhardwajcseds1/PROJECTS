(() => {
  const el = (tag, props = {}, ...children) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children.filter(Boolean));
    return node;
  };
  const date = (v) => new Date(v).toLocaleDateString('en-GB');
  const statusText = (p) => (p.status === 'OPEN' ? 'Open' : p.status === 'CLOSED' ? 'Closed (off hours)' : 'Temporarily closed');
  const fail = (error) => {
    if (error.status === 401) return location.replace('admin-login.html');
    showError(error.message);
    toast(error.message);
  };

  if ($('adminLogin')) {
    submit($('adminLogin'), async (form) => {
      await api('/api/admin/login', 'POST', { email: form.elements.email.value, password: form.elements.password.value });
      location.assign('admin.html');
    });
    return;
  }

  let page = 1;
  let request = 0;

  const ask = (text, needsReason) => new Promise((resolve) => {
    const box = $('confirmBox');
    $('confirmText').textContent = text;
    $('reasonLabel').hidden = !needsReason;
    $('reason').required = needsReason;
    $('reason').value = '';
    box.returnValue = 'no';
    box.addEventListener('close', () => resolve(box.returnValue === 'yes'), { once: true });
    box.showModal();
  });

  const act = async (p, label, path, body, reject) => {
    $('details').close();
    if (!(await ask(`${label} ${p.name}?`, reject))) return;
    try {
      await api(`/api/admin/pharmacies/${p.id}/${path}`, 'PATCH', reject ? { reason: $('reason').value.trim() } : body);
      toast('Verification updated');
      await load();
    } catch (error) {
      fail(error);
    }
  };

  const button = (text, onclick, cls = '') => el('button', { type: 'button', className: `btn ${cls}`, textContent: text, onclick });

  const details = (p) => {
    const note = el('textarea', { value: p.adminNote, maxLength: 1000 });
    const facts = [
      `License: ${p.licenseNumber}`,
      `Owner: ${p.owner ? `${p.owner.name} (${p.owner.email})` : 'No owner account'}`,
      `Address: ${p.address}`,
      `Phone: ${p.phone}`,
      `Location: ${p.lat}, ${p.lng}`,
      `Hours: ${p.is24x7 ? '24/7' : `${p.openTime} to ${p.closeTime}`}`,
      `Status: ${statusText(p)}`,
      `Verification: ${p.verificationStatus}${p.rejectionReason ? ` (${p.rejectionReason})` : ''}`
    ];
    $('detailBody').replaceChildren(
      el('h2', { textContent: p.name }),
      ...facts.map((textContent) => el('p', { textContent })),
      el('a', { textContent: 'View location on map', target: '_blank', rel: 'noopener', href: `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}` }),
      el('label', {}, 'Internal admin note', note),
      button('Save note', async () => {
        try {
          await api(`/api/admin/pharmacies/${p.id}/note`, 'PATCH', { note: note.value });
          $('details').close();
          toast('Note saved');
          await load();
        } catch (error) {
          fail(error);
        }
      }, 'ghost'),
      el('h3', { textContent: 'History' }),
      ...(p.history.length
        ? p.history.map((h) => el('p', { textContent: `${date(h.at)}: ${h.action} by ${h.by}${h.reason ? `, ${h.reason}` : ''}` }))
        : [el('p', { textContent: 'No decisions yet.' })]),
      el('div', { className: 'actions' },
        p.verificationStatus !== 'approved' && button('Approve', () => act(p, 'Approve', 'verify', { isVerified: true }), 'green'),
        p.verificationStatus === 'approved' && button('Revoke verification', () => act(p, 'Revoke verification for', 'verify', { isVerified: false }), 'red'),
        p.verificationStatus === 'pending' && button('Reject', () => act(p, 'Reject', 'reject', null, true), 'red'),
        button('Close', () => $('details').close(), 'ghost'))
    );
    $('details').showModal();
  };

  const chart = (title, entries, total) => el('div', { className: 'chart' },
    el('h3', { textContent: title }),
    ...entries.flatMap(([name, value]) => {
      const bar = el('div', { className: 'bar' });
      bar.style.width = `${total ? (value / total) * 100 : 0}%`;
      return [el('span', { textContent: `${name}: ${value}` }), bar];
    }));

  const load = async () => {
    const current = ++request;
    const params = new URLSearchParams(new FormData($('filters')));
    params.set('page', page);
    const [s, list] = await Promise.all([api('/api/admin/stats'), api(`/api/admin/pharmacies?${params}`)]);
    if (current !== request) return;
    showError();
    page = list.page;
    $('stats').replaceChildren(...[['Total', s.total], ['Verified', s.verified], ['Pending', s.pending], ['Rejected', s.rejected], ['Open now', s.open], ['Closed now', s.closed]]
      .map(([name, value]) => el('div', { className: 'stat' }, el('b', { textContent: value }), name)));
    $('charts').replaceChildren(
      chart('Verification', [['Verified', s.verified], ['Pending', s.pending], ['Rejected', s.rejected]], s.total),
      chart('Shop status', [['Open', s.open], ['Closed', s.closed]], s.total));
    $('rows').replaceChildren(...(list.items.length
      ? list.items.map((p) => el('tr', {},
        ...[p.name, p.owner ? `${p.owner.name}, ${p.owner.email}` : 'None', p.address, p.phone, p.licenseNumber, p.is24x7 ? 'Yes' : 'No', statusText(p), p.verificationStatus, date(p.createdAt)]
          .map((textContent) => el('td', { textContent })),
        el('td', {}, button('View', () => details(p)))))
      : [el('tr', {}, el('td', { colSpan: 10, textContent: 'No pharmacies match these filters.' }))]));
    $('pageInfo').textContent = `Page ${list.page} of ${list.pages} (${list.total} results)`;
    $('prev').disabled = list.page <= 1;
    $('next').disabled = list.page >= list.pages;
  };

  const go = (next) => {
    page = next;
    $('rows').replaceChildren(el('tr', {}, el('td', { colSpan: 10, textContent: 'Loading…' })));
    load().catch(fail);
  };

  $('filters').addEventListener('submit', (event) => { event.preventDefault(); go(1); });
  $('filters').addEventListener('change', () => go(1));
  $('prev').onclick = () => go(page - 1);
  $('next').onclick = () => go(page + 1);
  $('adminLogout').onclick = async () => {
    if (!(await ask('Log out?', false))) return;
    try {
      await api('/api/admin/logout', 'POST');
      location.replace('admin-login.html');
    } catch (error) {
      fail(error);
    }
  };

  go(1);
  setInterval(() => { if (!document.hidden) load().catch(fail); }, 30000);
})();
