const statusEl = document.getElementById('status');
let loggedIn = false;
const apiKeyInput = document.getElementById('api-key');

function setStatus(msg, isError = false) {
  statusEl.textContent = msg;
  statusEl.style.color = isError ? '#ff8a8a' : '#9fb2dd';
}

function getApiKey() {
  return (apiKeyInput?.value || '').trim();
}

function authHeaders(extra = {}) {
  const headers = { ...extra };
  const apiKey = getApiKey();
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }
  return headers;
}

function encAttr(str) {
  return encodeURIComponent(String(str || ''));
}

function decAttr(str) {
  try {
    return decodeURIComponent(str || '');
  } catch {
    return String(str || '');
  }
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    credentials: 'include',
    ...options,
    headers: {
      ...(options.headers || {}),
    },
  });

  const text = await response.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { detail: text || `${response.status} ${response.statusText}` };
  }

  if (!response.ok) {
    if (response.status === 401) {
      loggedIn = false;
      switchTab('login');
    }
    throw new Error(data.detail || data.message || `${response.status} ${response.statusText}`);
  }

  return data;
}

function switchTab(name) {
  document.querySelectorAll('.tab-pane').forEach((p) => p.classList.remove('show'));
  document.querySelectorAll('.nav-btn').forEach((b) => b.classList.remove('active'));

  if (!loggedIn) {
    document.getElementById('tab-login').classList.add('show');
    return;
  }

  const pane = document.getElementById(`tab-${name}`);
  if (pane) pane.classList.add('show');

  const nav = document.querySelector(`.nav-btn[data-tab="${name}"]`);
  if (nav) nav.classList.add('active');
}

function esc(str) {
  return String(str || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

async function checkLogin() {
  try {
    await api('/admin/stats?time_range=24h');
    loggedIn = true;
    switchTab('dashboard');
    await refreshAll();
  } catch {
    loggedIn = false;
    switchTab('login');
  }
}

async function login(adminKey) {
  const body = new URLSearchParams();
  body.set('admin_key', adminKey);
  await api('/login', { method: 'POST', body });
  loggedIn = true;
  switchTab('dashboard');
  setStatus('Login berhasil.');
  await refreshAll();
}

async function logout() {
  try {
    await api('/logout', { method: 'POST' });
  } finally {
    loggedIn = false;
    switchTab('login');
    setStatus('Logout berhasil.');
  }
}

async function loadDashboard() {
  const stats = await api('/admin/stats?time_range=24h');
  const entries = [
    ['Total Accounts', stats.total_accounts],
    ['Active Accounts', stats.active_accounts],
    ['Failed Accounts', stats.failed_accounts],
    ['Rate Limited', stats.rate_limited_accounts],
    ['Success Count', stats.success_count],
    ['Failed Count', stats.failed_count],
  ];
  document.getElementById('dashboard-cards').innerHTML = entries.map(([k, v]) => (
    `<div class="metric"><div class="k">${k}</div><div class="v">${v ?? 0}</div></div>`
  )).join('');
}

function extractChoiceContent(response) {
  return response?.choices?.[0]?.message?.content || '';
}

async function generate(model, prompt) {
  return api('/v1/chat/completions', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content: prompt }],
      stream: false,
    }),
  });
}

async function doChat() {
  const model = document.getElementById('chat-model').value.trim();
  const prompt = document.getElementById('chat-prompt').value.trim();
  if (!prompt) return;
  setStatus('Chat sedang diproses...');
  const res = await generate(model, prompt);
  document.getElementById('chat-output').textContent = extractChoiceContent(res);
  setStatus('Chat selesai.');
}

async function doImage() {
  const prompt = document.getElementById('image-prompt').value.trim();
  if (!prompt) return;
  setStatus('Image generation sedang diproses...');
  const res = await generate('gemini-imagen', prompt);
  const content = extractChoiceContent(res);
  const container = document.getElementById('image-output');
  const match = content.match(/data:image\/[^;]+;base64,[a-zA-Z0-9+/=]+/);

  if (match) {
    container.innerHTML = `<img src="${match[0]}" alt="generated" style="max-width:100%;border-radius:8px;" />`;
  } else {
    container.textContent = content;
  }
  setStatus('Image generation selesai.');
}

