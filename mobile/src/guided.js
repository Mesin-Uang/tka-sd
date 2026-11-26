// Logika murni Latihan Terpandu: normalisasi jawaban, pemeriksaan, aturan papan tombol.
export const OPS = ['+', '−', '×', '÷', '=', '<', '>'];
const ARITH = ['+', '−', '×', '÷'];

// Samakan penulisan: tanpa spasi, "." -> ",", "*" -> "×", "/" -> "÷", "-" -> "−"
export const norm = (s) => String(s == null ? '' : s).replace(/\s+/g, '').replace(/\*/g, '×').replace(/\//g, '÷').replace(/-/g, '−').replace(/\./g, ',');
// Kotak kata: huruf besar/kecil dan spasi berlebih tidak dibedakan
export const normText = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().toLowerCase();
const isNum = (s) => /^\d+(,\d+)?$/.test(s);
const toNum = (s) => Number(s.replace(',', '.'));

// Dua nilai dianggap sama: angka dibandingkan sebagai angka (025 = 25, 0,250 = 0,25), selain itu sebagai teks
export function same(a, b, pad) {
  if (pad === 'text') return normText(a) === normText(b);
  const x = norm(a), y = norm(b);
  return isNum(x) && isNum(y) ? toNum(x) === toNum(y) : x === y;
}
export function isCorrect(blank, value) {
  if (blank.pad === 'text') { const t = normText(value); return t !== '' && blank.ans.some((a) => normText(a) === t); }
  const v = norm(value);
  if (!v) return false;
  if (blank.pad === 'num' || blank.pad === 'dec') return isNum(v) && blank.ans.some((a) => isNum(norm(a)) && toNum(v) === toNum(norm(a)));
  return blank.ans.some((a) => norm(a) === v);
}
export function blanksOf(step) {
  const out = [];
  const walk = (list) => (list || []).forEach((c) => {
    if (c.t === 'blank') out.push(c);
    else if (c.t === 'frac') { walk(c.n); walk(c.d); }
    else if (c.t === 'mixed') { walk(c.w); walk(c.n); walk(c.d); }
  });
  walk(step.expr);
  return out;
}
// -> { ok, wrong: [id], message }  (message: pesan kesalahan umum yang cocok, jika ada)
export function checkStep(step, values) {
  const wrong = [];
  let message = null;
  blanksOf(step).forEach((b) => {
    const v = (values || {})[b.id] || '';
    if (isCorrect(b, v)) return;
    wrong.push(b.id);
    if (message === null) { const m = (b.msgs || []).find((x) => same(v, x.v, b.pad)); if (m) message = m.m; }
  });
  return { ok: wrong.length === 0, wrong, message };
}
export const allFilled = (step, values) => blanksOf(step).every((b) => String((values || {})[b.id] || '').trim() !== '');

// Susunan tombol per jenis papan. '' = ruang kosong.
export function keypadRows(pad) {
  if (pad === 'text') return []; // keyboard biasa, bukan papan khusus
  if (pad === 'op') return [['+', '−', '×', '÷'], ['=', '<', '>', '⌫']];
  const rows = [['7', '8', '9'], ['4', '5', '6'], ['1', '2', '3'], [pad === 'dec' || pad === 'expr' ? ',' : '', '0', '⌫']];
  if (pad === 'expr') rows.unshift(ARITH);
  return rows;
}
// Hasil menekan satu tombol pada isi kotak. Hanya tombol yang ada di papan yang diterima.
export function pressKey(blank, cur, key) {
  const max = blank.max || 8;
  if (key === '⌫') return cur.slice(0, -1);
  if (!keypadRows(blank.pad).some((r) => r.includes(key))) return cur;
  if (blank.pad === 'op') return key;
  if (/^\d$/.test(key)) return cur.length >= max ? cur : cur + key;
  if (key === ',') {
    if (blank.pad === 'dec') return cur.includes(',') || cur.length >= max ? cur : (cur === '' ? '0,' : cur + ',');
    const seg = cur.split(/[+−×÷]/).pop(); // expr: satu koma per bilangan
    return seg === '' || seg.includes(',') || cur.length >= max ? cur : cur + ',';
  }
  if (ARITH.includes(key)) { // expr: operator hanya setelah angka; operator beruntun diganti
    if (cur === '') return cur;
    if (ARITH.includes(cur.slice(-1))) return cur.slice(0, -1) + key;
    return cur.length >= max ? cur : cur + key;
  }
  return cur;
}
export const PAD_HINT = { num: 'Angka', dec: 'Angka dan koma', expr: 'Angka dan operasi', op: 'Pilih operasi' };
