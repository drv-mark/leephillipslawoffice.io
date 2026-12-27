const loginPanel = document.querySelector('#login-panel');
const dashboard = document.querySelector('#dashboard');
const loginForm = document.querySelector('#login-form');
const loginError = document.querySelector('#login-error');
const adminSupabase = window.supabase?.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);

async function isLoggedIn() {
  if (!adminSupabase) return false;
  const { data } = await adminSupabase.auth.getSession();
  return Boolean(data.session);
}

function isLocalLoggedIn() {
  return sessionStorage.getItem('lawyerAdminSession') === 'true';
}

function showDashboard() {
  loginPanel.hidden = true;
  dashboard.hidden = false;
  renderOverview();
  loadEditor();
  renderInquiries();
}

(async () => {
  if (await isLoggedIn()) showDashboard();
})();

async function hashPassword(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function configuredPasswordHash() {
  return localStorage.getItem('lawyerAdminPasswordHash') || await hashPassword('0147');
}

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const email = document.querySelector('#admin-email').value;
  const password = document.querySelector('#admin-password').value;
  const { error } = await adminSupabase.auth.signInWithPassword({ email, password });
  if (error) {
    loginError.textContent = error.message;
  } else {
    loginError.textContent = '';
    showDashboard();
  }
});

document.querySelector('#admin-logout').addEventListener('click', async () => {
  await adminSupabase?.auth.signOut();
  sessionStorage.removeItem('lawyerAdminSession');
  dashboard.hidden = true;
  loginPanel.hidden = false;
  document.querySelector('#admin-password').value = '';
});

document.querySelectorAll('.admin-nav-button').forEach((button) => {
  button.addEventListener('click', () => {
    document.querySelectorAll('.admin-nav-button').forEach((item) => item.classList.remove('active'));
    button.classList.add('active');
    const view = button.dataset.view;
    document.querySelectorAll('.admin-view').forEach((section) => { section.hidden = true; });
    document.querySelector(`#${view}-view`).hidden = false;
    const titles = { overview: 'Overview', content: 'Site content', inquiries: 'Inquiries', analytics: 'Analytics', settings: 'Settings' };
    document.querySelector('#admin-title').textContent = titles[view] || 'Overview';
  });
});

function getActivity() {
  return JSON.parse(localStorage.getItem('lawyerSiteActivity') || '{"views":[],"whatsapp":0,"inquiries":[]}');
}

async function renderOverview() {
  let activity = getActivity();
  if (adminSupabase) {
    const [eventsResult, inquiriesResult] = await Promise.all([
      adminSupabase.from('site_events').select('event,created_at'),
      adminSupabase.from('site_inquiries').select('id')
    ]);
    if (!eventsResult.error) {
      activity.views = eventsResult.data.filter((item) => item.event === 'page_view').map((item) => item.created_at);
      activity.whatsapp = eventsResult.data.filter((item) => item.event === 'whatsapp_click').length;
    }
    if (!inquiriesResult.error) activity.inquiries = inquiriesResult.data;
  }

  const today = new Date().toISOString().slice(0, 10);
  document.querySelector('#total-views').textContent = activity.views.length;
  document.querySelector('#today-views').textContent = activity.views.filter((date) => date.slice(0, 10) === today).length;
  document.querySelector('#inquiry-count').textContent = activity.inquiries.length;
  document.querySelector('#whatsapp-count').textContent = activity.whatsapp || 0;

  const chart = document.querySelector('#views-chart');
  chart.innerHTML = '';
  for (let index = 6; index >= 0; index -= 1) {
    const date = new Date();
    date.setDate(date.getDate() - index);
    const key = date.toISOString().slice(0, 10);
    const count = activity.views.filter((value) => value.slice(0, 10) === key).length;
    const item = document.createElement('div');
    item.className = 'bar-item';
    item.innerHTML = `<div class="bar" style="height:${count ? Math.max(10, count * 12) : 3}px"></div><span>${date.toLocaleDateString([], { weekday: 'short' })}</span>`;
    chart.appendChild(item);
  }
}

function loadEditor() {
  const content = JSON.parse(localStorage.getItem('lawyerSiteContent') || '{}');
  document.querySelector('#hero-title').value = content.heroTitle || 'Clear counsel for what comes next.';
  document.querySelector('#hero-intro').value = content.heroIntro || "When life changes, the decisions in front of you matter. We bring steady guidance, thoughtful strategy, and a deeply personal approach to family law.";
  document.querySelector('#phone-number').value = content.phone || '(707) 891-4174';
}