async function doVideo() {
  const prompt = document.getElementById('video-prompt').value.trim();
  if (!prompt) return;
  setStatus('Video generation sedang diproses...');
  const res = await generate('gemini-veo', prompt);
  const content = extractChoiceContent(res);
  const container = document.getElementById('video-output');
  const urlMatch = content.match(/https?:\/\/\S+/);

  if (urlMatch) {
    const videoUrl = urlMatch[0];
    container.innerHTML = `<video controls src="${videoUrl}" style="max-width:100%"></video><div><a href="${videoUrl}" target="_blank" rel="noopener noreferrer">${esc(videoUrl)}</a></div>`;
  } else {
    container.textContent = content;
  }
  setStatus('Video generation selesai.');
}

async function loadAccounts() {
  const data = await api('/admin/accounts');
  const rows = data.accounts || [];
  const tbody = document.getElementById('accounts-body');

  tbody.innerHTML = rows.map((acc) => `
    <tr>
      <td>${esc(acc.id)}</td>
      <td>${esc(acc.status)}</td>
      <td>${acc.cooldown_seconds || 0}s</td>
      <td>${acc.disabled ? 'Yes' : 'No'}</td>
      <td>
        <button data-act="${acc.disabled ? 'enable' : 'disable'}" data-id="${encAttr(acc.id)}">${acc.disabled ? 'Enable' : 'Disable'}</button>
        <button data-act="delete" data-id="${encAttr(acc.id)}" class="danger">Delete</button>
      </td>
    </tr>
  `).join('');
}

async function accountAction(action, id) {
  if (!id) return;
  if (action === 'delete') {
    if (!confirm(`Hapus account ${id}?`)) return;
    await api(`/admin/accounts/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }
  if (action === 'disable') {
    await api(`/admin/accounts/${encodeURIComponent(id)}/disable`, { method: 'PUT' });
  }
  if (action === 'enable') {
    await api(`/admin/accounts/${encodeURIComponent(id)}/enable`, { method: 'PUT' });
  }
  await loadAccounts();
}

async function loadSettings() {
  const settings = await api('/admin/settings');
  document.getElementById('settings-json').value = JSON.stringify(settings, null, 2);
}

async function saveSettings() {
  const raw = document.getElementById('settings-json').value;
  const payload = JSON.parse(raw);
  await api('/admin/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  setStatus('Settings tersimpan.');
}

async function loadDomains() {
  const data = await api('/admin/domains');
  const domains = data.domains || [];
  const list = document.getElementById('domains-list');

  list.innerHTML = domains.map((d) => `
    <div class="row" style="justify-content:space-between;border-bottom:1px solid #2a3a5c;padding:6px 0;">
      <span>${esc(d.domain)} (${d.is_active ? 'active' : 'inactive'})</span>
      <span>
        <button data-domain-toggle="${encAttr(d.domain)}" data-active="${d.is_active ? '1' : '0'}">${d.is_active ? 'Disable' : 'Enable'}</button>
        <button data-domain-del="${encAttr(d.domain)}" class="danger">Delete</button>
      </span>
    </div>
  `).join('');
}

async function addDomain() {
  const input = document.getElementById('new-domain');
  const domain = input.value.trim();
  if (!domain) return;
  await api('/admin/domains', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ domain }),
  });
  input.value = '';
  await loadDomains();
}

async function toggleDomain(domain, active) {
  await api(`/admin/domains/${encodeURIComponent(domain)}/toggle`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ is_active: !active }),
  });
  await loadDomains();
}

async function deleteDomain(domain) {
  if (!confirm(`Hapus domain ${domain}?`)) return;
  await api(`/admin/domains/${encodeURIComponent(domain)}`, { method: 'DELETE' });
  await loadDomains();
}

function bytesToSize(bytes) {
  if (!bytes) return '0 B';
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / (1024 ** i)).toFixed(1)} ${sizes[i]}`;
}

async function loadGallery() {
  const data = await api('/admin/gallery?media_type=all&limit=100');
  const images = data?.data?.images || [];
  const videos = data?.data?.videos || [];
  const list = document.getElementById('gallery-list');

  const imageCards = images.map((item) => `
    <div class="gallery-item">
      <img src="${item.url}" alt="${esc(item.filename)}" />
      <div>${esc(item.filename)} (${bytesToSize(item.size)})</div>
      <button data-del-media="images" data-file="${encAttr(item.filename)}" class="danger">Delete</button>
    </div>
  `);

  const videoCards = videos.map((item) => `
    <div class="gallery-item">
      <video controls src="${item.url}"></video>
      <div>${esc(item.filename)} (${bytesToSize(item.size)})</div>
      <button data-del-media="videos" data-file="${encAttr(item.filename)}" class="danger">Delete</button>
    </div>
  `);

  list.innerHTML = [...imageCards, ...videoCards].join('') || 'Belum ada media.';
}

async function deleteMedia(type, filename) {
  if (!confirm(`Hapus ${filename}?`)) return;
  await api(`/admin/gallery/${type}/${encodeURIComponent(filename)}`, { method: 'DELETE' });
  await loadGallery();
}

async function loadLogs() {
  const data = await api('/admin/log?limit=200');
  const lines = (data.logs || []).map((log) => `[${log.time}] [${log.level}] ${log.message}`);
  document.getElementById('logs-output').textContent = lines.join('\n') || 'Tidak ada log.';
}

async function loadAccountsConfig() {
  const data = await api('/admin/accounts-config');
  document.getElementById('accounts-config-json').value = JSON.stringify(data.accounts || [], null, 2);
}

async function saveAccountsConfig() {
  const raw = document.getElementById('accounts-config-json').value;
  const payload = JSON.parse(raw);
  await api('/admin/accounts-config', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  await loadAccounts();
}

async function loadTaskHistory() {
  const data = await api('/admin/task-history?limit=50');
  const lines = (data.history || []).map((h) => {
    const status = h.status || 'unknown';
    const kind = h.type || 'task';
    const progress = `${h.progress || 0}/${h.total || 0}`;
    return `${kind} | ${status} | ${progress} | success=${h.success_count || 0} fail=${h.fail_count || 0} | id=${h.id || '-'}`;
  });
  document.getElementById('task-output').textContent = lines.join('\n') || 'Belum ada task.';
}

async function startAutoRegister() {
  const n = Number(document.getElementById('register-count').value || '1');
  await api('/admin/register/start', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ count: Math.max(1, n) }),
  });
  await loadTaskHistory();
}

