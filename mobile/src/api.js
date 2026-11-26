import { API_URL } from './config';
import { DUMMY } from './dummy';
import { supabase } from './supabase';

// Token login (jika ada) dikirim ke backend agar backend tahu siapa penggunanya.
async function authHeader() {
  try { const { data } = await supabase.auth.getSession(); const t = data.session?.access_token; return t ? { Authorization: 'Bearer ' + t } : {}; }
  catch { return {}; }
}
async function call(path, opt = {}, ms = 6000) {
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), ms);
  try { return await fetch(API_URL + path, { ...opt, headers: { ...(await authHeader()), ...(opt.headers || {}) }, signal: ctl.signal }); }
  finally { clearTimeout(timer); }
}

// Daftar set (bundle soal) untuk satu mata pelajaran. Offline: satu set contoh dari soal bawaan.
export async function fetchSets(subject) {
  try {
    const r = await call(`/api/sets?subject=${subject}`);
    if (!r.ok) throw new Error();
    return { items: await r.json(), offline: false };
  } catch {
    const n = DUMMY.filter((q) => q.subject === subject).length;
    return { items: n ? [{ id: 'offline', title: 'Soal contoh', count: n, answered: 0, correct: 0, locked: false }] : [], offline: true };
  }
}
// Soal dalam satu set. 403 = set Premium untuk pengguna ini.
export async function fetchQuestions(setId, subject) {
  const offline = () => ({ items: DUMMY.filter((q) => q.subject === subject), offline: true });
  if (setId === 'offline') return offline();
  try {
    const r = await call(`/api/questions?set=${encodeURIComponent(setId)}`);
    if (r.status === 403) return { items: [], offline: false, locked: true };
    if (!r.ok) throw new Error();
    return { items: await r.json(), offline: false };
  } catch { return offline(); }
}
// Latihan terpandu
export async function fetchGuidedList(subject, kind) { try { const r = await call(`/api/guided?subject=${subject}${kind === 'isian' ? '&kind=isian' : ''}`); return r.ok ? await r.json() : []; } catch { return []; } }
export async function fetchGuided(id) { try { const r = await call('/api/guided/' + encodeURIComponent(id)); return r.ok ? await r.json() : null; } catch { return null; } }
export async function postGuidedAttempt(b) { // hanya untuk pengguna yang login
  try {
    const h = await authHeader(); if (!h.Authorization) return;
    await call('/api/guided/attempts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
  } catch { /* gagal terkirim: abaikan, latihan tetap jalan */ }
}
// Tryout (sekali jalan; waktu & penilaian di server)
const jbody = async (r) => { try { return await r.json(); } catch { return {}; } };
export async function fetchTryouts(subject) { try { const r = await call(`/api/tryouts?subject=${subject}`); return r.ok ? await r.json() : []; } catch { return []; } }
export async function startTryout(id) { try { const r = await call(`/api/tryouts/${encodeURIComponent(id)}/start`, { method: 'POST' }); return { status: r.status, ...(await jbody(r)) }; } catch { return { status: 0 }; } }
export async function saveTryoutAnswers(sid, answers) {
  try { const r = await call(`/api/tryouts/sessions/${encodeURIComponent(sid)}/answers`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ answers }) }); return { status: r.status, ...(await jbody(r)) }; }
  catch { return { status: 0 }; }
}
export async function submitTryout(sid) { try { const r = await call(`/api/tryouts/sessions/${encodeURIComponent(sid)}/submit`, { method: 'POST' }, 20000); const j = await jbody(r); return r.ok ? { status: 200, result: j } : { status: r.status, error: j.error }; } catch { return { status: 0 }; } }
export async function fetchTryoutResult(sid) { try { const r = await call(`/api/tryouts/sessions/${encodeURIComponent(sid)}/result`, {}, 20000); const j = await jbody(r); return r.ok ? { status: 200, result: j } : { status: r.status, error: j.error }; } catch { return { status: 0 }; } }
export async function fetchMe() { try { const r = await call('/api/me'); return r.ok ? await r.json() : null; } catch { return null; } }
export async function fetchProgress() { try { const r = await call('/api/me/progress'); return r.ok ? await r.json() : null; } catch { return null; } }
export async function fetchReport() { try { const r = await call('/api/me/report'); return r.ok ? await r.json() : null; } catch { return null; } }
export async function postAttempt(q, ok, sel) {
  try {
    await call('/api/attempts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question_id: q.id, is_correct: ok, sel }) });
  } catch { /* progres gagal terkirim: abaikan, latihan tetap jalan */ }
}
export const imgUrl = (u) => (!u ? null : u.startsWith('http') ? u : API_URL + u);