document.querySelector('#save-content').addEventListener('click', async () => {
  const content = {
    heroTitle: document.querySelector('#hero-title').value,
    heroIntro: document.querySelector('#hero-intro').value,
    phone: document.querySelector('#phone-number').value
  };
  localStorage.setItem('lawyerSiteContent', JSON.stringify(content));
  document.querySelector('#save-status').textContent = 'Saved for this browser. Open the website to preview.';
  const { error } = await adminSupabase.from('site_content').upsert({ id: 'homepage', value: content, updated_at: new Date().toISOString() });
  if (error) document.querySelector('#save-status').textContent = `Saved locally, but publishing failed: ${error.message}`;
  else document.querySelector('#save-status').textContent = 'Saved and published.';
});

async function renderInquiries() {
  let activity = getActivity();
  if (adminSupabase) {
    const { data, error } = await adminSupabase.from('site_inquiries').select('*').order('created_at', { ascending: false });
    if (!error) activity.inquiries = data;
  }
  const list = document.querySelector('#inquiry-list');
  if (!activity.inquiries.length) {
    list.innerHTML = '<p class="empty-state">No inquiries recorded yet.</p>';
    return;
  }
  list.innerHTML = activity.inquiries.map((inquiry) => `<article class="inquiry-item"><strong>${escapeHTML(inquiry.name)}</strong><span>${escapeHTML(inquiry.email)} · ${escapeHTML(inquiry.phone || 'No phone')}</span><span>${escapeHTML(inquiry.matter)}</span><span>${escapeHTML(inquiry.created_at || inquiry.date || '')}</span></article>`).join('');
}

function escapeHTML(value) {
  const element = document.createElement('div');
  element.textContent = value || '';
  return element.innerHTML;
}

document.querySelector('#clear-inquiries').addEventListener('click', async () => {
  const activity = getActivity();
  if (adminSupabase) await adminSupabase.from('site_inquiries').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  activity.inquiries = [];
  localStorage.setItem('lawyerSiteActivity', JSON.stringify(activity));
  renderInquiries();
  renderOverview();
});

function renderAnalytics() {
  const activity = getActivity();
  const direct = activity.sources?.direct || 0;
  const referral = activity.sources?.referral || 0;
  document.querySelector('#direct-count').textContent = direct;
  document.querySelector('#referral-count').textContent = referral;
  document.querySelector('#analytics-whatsapp').textContent = activity.whatsapp || 0;
  document.querySelector('#email-count').textContent = activity.email || 0;
  document.querySelector('#source-list').innerHTML = `<div class="source-row"><span>Direct / typed URL</span><strong>${direct}</strong></div><div class="source-row"><span>Referral</span><strong>${referral}</strong></div>`;
}

document.querySelectorAll('.admin-nav-button').forEach((button) => {
  button.addEventListener('click', () => {
    if (button.dataset.view === 'analytics') renderAnalytics();
  });
});

document.querySelector('#export-data').addEventListener('click', () => {
  const backup = JSON.stringify({ activity: getActivity(), content: JSON.parse(localStorage.getItem('lawyerSiteContent') || '{}') }, null, 2);
  const url = URL.createObjectURL(new Blob([backup], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `lawyer-site-backup-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(url);
  document.querySelector('#backup-status').textContent = 'Backup downloaded.';
});

document.querySelector('#import-data').addEventListener('change', (event) => {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const backup = JSON.parse(reader.result);
      if (backup.activity) localStorage.setItem('lawyerSiteActivity', JSON.stringify(backup.activity));
      if (backup.content) localStorage.setItem('lawyerSiteContent', JSON.stringify(backup.content));
      document.querySelector('#backup-status').textContent = 'Backup restored.';
      renderOverview();
      renderInquiries();
      renderAnalytics();
      loadEditor();
    } catch (_) {
      document.querySelector('#backup-status').textContent = 'This backup file is invalid.';
    }
  };
  reader.readAsText(file);
});

document.querySelector('#reset-data').addEventListener('click', async () => {
  if (!confirm('Reset analytics and inquiries?')) return;
  if (adminSupabase) {
    await adminSupabase.from('site_events').delete().neq('id', -1);
    await adminSupabase.from('site_inquiries').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  }
  localStorage.setItem('lawyerSiteActivity', JSON.stringify({ views: [], whatsapp: 0, email: 0, sources: { direct: 0, referral: 0 }, inquiries: [] }));
  document.querySelector('#backup-status').textContent = 'Analytics and inquiry data reset.';
  renderOverview();
  renderInquiries();
  renderAnalytics();
});

document.querySelector('#change-password').addEventListener('click', async () => {
  const status = document.querySelector('#password-status');
  const next = document.querySelector('#new-password').value;
  if (next.length < 6) {
    status.textContent = 'Use at least 6 characters.';
    return;
  }
  const { error } = await adminSupabase.auth.updateUser({ password: next });
  if (error) status.textContent = error.message;
  else {
    document.querySelector('#current-password').value = '';
    document.querySelector('#new-password').value = '';
    status.textContent = 'Password changed successfully.';
  }
});