async function checkLoginRefresh() {
  await api('/admin/login/check', { method: 'POST' });
  await loadTaskHistory();
}

async function refreshAll() {
  await Promise.allSettled([
    loadDashboard(),
    loadAccounts(),
    loadSettings(),
    loadDomains(),
    loadGallery(),
    loadLogs(),
    loadTaskHistory(),
  ]);
}

function wireEvents() {
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const key = document.getElementById('admin-key').value.trim();
    try {
      await login(key);
    } catch (err) {
      setStatus(`Login gagal: ${err.message}`, true);
    }
  });

  document.getElementById('btn-logout').addEventListener('click', () => logout());
  document.getElementById('btn-refresh-all').addEventListener('click', async () => {
    try {
      await refreshAll();
      setStatus('Data diperbarui.');
    } catch (err) {
      setStatus(`Refresh gagal: ${err.message}`, true);
    }
  });

  document.getElementById('btn-chat').addEventListener('click', async () => {
    try {
      await doChat();
    } catch (err) {
      setStatus(`Chat gagal: ${err.message}`, true);
    }
  });

  document.getElementById('btn-image').addEventListener('click', async () => {
    try {
      await doImage();
    } catch (err) {
      setStatus(`Image gagal: ${err.message}`, true);
    }
  });

  document.getElementById('btn-video').addEventListener('click', async () => {
    try {
      await doVideo();
    } catch (err) {
      setStatus(`Video gagal: ${err.message}`, true);
    }
  });

  document.getElementById('btn-load-accounts').addEventListener('click', async () => {
    try {
      await loadAccounts();
      setStatus('Accounts diperbarui.');
    } catch (err) {
      setStatus(`Load accounts gagal: ${err.message}`, true);
    }
  });

  document.getElementById('accounts-body').addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    try {
      await accountAction(btn.dataset.act, decAttr(btn.dataset.id));
      setStatus('Aksi account berhasil.');
    } catch (err) {
      setStatus(`Aksi account gagal: ${err.message}`, true);
    }
  });

  document.getElementById('btn-load-settings').addEventListener('click', async () => {
    try {
      await loadSettings();
      setStatus('Settings dimuat.');
    } catch (err) {
      setStatus(`Load settings gagal: ${err.message}`, true);
    }
  });

  document.getElementById('btn-save-settings').addEventListener('click', async () => {
    try {
      await saveSettings();
    } catch (err) {
      setStatus(`Save settings gagal: ${err.message}`, true);
    }
  });

  document.getElementById('btn-load-domains').addEventListener('click', async () => {
    try {
      await loadDomains();
      setStatus('Domains diperbarui.');
    } catch (err) {
      setStatus(`Load domains gagal: ${err.message}`, true);
    }
  });

  document.getElementById('btn-add-domain').addEventListener('click', async () => {
    try {
      await addDomain();
      setStatus('Domain ditambahkan.');
    } catch (err) {
      setStatus(`Tambah domain gagal: ${err.message}`, true);
    }
  });

  document.getElementById('domains-list').addEventListener('click', async (e) => {
    const toggleBtn = e.target.closest('button[data-domain-toggle]');
    const delBtn = e.target.closest('button[data-domain-del]');

    try {
      if (toggleBtn) {
        await toggleDomain(decAttr(toggleBtn.dataset.domain), toggleBtn.dataset.active === '1');
        setStatus('Status domain diperbarui.');
      }
      if (delBtn) {
        await deleteDomain(decAttr(delBtn.dataset.domain));
        setStatus('Domain dihapus.');
      }
    } catch (err) {
      setStatus(`Aksi domain gagal: ${err.message}`, true);
    }
  });

  document.getElementById('btn-load-gallery').addEventListener('click', async () => {
    try {
      await loadGallery();
      setStatus('Gallery diperbarui.');
    } catch (err) {
      setStatus(`Load gallery gagal: ${err.message}`, true);
    }
  });

  document.getElementById('gallery-list').addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-del-media]');
    if (!btn) return;
    try {
      await deleteMedia(btn.dataset.delMedia, decAttr(btn.dataset.file));
      setStatus('Media dihapus.');
    } catch (err) {
      setStatus(`Hapus media gagal: ${err.message}`, true);
    }
  });

  document.getElementById('btn-load-logs').addEventListener('click', async () => {
    try {
      await loadLogs();
      setStatus('Logs diperbarui.');
    } catch (err) {
      setStatus(`Load logs gagal: ${err.message}`, true);
    }
  });

  document.getElementById('btn-load-accounts-config').addEventListener('click', async () => {
    try {
      await loadAccountsConfig();
      setStatus('Accounts config dimuat.');
    } catch (err) {
      setStatus(`Load accounts config gagal: ${err.message}`, true);
    }
  });

  document.getElementById('btn-save-accounts-config').addEventListener('click', async () => {
    try {
      await saveAccountsConfig();
      setStatus('Accounts config tersimpan.');
    } catch (err) {
      setStatus(`Save accounts config gagal: ${err.message}`, true);
    }
  });

  document.getElementById('btn-start-register').addEventListener('click', async () => {
    try {
      await startAutoRegister();
      setStatus('Auto register dimulai.');
    } catch (err) {
      setStatus(`Auto register gagal: ${err.message}`, true);
    }
  });

  document.getElementById('btn-check-login').addEventListener('click', async () => {
    try {
      await checkLoginRefresh();
      setStatus('Check login refresh dipicu.');
    } catch (err) {
      setStatus(`Check login gagal: ${err.message}`, true);
    }
  });

  document.getElementById('btn-load-tasks').addEventListener('click', async () => {
    try {
      await loadTaskHistory();
      setStatus('Task history diperbarui.');
    } catch (err) {
      setStatus(`Load task history gagal: ${err.message}`, true);
    }
  });
}

if (apiKeyInput) {
  const savedKey = localStorage.getItem('gemini_api_key') || '';
  apiKeyInput.value = savedKey;
  apiKeyInput.addEventListener('change', () => {
    localStorage.setItem('gemini_api_key', getApiKey());
  });
}

wireEvents();
checkLogin();
