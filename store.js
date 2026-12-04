import { DEFAULT_PORTFOLIO } from './default-data.js';
import { SUPABASE_CONFIG, isSupabaseConfigured } from './supabase-config.js';

const LOCAL_DATA_KEY = 'portfolio_cms_data_v1';
const LOCAL_VISITORS_KEY = 'portfolio_cms_visitors_v1';
const LOCAL_MESSAGES_KEY = 'portfolio_cms_messages_v1';
const LOCAL_ADMIN_SESSION_KEY = 'portfolio_cms_local_admin_v1';
const VISITOR_SESSION_KEY = 'portfolio_visitor_session_v1';
const SUPABASE_SESSION_KEY = 'portfolio_supabase_session_v1';

const DEMO_ADMIN_EMAIL = 'admin@portfolio.local';
const DEMO_ADMIN_PASS = 'admin123';

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function mergeWithDefaults(partial) {
  const base = deepClone(DEFAULT_PORTFOLIO);
  if (!partial || typeof partial !== 'object') return base;
  return {
    ...base,
    ...partial,
    profile: { ...base.profile, ...(partial.profile || {}) },
    theme: { ...base.theme, ...(partial.theme || {}) },
    education: Array.isArray(partial.education) ? partial.education : base.education,
    internships: Array.isArray(partial.internships) ? partial.internships : base.internships,
    projects: Array.isArray(partial.projects) ? partial.projects : base.projects,
    certifications: Array.isArray(partial.certifications) ? partial.certifications : base.certifications,
    hackathons: Array.isArray(partial.hackathons) ? partial.hackathons : base.hackathons,
    mentors: Array.isArray(partial.mentors) ? partial.mentors : base.mentors,
  };
}

