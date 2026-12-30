const $ = (id) => document.getElementById(id);
const state = { coords: null, request: 0 };
const markers = new Map();

const map = window.L ? L.map('map').setView([22.6, 79], 4) : null;
if (map) {
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  }).addTo(map);
} else {
  $('map').textContent = 'The map could not load. The pharmacy list still works.';
}
let userMarker;

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter(Boolean));
  return node;
};

const formatDate = (value) =>
  new Date(value).toLocaleString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

const toast = (message) => {
  $('toast').textContent = message;
  $('toast').classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => $('toast').classList.remove('show'), 4000);
};

const statusLabel = { OPEN: 'Open now', TEMPORARILY_CLOSED: 'Temporarily closed', CLOSED: 'Closed' };

const directions = (p) =>
  el('a', { className: 'btn', textContent: 'Get directions', target: '_blank', rel: 'noopener', href: `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}` });

const card = (p) => {
  const upcoming = p.upcomingClosure;
  return el('article', { className: `card ${p.status === 'OPEN' ? '' : 'closed'}` },
    el('span', { className: 'status', textContent: statusLabel[p.status] }),
    el('h2', {}, p.name,
      p.isVerified && el('span', { className: 'badge', textContent: '✓ Verified' }),
      p.is24x7 && el('span', { className: 'badge', textContent: '24/7' })),
    p.reason && el('p', { textContent: `Reason: ${p.reason}` }),
    p.reopenAt && el('p', { textContent: `Reopens on: ${formatDate(p.reopenAt)}` }),
    upcoming && el('p', { textContent: `Closing on ${formatDate(upcoming.from)}: ${upcoming.reason}` }),
    p.statusNote && el('p', { textContent: `Owner's note: ${p.statusNote}` }),
    el('p', { textContent: p.address }),
    !p.is24x7 && el('p', { className: 'muted', textContent: `Hours: ${p.openTime} to ${p.closeTime}` }),
    p.distanceKm !== null && el('p', { textContent: `${p.distanceKm} km away (straight line)` }),
    el('p', { className: 'muted', textContent: `Last updated: ${formatDate(p.lastUpdated)}` }),
    el('div', { className: 'actions' },
      el('a', { className: 'btn ghost', textContent: `Call ${p.phone}`, href: `tel:${p.phone.replace(/[\s-]/g, '')}` }),
      directions(p)));
};

const drawMarkers = (list, fit) => {
  if (!map) return;
  const ids = new Set(list.map((p) => p.id));
  markers.forEach((marker, id) => {
    if (!ids.has(id)) {
      marker.remove();
      markers.delete(id);
    }
  });
  list.forEach((p) => {
    let marker = markers.get(p.id);
    if (!marker) {
      marker = L.circleMarker([p.lat, p.lng], { radius: 10, color: '#fff', weight: 2, fillOpacity: 1 }).bindPopup('').addTo(map);
      markers.set(p.id, marker);
    }
    marker.setLatLng([p.lat, p.lng]);
    marker.setStyle({ fillColor: p.status === 'OPEN' ? '#12754f' : '#b92b27' });
    marker.setPopupContent(el('div', {},
      el('strong', { textContent: p.name }),
      el('p', { textContent: statusLabel[p.status] }),
      el('a', { textContent: 'Get directions', target: '_blank', rel: 'noopener', href: directions(p).href })));
  });
  const points = list.map((p) => [p.lat, p.lng]);
  if (state.coords) points.push(state.coords);
  if (fit && points.length) map.fitBounds(points, { padding: [40, 40], maxZoom: 15 });
};

const load = async (background = false) => {
  const request = ++state.request;
  const params = new URLSearchParams();
  const q = $('q').value.trim();
  if (q) params.set('q', q);
  if ($('openNow').checked) params.set('openNow', 'true');
  if ($('verified247').checked) params.set('verified247', 'true');
  if (state.coords) {
    params.set('lat', state.coords[0]);
    params.set('lng', state.coords[1]);
    params.set('radius', $('radius').value);
  }
  if (!background) {
    $('loader').hidden = false;
    $('list').replaceChildren();
    $('summary').textContent = '';
  }

  try {
    const response = await fetch(`/api/pharmacies?${params}`, { cache: 'no-store' });
    const data = await response.json().catch(() => null);
    if (!response.ok || !Array.isArray(data)) throw new Error(data?.error || 'The server did not respond correctly');
    if (request !== state.request) return;

    $('error').hidden = true;
    $('summary').textContent = `${data.length} ${data.length === 1 ? 'pharmacy' : 'pharmacies'}, ${state.coords ? 'closest first' : 'A to Z. Use your location to sort by distance.'}`;
    $('list').replaceChildren(...(data.length
      ? data.map(card)
      : [el('p', { className: 'empty', textContent: 'No pharmacies match. Try another search, a wider distance or fewer filters.' })]));
    drawMarkers(data, !background);
  } catch (error) {
    if (request !== state.request) return;
    $('error').textContent = `Could not ${background ? 'refresh' : 'load'} pharmacies. ${error.message}. Retrying shortly.`;
    $('error').hidden = false;
  } finally {
    if (request === state.request) $('loader').hidden = true;
  }
};

$('search').addEventListener('submit', (event) => {
  event.preventDefault();
  load();
});

['openNow', 'verified247', 'radius'].forEach((id) => $(id).addEventListener('change', () => load()));

$('q').addEventListener('input', () => {
  if (!$('q').value) load();
});

$('locate').addEventListener('click', () => {
  if (!navigator.geolocation) return toast('Your browser has no location support. Search by area instead.');
  $('locate').disabled = true;
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      state.coords = [coords.latitude, coords.longitude];
      if (map) {
        userMarker?.remove();
        userMarker = L.circleMarker(state.coords, { radius: 8, color: '#fff', fillColor: '#0b4f8a', fillOpacity: 1 }).bindPopup('You are here').addTo(map);
      }
      $('locate').disabled = false;
      toast('Location found');
      load();
    },
    () => {
      $('locate').disabled = false;
      toast('Location unavailable. Allow access or search by area.');
    },
    { enableHighAccuracy: true, timeout: 10000 }
  );
});

setInterval(() => {
  if (!document.hidden) load(true);
}, 20000);

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) load(true);
});

load();
