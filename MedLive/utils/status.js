const currentTime = (date) =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: process.env.TIMEZONE || 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).format(date);

const withinHours = (time, open, close) =>
  open <= close ? time >= open && time < close : time >= open || time < close;

const distanceKm = ([lng1, lat1], [lng2, lat2]) => {
  const rad = (d) => (d * Math.PI) / 180;
  const a =
    Math.sin(rad(lat2 - lat1) / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
};

const toView = (doc, origin) => {
  const p = doc.toObject();
  const now = new Date();
  const { from, reopenAt, reason } = p.closure || {};
  const pending = Boolean(from) && (!reopenAt || reopenAt > now);
  const temporary = pending && from <= now;
  const offHours = !p.is24x7 && !withinHours(currentTime(now), p.openTime, p.closeTime);
  const [lng, lat] = p.location.coordinates;

  const changes = [p.statusUpdatedAt, from, reopenAt].filter((date) => date && date <= now);

  return {
    id: p._id,
    name: p.name,
    address: p.address,
    phone: p.phone,
    lat,
    lng,
    is24x7: p.is24x7,
    openTime: p.openTime,
    closeTime: p.closeTime,
    isVerified: p.isVerified,
    status: temporary ? 'TEMPORARILY_CLOSED' : offHours ? 'CLOSED' : 'OPEN',
    reason: temporary ? reason : offHours ? 'Outside business hours' : null,
    reopenAt: temporary ? reopenAt || null : null,
    upcomingClosure: pending && !temporary ? { from, reopenAt, reason } : null,
    statusNote: p.statusNote,
    lastUpdated: new Date(Math.max(...changes)),
    distanceKm: origin ? Number(distanceKm(origin, p.location.coordinates).toFixed(2)) : null
  };
};

module.exports = { toView };