// ---------------- IndexedDB Media Store (for Local Preview Mode) ----------------
function openMediaDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('portfolio_media_db', 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('files')) {
        db.createObjectStore('files', { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveLocalMedia(file) {
  const db = await openMediaDb();
  const id = `media_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const buffer = await file.arrayBuffer();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('files', 'readwrite');
    tx.objectStore('files').put({
      id,
      name: file.name,
      type: file.type || 'application/octet-stream',
      buffer,
    });
    tx.oncomplete = () => resolve(`idb://${id}`);
    tx.onerror = () => reject(tx.error);
  });
}

const resolvedMediaUrls = new Map();

export async function resolveMediaUrl(url) {
  if (!url) return '';
  if (!url.startsWith('idb://')) return url;
  if (resolvedMediaUrls.has(url)) return resolvedMediaUrls.get(url);

  try {
    const id = url.slice('idb://'.length);
    const db = await openMediaDb();
    const record = await new Promise((resolve, reject) => {
      const tx = db.transaction('files', 'readonly');
      const req = tx.objectStore('files').get(id);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    if (!record) return '';
    const blob = new Blob([record.buffer], { type: record.type });
    const objectUrl = URL.createObjectURL(blob);
    resolvedMediaUrls.set(url, objectUrl);
    return objectUrl;
  } catch {
    return '';
  }
}

// ---------------- Supabase REST Helpers ----------------
function getSupabaseSession() {
  try {
    const raw = localStorage.getItem(SUPABASE_SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function setSupabaseSession(session) {
  if (session) {
    localStorage.setItem(SUPABASE_SESSION_KEY, JSON.stringify(session));
  } else {
    localStorage.removeItem(SUPABASE_SESSION_KEY);
  }
}

async function supabaseFetch(path, options = {}) {
  const session = getSupabaseSession();
  const headers = {
    apikey: SUPABASE_CONFIG.anonKey,
    Authorization: `Bearer ${session?.access_token || SUPABASE_CONFIG.anonKey}`,
    ...(options.headers || {}),
  };
  const res = await fetch(`${SUPABASE_CONFIG.url}${path}`, {
    ...options,
    headers,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Supabase request failed (${res.status})`);
  }
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return res.json();
  }
  return null;
}

// ---------------- Portfolio Data Load / Save ----------------
export async function loadPortfolioData() {
  if (isSupabaseConfigured()) {
    try {
      const rows = await supabaseFetch('/rest/v1/portfolio_state?id=eq.main&select=data');
      if (Array.isArray(rows) && rows.length > 0 && rows[0].data) {
        return mergeWithDefaults(rows[0].data);
      }
    } catch (err) {
      console.warn('Supabase load failed, falling back to local cache:', err);
    }
  }

  try {
    const saved = localStorage.getItem(LOCAL_DATA_KEY);
    if (saved) return mergeWithDefaults(JSON.parse(saved));
  } catch {
    // ignore corrupt localStorage
  }
  return deepClone(DEFAULT_PORTFOLIO);
}

export async function savePortfolioData(data) {
  const clean = mergeWithDefaults(data);
  localStorage.setItem(LOCAL_DATA_KEY, JSON.stringify(clean));

  if (isSupabaseConfigured()) {
    await supabaseFetch('/rest/v1/portfolio_state?on_conflict=id', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates',
      },
      body: JSON.stringify({
        id: 'main',
        data: clean,
        updated_at: new Date().toISOString(),
      }),
    });
  }
  return clean;
}

// ---------------- File / PDF / Photo Upload ----------------
export async function uploadMediaFile(file, folder = 'uploads') {
  if (!file) throw new Error('No file selected');

  if (isSupabaseConfigured()) {
    const session = getSupabaseSession();
    if (!session?.access_token) {
      throw new Error('Sign in as Owner Admin before uploading files to Supabase.');
    }
    const ext = (file.name.split('.').pop() || 'bin').replace(/[^a-zA-Z0-9]/g, '');
    const safeName = `${folder}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const bucket = SUPABASE_CONFIG.storageBucket || 'portfolio-media';
    const res = await fetch(`${SUPABASE_CONFIG.url}/storage/v1/object/${bucket}/${safeName}`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_CONFIG.anonKey,
        Authorization: `Bearer ${session.access_token}`,
        'Content-Type': file.type || 'application/octet-stream',
        'x-upsert': 'true',
      },
      body: file,
    });
    if (!res.ok) {
      const msg = await res.text();
      throw new Error(msg || 'Failed to upload file to Supabase Storage');
    }
    return `${SUPABASE_CONFIG.url}/storage/v1/object/public/${bucket}/${safeName}`;
  }

  return saveLocalMedia(file);
}

// ---------------- Admin Auth ----------------
export async function signInAdmin(email, password) {
  const trimmedEmail = String(email || '').trim().toLowerCase();
  if (isSupabaseConfigured()) {
    if (
      SUPABASE_CONFIG.adminEmail &&
      trimmedEmail !== SUPABASE_CONFIG.adminEmail.trim().toLowerCase()
    ) {
      throw new Error('Access denied: only the configured portfolio owner can sign in.');
    }
    const res = await fetch(`${SUPABASE_CONFIG.url}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_CONFIG.anonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email: trimmedEmail, password }),
    });
    const payload = await res.json();
    if (!res.ok || !payload.access_token) {
      throw new Error(payload.error_description || payload.msg || 'Invalid owner credentials');
    }
    setSupabaseSession(payload);
    return { email: payload.user?.email || trimmedEmail, mode: 'supabase' };
  }

  if (trimmedEmail === DEMO_ADMIN_EMAIL && password === DEMO_ADMIN_PASS) {
    localStorage.setItem(LOCAL_ADMIN_SESSION_KEY, trimmedEmail);
    return { email: trimmedEmail, mode: 'local' };
  }
  throw new Error(`Invalid credentials. In Local Preview Mode use ${DEMO_ADMIN_EMAIL} / ${DEMO_ADMIN_PASS}`);
}

export function getAdminSession() {
  if (isSupabaseConfigured()) {
    const s = getSupabaseSession();
    if (s?.access_token && (!s.expires_at || s.expires_at * 1000 > Date.now())) {
      return { email: s.user?.email || SUPABASE_CONFIG.adminEmail, mode: 'supabase' };
    }
    return null;
  }
  const localEmail = localStorage.getItem(LOCAL_ADMIN_SESSION_KEY);
  return localEmail ? { email: localEmail, mode: 'local' } : null;
}

export function signOutAdmin() {
  setSupabaseSession(null);
  localStorage.removeItem(LOCAL_ADMIN_SESSION_KEY);
}

// ---------------- Visitor Session & Logging ----------------
export function getVisitorSession() {
  try {
    const raw = localStorage.getItem(VISITOR_SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function signOutVisitor() {
  localStorage.removeItem(VISITOR_SESSION_KEY);
}

export async function registerVisitor({ name, email, scope = 'site' }) {
  const entry = {
    id: `vis_${Date.now()}`,
    name: String(name || '').trim(),
    email: String(email || '').trim().toLowerCase(),
    access_scope: scope,
    visited_at: new Date().toISOString(),
  };
  localStorage.setItem(VISITOR_SESSION_KEY, JSON.stringify(entry));

  const existing = JSON.parse(localStorage.getItem(LOCAL_VISITORS_KEY) || '[]');
  existing.unshift(entry);
  localStorage.setItem(LOCAL_VISITORS_KEY, JSON.stringify(existing.slice(0, 500)));

  if (isSupabaseConfigured()) {
    await supabaseFetch('/rest/v1/visitor_logs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: entry.name,
        email: entry.email,
        access_scope: scope,
        visited_at: entry.visited_at,
      }),
    });
  }
  return entry;
}

export async function fetchVisitorLogs() {
  if (isSupabaseConfigured()) {
    return supabaseFetch('/rest/v1/visitor_logs?select=*&order=visited_at.desc&limit=500');
  }
  return JSON.parse(localStorage.getItem(LOCAL_VISITORS_KEY) || '[]');
}

// ---------------- Contact Form Messages ----------------
export async function submitContactMessage({ name, email, subject, message }) {
  const entry = {
    id: `msg_${Date.now()}`,
    name: String(name || '').trim(),
    email: String(email || '').trim(),
    subject: String(subject || '').trim(),
    message: String(message || '').trim(),
    created_at: new Date().toISOString(),
  };

  const existing = JSON.parse(localStorage.getItem(LOCAL_MESSAGES_KEY) || '[]');
  existing.unshift(entry);
  localStorage.setItem(LOCAL_MESSAGES_KEY, JSON.stringify(existing.slice(0, 200)));

  if (isSupabaseConfigured()) {
    await supabaseFetch('/rest/v1/contact_messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: entry.name,
        email: entry.email,
        subject: entry.subject,
        message: entry.message,
      }),
    });
  }
  return entry;
}

export async function fetchContactMessages() {
  if (isSupabaseConfigured()) {
    return supabaseFetch('/rest/v1/contact_messages?select=*&order=created_at.desc&limit=200');
  }
  return JSON.parse(localStorage.getItem(LOCAL_MESSAGES_KEY) || '[]');
}
