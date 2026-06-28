async function request(path, options = {}) {
  const response = await fetch(path, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  });
  const text = await response.text();
  const data = text ? JSON.parse(text) : {};
  if (!response.ok) throw new Error(data.error || 'Erro na requisicao');
  return data;
}

function money(value) {
  return Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function dateTime(value) {
  return new Date(value).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

async function loadSession() {
  const { user } = await request('/api/me');
  document.querySelectorAll('[data-balance]').forEach(el => {
    el.textContent = money(user.balance);
    el.classList.toggle('hidden', Boolean(user.hasReferralOrigin) && !user.isAdmin);
  });
  document.querySelectorAll('[data-admin-only]').forEach(el => {
    el.classList.toggle('hidden', !user.isAdmin);
  });
  return user;
}

async function logout() {
  await request('/api/logout', { method: 'POST' });
  location.href = '/';
}
