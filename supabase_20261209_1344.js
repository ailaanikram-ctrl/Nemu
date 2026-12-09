'use strict';
/* Nemu × Supabase — sync tipis tanpa library.
   Semua data localStorage kekal sebagai sumber utama.
   Supabase digunakan untuk backup/sync silang peranti sahaja.

   NOTA: API keys telah dialihkan ke environment variables untuk keselamatan.
   Sila buat fail .env berdasarkan .env.example */

// Environment variables - akan dimuat dari .env atau build process
const URL  = import.meta.env?.VITE_SUPABASE_URL || '';
const KEY  = import.meta.env?.VITE_SUPABASE_ANON_KEY || '';
const TABLE = 'nemu_snapshots';

// Validation - pastikan API keys ada sebelum guna
function validateConfig() {
  if (!URL || !KEY) {
    console.warn('[supabase.js] Supabase credentials not configured. Cloud sync disabled.');
    return false;
  }
  return true;
}

/* ---- auth ---- */
let _session = null;

async function api(path, opts = {}) {
  try {
    if (!validateConfig()) {
      throw new Error('[supabase.js] Supabase not configured. Please set environment variables.');
    }

    // Validate URL construction
    if (!URL || typeof URL !== 'string' || !URL.startsWith('https://')) {
      throw new Error(`[supabase.js] Invalid SUPABASE_URL: "${URL}"`);
    }
    if (!path || typeof path !== 'string') {
      throw new Error(`[supabase.js] Invalid path: "${path}"`);
    }

    const fullUrl = `${URL}${path}`;
    console.log(`[supabase.js] API call: ${opts.method || 'GET'} ${fullUrl}`);

    const headers = {
      'apikey': KEY,
      'Content-Type': 'application/json',
      ...(opts.headers || {}),
    };

    if (_session?.access_token) {
      headers['Authorization'] = `Bearer ${_session.access_token}`;
    }

    // Log request details
    console.log('[supabase.js] Request headers:', JSON.stringify(Object.keys(headers)));
    if (opts.body) {
      console.log('[supabase.js] Request body length:', opts.body.length);
    }

    const res = await fetch(fullUrl, { ...opts, headers });

    console.log(`[supabase.js] Response status: ${res.status}`);

    if (!res.ok) {
      const errorText = await res.text();
      console.error(`[supabase.js] API error: ${res.status} ${errorText}`);
      throw new Error(errorText);
    }

    const result = res.status === 204 ? null : await res.json();
    console.log('[supabase.js] API call successful');
    return result;
  } catch (error) {
    console.error('[supabase.js] api() caught error:', error);
    console.error('[supabase.js] Error name:', error.name);
    console.error('[supabase.js] Error message:', error.message);
    console.error('[supabase.js] Error stack:', error.stack);
    throw error;
  }
}

export async function signUp(email, password) {
  const data = await api('/auth/v1/signup', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  _session = data?.session || data;
  return data;
}

export async function signIn(email, password) {
  const data = await api('/auth/v1/token?grant_type=password', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  _session = data;
  return data;
}

export async function signOut() {
  await api('/auth/v1/logout', { method: 'POST' }).catch(() => {});
  _session = null;
}

export function getSession() { return _session; }

export function loadSession() {
  try {
    const raw = localStorage.getItem('nemu.sb.session');
    if (raw) _session = JSON.parse(raw);
  } catch { _session = null; }
}

export function persistSession() {
  if (_session) localStorage.setItem('nemu.sb.session', JSON.stringify(_session));
  else localStorage.removeItem('nemu.sb.session');
}

/* ---- sync ---- */

export async function pushSnapshot(snapshot) {
  try {
    console.log('[supabase.js] pushSnapshot() called');

    if (!validateConfig()) {
      throw new Error('[supabase.js] Supabase not configured');
    }

    if (!_session?.user?.id) {
      console.error('[supabase.js] pushSnapshot: No session or user ID');
      throw new Error('Tidak log masuk.');
    }

    const uid = _session.user.id;
    console.log('[supabase.js] User ID:', uid);
    console.log('[supabase.js] Snapshot keys:', Object.keys(snapshot || {}));

    // Validate snapshot before sending
    if (!snapshot || typeof snapshot !== 'object') {
      throw new Error(`[supabase.js] Invalid snapshot: ${typeof snapshot}`);
    }

    // Step 1: Delete existing snapshot
    console.log('[supabase.js] Step 1: Deleting existing snapshot');
    await api(`/rest/v1/${TABLE}?user_id=eq.${uid}`, {
      method: 'DELETE',
      headers: { 'Prefer': 'return=minimal' },
    });
    console.log('[supabase.js] Delete successful');

    // Step 2: Insert new snapshot with validated timestamp
    console.log('[supabase.js] Step 2: Inserting new snapshot');
    let timestamp;
    try {
      timestamp = new Date().toISOString();
      console.log('[supabase.js] Generated timestamp:', timestamp);
    } catch (dateError) {
      console.error('[supabase.js] Date creation failed:', dateError);
      throw new Error(`[supabase.js] Failed to create timestamp: ${dateError.message}`);
    }

    const payload = {
      user_id: uid,
      data: snapshot,
      updated_at: timestamp
    };

    console.log('[supabase.js] Payload structure:', {
      user_id: typeof payload.user_id,
      data: typeof payload.data,
      updated_at: typeof payload.updated_at
    });

    await api(`/rest/v1/${TABLE}`, {
      method: 'POST',
      headers: { 'Prefer': 'return=minimal' },
      body: JSON.stringify(payload),
    });

    console.log('[supabase.js] pushSnapshot completed successfully');
  } catch (error) {
    console.error('[supabase.js] pushSnapshot failed:', error);
    console.error('[supabase.js] Error name:', error.name);
    console.error('[supabase.js] Error message:', error.message);
    console.error('[supabase.js] Error stack:', error.stack);
    throw error;
  }
}

export async function pullSnapshot() {
  try {
    console.log('[supabase.js] pullSnapshot() called');

    if (!validateConfig()) {
      throw new Error('[supabase.js] Supabase not configured');
    }

    if (!_session?.user?.id) {
      console.error('[supabase.js] pullSnapshot: No session or user ID');
      throw new Error('Tidak log masuk.');
    }

    const userId = _session.user.id;
    console.log('[supabase.js] User ID:', userId);

    const rows = await api(`/rest/v1/${TABLE}?user_id=eq.${userId}&select=data,updated_at&limit=1`);

    console.log('[supabase.js] Rows received:', rows ? rows.length : 0);
    if (rows && rows[0]) {
      console.log('[supabase.js] First row keys:', Object.keys(rows[0]));
      console.log('[supabase.js] updated_at value:', rows[0].updated_at);
    }

    const result = rows?.[0] ?? null;
    console.log('[supabase.js] pullSnapshot completed, result:', result ? 'found' : 'null');
    return result;
  } catch (error) {
    console.error('[supabase.js] pullSnapshot failed:', error);
    console.error('[supabase.js] Error name:', error.name);
    console.error('[supabase.js] Error message:', error.message);
    console.error('[supabase.js] Error stack:', error.stack);
    throw error;
  }
}

// Export validation function untuk check dari app
export function isConfigured() {
  return validateConfig();
}
