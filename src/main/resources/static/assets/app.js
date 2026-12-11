const state = {
  token: localStorage.getItem('th_token') || null,
  user: JSON.parse(localStorage.getItem('th_user') || 'null'),
  events: []
};

/* API (same origin, so it works on localhost, LAN IP and ngrok) */
async function api(path, { method = 'GET', body, token = state.token } = {}) {
  const headers = { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': 'true' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const res = await fetch(path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch (e) { /* not JSON */ }
  if (!res.ok) {
    if (res.status === 401 && token === state.token && state.token && !path.startsWith('/api/auth/')) {
      logout('Session expired or token rejected - please log in again.');
    }
    const err = new Error((data && data.message) || ('HTTP ' + res.status));
    err.status = res.status;
    throw err;
  }
  return data;
}

function showAlert(msg, isError = false) {
  const box = document.getElementById('alertBox');
  box.textContent = msg;
  box.className = isError ? 'alert error' : 'alert';
  setTimeout(() => box.classList.add('hidden'), 5000);
}

function setSession(authData) {
  state.token = authData.token;
  state.user = { username: authData.username, fullName: authData.fullName, role: authData.role };
  localStorage.setItem('th_token', state.token);
  localStorage.setItem('th_user', JSON.stringify(state.user));
  renderShell();
}

function logout(msg) {
  state.token = null;
  state.user = null;
  localStorage.removeItem('th_token');
  localStorage.removeItem('th_user');
  renderShell();
  if (msg) showAlert(msg, true);
}

function renderShell() {
  const loggedIn = Boolean(state.token && state.user);
  document.getElementById('authSection').classList.toggle('hidden', loggedIn);
  document.getElementById('appSection').classList.toggle('hidden', !loggedIn);
  document.getElementById('userBadge').classList.toggle('hidden', !loggedIn);
  document.getElementById('logoutBtn').classList.toggle('hidden', !loggedIn);

  if (!loggedIn) return;

  const role = state.user.role;
  document.getElementById('userBadge').textContent = `${state.user.username} · ${role}`;
  document.querySelectorAll('.staff-only').forEach(el =>
    el.classList.toggle('hidden', !(role === 'ADMIN' || role === 'ORGANIZER'))
  );
  document.querySelectorAll('.admin-only').forEach(el =>
    el.classList.toggle('hidden', role !== 'ADMIN')
  );

  loadEvents();
  renderJwtInspector();
}

/* Auth Tabs & Demo Auto-Fill */
document.getElementById('showLoginTab').onclick = () => {
  document.getElementById('showLoginTab').classList.add('active');
  document.getElementById('showRegisterTab').classList.remove('active');
  document.getElementById('loginForm').classList.remove('hidden');
  document.getElementById('registerForm').classList.add('hidden');
};
document.getElementById('showRegisterTab').onclick = () => {
  document.getElementById('showRegisterTab').classList.add('active');
  document.getElementById('showLoginTab').classList.remove('active');
  document.getElementById('registerForm').classList.remove('hidden');
  document.getElementById('loginForm').classList.add('hidden');
};
document.querySelectorAll('.chip-btn').forEach(btn => {
  btn.onclick = () => {
    document.getElementById('loginUsername').value = btn.dataset.user;
    document.getElementById('loginPassword').value = btn.dataset.pass;
  };
});

document.getElementById('loginForm').onsubmit = async (e) => {
  e.preventDefault();
  try {
    const data = await api('/api/auth/login', {
      method: 'POST',
      token: null,
      body: {
        username: document.getElementById('loginUsername').value.trim(),
        password: document.getElementById('loginPassword').value
      }
    });
    setSession(data);
    showAlert(`Welcome back, ${data.fullName || data.username}!`);
  } catch (err) {
    showAlert(err.message, true);
  }
};

document.getElementById('registerForm').onsubmit = async (e) => {
  e.preventDefault();
  try {
    await api('/api/auth/register', {
      method: 'POST',
      token: null,
      body: {
        fullName: document.getElementById('regFullName').value.trim(),
        username: document.getElementById('regUsername').value.trim(),
        password: document.getElementById('regPassword').value,
        role: 'CUSTOMER'
      }
    });
    showAlert('Registration successful! Please log in.');
    document.getElementById('showLoginTab').click();
  } catch (err) {
    showAlert(err.message, true);
  }
};

document.getElementById('logoutBtn').onclick = () => logout('Logged out.');
document.getElementById('themeToggle').onclick = () => document.body.classList.toggle('dark');

/* Navigation Pills */
document.querySelectorAll('.pill-tab').forEach(tab => {
  tab.onclick = () => {
    document.querySelectorAll('.pill-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    document.querySelectorAll('.view-panel').forEach(p => p.classList.add('hidden'));
    const target = tab.dataset.view;
    document.getElementById(target).classList.remove('hidden');

    if (target === 'eventsView') loadEvents();
    if (target === 'reservationsView') loadReservations();
    if (target === 'jwtView') renderJwtInspector();
    if (target === 'usersView') loadUsers();
    if (target === 'statsView') loadStats();
  };
});

/* Events CRUD */
async function loadEvents(keyword = '') {
  try {
    const query = keyword ? `?keyword=${encodeURIComponent(keyword)}` : '';
    const events = await api(`/api/events${query}`);
    state.events = events || [];
    const grid = document.getElementById('eventsGrid');
    const role = state.user.role;

    grid.innerHTML = state.events.map(ev => {
      const booked = ev.totalSeats - ev.availableSeats;
      const pct = ev.totalSeats > 0 ? Math.round((booked / ev.totalSeats) * 100) : 0;
      const org = ev.organizerUsername || ev.organizer || 'organizer';
      const canEdit = role === 'ADMIN' || (role === 'ORGANIZER' && org === state.user.username);

      return `
        <div class="card">
          <div class="event-header">
            <h3 style="margin:0">${ev.name}</h3>
            <span class="badge-avail">${ev.availableSeats} available</span>
          </div>
          <ul class="meta-list">
            <li>📍 ${ev.venue}</li>
            <li>🕒 ${new Date(ev.eventDate).toLocaleString()}</li>
            <li>👤 ${org}</li>
          </ul>
          <p class="muted">${ev.description || ''}</p>
          <div class="meter-bar"><div class="meter-fill" style="width:${pct}%"></div></div>
          <div class="meter-row">
            <span>${booked}/${ev.totalSeats} booked</span>
            <span class="price-tag">Rs. ${Number(ev.ticketPrice).toLocaleString('en-LK', { minimumFractionDigits: 2 })}</span>
          </div>
          <div class="card-actions">
            ${role === 'CUSTOMER' ? `
              <input type="number" id="bookSeats-${ev.id}" class="seat-input" value="1" min="1" max="10" />
              <button class="btn-primary" onclick="bookEvent('${ev.id}')">Book</button>
            ` : ''}
            ${canEdit ? `<button class="btn-secondary" onclick="startEditEvent('${ev.id}')">Edit</button>` : ''}
            ${role === 'ADMIN' ? `<button class="btn-danger" onclick="deleteEvent('${ev.id}')">Delete</button>` : ''}
          </div>
        </div>
      `;
    }).join('');
  } catch (err) {
    showAlert(err.message, true);
  }
}

document.getElementById('searchBtn').onclick = () => {
  loadEvents(document.getElementById('searchInput').value.trim());
};

document.getElementById('openCreateEventBtn').onclick = () => {
  document.getElementById('eventFormTitle').textContent = 'Create Event';
  document.getElementById('editEventId').value = '';
  document.getElementById('eventForm').reset();
  document.getElementById('eventFormCard').classList.remove('hidden');
};
document.getElementById('cancelEventFormBtn').onclick = () => {
  document.getElementById('eventFormCard').classList.add('hidden');
};

window.startEditEvent = (id) => {
  const ev = state.events.find(e => e.id === id);
  if (!ev) return;
  document.getElementById('eventFormTitle').textContent = 'Edit Event';
  document.getElementById('editEventId').value = ev.id;
  document.getElementById('evName').value = ev.name;
  document.getElementById('evVenue').value = ev.venue;
  document.getElementById('evDate').value = ev.eventDate.slice(0, 16);
  document.getElementById('evSeats').value = ev.totalSeats;
  document.getElementById('evPrice').value = ev.ticketPrice;
  document.getElementById('evDesc').value = ev.description || '';
  document.getElementById('eventFormCard').classList.remove('hidden');
};

document.getElementById('eventForm').onsubmit = async (e) => {
  e.preventDefault();
  const id = document.getElementById('editEventId').value;
  const body = {
    name: document.getElementById('evName').value.trim(),
    venue: document.getElementById('evVenue').value.trim(),
    eventDate: document.getElementById('evDate').value,
    totalSeats: Number(document.getElementById('evSeats').value),
    ticketPrice: Number(document.getElementById('evPrice').value),
    description: document.getElementById('evDesc').value.trim()
  };
  try {
    if (id) {
      await api(`/api/events/${id}`, { method: 'PUT', body });
      showAlert('Event updated!');
    } else {
      await api('/api/events', { method: 'POST', body });
      showAlert('Event created!');
    }
    document.getElementById('eventFormCard').classList.add('hidden');
    loadEvents();
  } catch (err) {
    showAlert(err.message, true);
  }
};

window.deleteEvent = async (id) => {
  try {
    await api(`/api/events/${id}`, { method: 'DELETE' });
    showAlert('Event deleted.');
    loadEvents();
  } catch (err) {
    showAlert(err.message, true);
  }
};

/* Reservations CRUD */
window.bookEvent = async (eventId) => {
  const seats = Number(document.getElementById(`bookSeats-${eventId}`).value);
  try {
    const res = await api('/api/reservations', { method: 'POST', body: { eventId, seats } });
    showAlert(`Booked ${seats} seat(s)! Code: ${res.reservationCode}`);
    loadEvents();
  } catch (err) {
    showAlert(err.message, true);
  }
};

async function loadReservations() {
  try {
    const endpoint = state.user.role === 'CUSTOMER' ? '/api/reservations/my' : '/api/reservations';
    const list = await api(endpoint);
    const container = document.getElementById('reservationsList');

    container.innerHTML = (list || []).map(r => `
      <div class="card">
        <div class="event-header">
          <strong>${r.eventName || r.eventId}</strong>
          <span class="badge-avail">${r.status}</span>
        </div>
        <ul class="meta-list">
          <li>Code: <strong>${r.reservationCode}</strong></li>
          <li>User: ${r.username}</li>
          <li>Seats: <strong>${r.seats}</strong> | Total: Rs. ${Number(r.totalAmount).toFixed(2)}</li>
        </ul>
        ${r.status === 'CONFIRMED' ? `
          <div class="card-actions">
            ${(state.user.role === 'CUSTOMER' || state.user.role === 'ADMIN') ? `
              <input type="number" id="updSeats-${r.id}" class="seat-input" value="${r.seats}" min="1" max="10" />
              <button class="btn-secondary" onclick="updateReservation('${r.id}')">Update Seats</button>
              <button class="btn-danger" onclick="cancelReservation('${r.id}')">Cancel</button>
            ` : ''}
          </div>
        ` : ''}
      </div>
    `).join('');
  } catch (err) {
    showAlert(err.message, true);
  }
}

window.updateReservation = async (id) => {
  const seats = Number(document.getElementById(`updSeats-${id}`).value);
  try {
    await api(`/api/reservations/${id}`, { method: 'PUT', body: { seats } });
    showAlert(`Reservation updated to ${seats} seat(s).`);
    loadReservations();
  } catch (err) {
    showAlert(err.message, true);
  }
};

window.cancelReservation = async (id) => {
  try {
    await api(`/api/reservations/${id}`, { method: 'DELETE' });
    showAlert('Reservation cancelled and seats released.');
    loadReservations();
  } catch (err) {
    showAlert(err.message, true);
  }
};

/* JWT Inspector */
function decodeJwtPart(part) {
  try {
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    return JSON.stringify(JSON.parse(atob(base64)), null, 2);
  } catch {
    return 'Invalid Base64URL segment';
  }
}

function renderJwtInspector() {
  if (!state.token) return;
  document.getElementById('jwtRawBox').value = state.token;
  const parts = state.token.split('.');
  document.getElementById('jwtHeaderPre').textContent = decodeJwtPart(parts[0] || '');
  document.getElementById('jwtPayloadPre').textContent = decodeJwtPart(parts[1] || '');
}

document.getElementById('resetJwtBtn').onclick = () => {
  renderJwtInspector();
  document.getElementById('jwtTestResult').classList.add('hidden');
};

document.getElementById('testJwtBtn').onclick = async () => {
  const customToken = document.getElementById('jwtRawBox').value.trim();
  const resBox = document.getElementById('jwtTestResult');
  try {
    await api('/api/events', { token: customToken });
    resBox.textContent = '200 OK — Signature valid, request accepted.';
    resBox.className = 'alert';
  } catch (err) {
    resBox.textContent = `Rejected (${err.status || 401}): ${err.message}`;
    resBox.className = 'alert error';
  }
};

/* Admin: Users & Stats */
async function loadUsers() {
  try {
    const users = await api('/api/admin/users');
    document.getElementById('usersList').innerHTML = (users || []).map(u => `
      <div class="card">
        <div class="event-header">
          <strong>${u.fullName}</strong>
          <span class="badge-avail">${u.role}</span>
        </div>
        <p class="muted">@${u.username}</p>
        <div class="card-actions">
          <button class="btn-secondary" onclick="startEditUser('${u.id}', '${u.fullName}', '${u.role}')">Edit</button>
          <button class="btn-danger" onclick="deleteUser('${u.id}')">Delete</button>
        </div>
      </div>
    `).join('');
  } catch (err) {
    showAlert(err.message, true);
  }
}

window.startEditUser = (id, fullName, role) => {
  document.getElementById('editUserId').value = id;
  document.getElementById('editUserFullName').value = fullName;
  document.getElementById('editUserRole').value = role;
  document.getElementById('editUserPassword').value = '';
  document.getElementById('editUserCard').classList.remove('hidden');
};
document.getElementById('cancelUserEditBtn').onclick = () => {
  document.getElementById('editUserCard').classList.add('hidden');
};

document.getElementById('editUserForm').onsubmit = async (e) => {
  e.preventDefault();
  const id = document.getElementById('editUserId').value;
  const body = {
    fullName: document.getElementById('editUserFullName').value.trim(),
    role: document.getElementById('editUserRole').value,
    password: document.getElementById('editUserPassword').value || null
  };
  try {
    await api(`/api/admin/users/${id}`, { method: 'PUT', body });
    showAlert('User updated!');
    document.getElementById('editUserCard').classList.add('hidden');
    loadUsers();
  } catch (err) {
    showAlert(err.message, true);
  }
};

window.deleteUser = async (id) => {
  try {
    await api(`/api/admin/users/${id}`, { method: 'DELETE' });
    showAlert('User deleted.');
    loadUsers();
  } catch (err) {
    showAlert(err.message, true);
  }
};

async function loadStats() {
  try {
    const s = await api('/api/admin/stats');
    document.getElementById('statsGrid').innerHTML = `
      <div class="card stat-card"><div>Total Users</div><div class="stat-num">${s.totalUsers ?? s.users ?? 0}</div></div>
      <div class="card stat-card"><div>Total Events</div><div class="stat-num">${s.totalEvents ?? s.events ?? 0}</div></div>
      <div class="card stat-card"><div>Tickets Sold</div><div class="stat-num">${s.ticketsSold ?? s.totalTicketsSold ?? 0}</div></div>
      <div class="card stat-card"><div>Revenue</div><div class="stat-num">Rs. ${Number(s.totalRevenue ?? s.revenue ?? 0).toLocaleString()}</div></div>
    `;
  } catch (err) {
    showAlert(err.message, true);
  }
}

renderShell();