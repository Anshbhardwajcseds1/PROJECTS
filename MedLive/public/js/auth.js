const $ = (id) => document.getElementById(id);
const session = {
  get token() { return localStorage.getItem('medliveToken'); },
  get user() { return JSON.parse(localStorage.getItem('medliveUser') || '{}'); },
  save({ token, user }) {
    localStorage.setItem('medliveToken', token);
    localStorage.setItem('medliveUser', JSON.stringify(user));
  },
  clear() {
    localStorage.removeItem('medliveToken');
    localStorage.removeItem('medliveUser');
  }
};

const api = async (url, method = 'GET', body) => {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (session.token) headers.Authorization = `Bearer ${session.token}`;
  const response = await fetch(url, { method, headers, body: body && JSON.stringify(body), cache: 'no-store' }).catch(() => {
    throw new Error('Cannot reach the server. Check your connection and try again.');
  });
  const data = await response.json().catch(() => null);
  if (response.status === 401 && url.startsWith('/api/owner')) {
    session.clear();
    location.replace('owner-login.html');
  }
  if (!response.ok || !data) {
    const message = response.status === 429 ? 'Too many attempts. Wait 15 minutes and try again.' : data?.error || 'Something went wrong';
    throw Object.assign(new Error(message), { status: response.status });
  }
  return data;
};

const toast = (message) => {
  $('toast').textContent = message;
  $('toast').classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => $('toast').classList.remove('show'), 4000);
};

const showError = (message = '') => {
  $('formError').textContent = message;
  $('formError').hidden = !message;
};

const submit = (form, action) =>
  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = event.submitter || form.querySelector('button.btn');
    button.disabled = true;
    showError();
    try {
      await action(form);
    } catch (error) {
      showError(error.message);
      toast(error.message);
    } finally {
      button.disabled = false;
    }
  });

if ($('fields')) {
  $('fields').innerHTML = `
    <label>Pharmacy name<input name="name" required></label>
    <label>Address<textarea name="address" required></textarea></label>
    <label>Pharmacy phone (shown to customers)<input name="phone" type="tel" pattern="\\+?[0-9 \\-]{7,16}" title="7 to 16 digits, spaces or hyphens" required></label>
    <label>License number<input name="licenseNumber" required></label>
    <div class="row">
      <label>Latitude<input name="lat" type="number" step="any" min="-90" max="90" required></label>
      <label>Longitude<input name="lng" type="number" step="any" min="-180" max="180" required></label>
    </div>
    <p><button type="button" class="btn green" id="pick">Use current location</button></p>
    <label class="check"><input type="checkbox" name="is24x7"> Open 24/7</label>
    <div class="row">
      <label>Opens at<input name="openTime" type="time" value="08:00" required></label>
      <label>Closes at<input name="closeTime" type="time" value="22:00" required></label>
    </div>`;
  $('pick').addEventListener('click', () => {
    if (!navigator.geolocation) return toast('Location is not supported. Enter the coordinates by hand.');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const form = $('pick').form;
        form.elements.lat.value = coords.latitude.toFixed(6);
        form.elements.lng.value = coords.longitude.toFixed(6);
        toast('Coordinates filled. Check that you are at the shop.');
      },
      () => toast('Location unavailable. Enter the coordinates by hand.'),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  });
}

const readPharmacy = (form) => {
  const value = (name) => form.elements[name].value.trim();
  const data = Object.fromEntries(['name', 'address', 'phone', 'licenseNumber', 'openTime', 'closeTime'].map((n) => [n, value(n)]));
  return { ...data, lat: Number(value('lat')), lng: Number(value('lng')), is24x7: form.elements.is24x7.checked };
};

document.querySelector('[data-show]')?.addEventListener('change', (event) => {
  event.target.form.querySelectorAll('[name="password"], [name="confirm"]').forEach((input) => {
    input.type = event.target.checked ? 'text' : 'password';
  });
});

submit($('loginForm'), async (form) => {
  session.clear();
  session.save(await api('/api/auth/login', 'POST', { email: form.elements.email.value, password: form.elements.password.value }));
  location.assign('dashboard.html');
});

const registerForm = $('registerForm');
if (registerForm) {
  session.clear();
  const { password, confirm } = registerForm.elements;
  const match = () => confirm.setCustomValidity(confirm.value === password.value ? '' : 'Passwords do not match');
  password.addEventListener('input', match);
  confirm.addEventListener('input', match);
}

let accountCreated = false;
submit(registerForm, async (form) => {
  const { ownerName, email, password } = form.elements;
  if (!accountCreated) {
    session.save(await api('/api/auth/register', 'POST', { name: ownerName.value.trim(), email: email.value.trim(), password: password.value }));
    accountCreated = true;
    $('account').disabled = true;
  }
  try {
    await api('/api/owner/pharmacy', 'POST', readPharmacy(form));
  } catch (error) {
    throw new Error(`Your account was created, but the pharmacy was not saved: ${error.message}. Fix it and submit again.`);
  }
  location.assign('dashboard.html');
});
