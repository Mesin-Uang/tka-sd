import React, { useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, Pressable, ActivityIndicator, Modal, BackHandler, AppState, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, shadow } from './theme';
import { startTryout, saveTryoutAnswers, submitTryout, fetchTryoutResult } from './api';
import { RichText, Pic } from './RichText';
import TryoutResult from './TryoutResult';

const KEYS = ['A', 'B', 'C', 'D'];
const pad2 = (n) => String(n).padStart(2, '0');
const mmss = (sec) => `${pad2(Math.floor(sec / 60))}:${pad2(sec % 60)}`;
const isAnswered = (q, a) => {
  const v = a && a.sel;
  if (q.type === 'pg_kompleks') return Array.isArray(v) && v.length > 0;
  if (q.type === 'benar_salah') return Array.isArray(v) && v.some((x) => x === true || x === false);
  return typeof v === 'string' && v !== '';
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export default function TryoutScreen({ tryout, onBack, onOpenResource, retryMs = 4000 }) {
  const { top, bottom } = useSafeAreaInsets();
  const finished = tryout.status === 'submitted' || tryout.status === 'ended';
  const [phase, setPhase] = useState(finished ? 'loading' : 'intro'); // intro | loading | exam | submitting | result | error
  const [err, setErr] = useState('');
  const [ex, setEx] = useState(null), [ans, setAns] = useState({}), [idx, setIdx] = useState(0), [left, setLeft] = useState(0);
  const [modal, setModal] = useState(null); // list | submit | exit
  const [result, setResult] = useState(null), [saveWarn, setSaveWarn] = useState(false), [retrying, setRetrying] = useState(false);
  const ansRef = useRef({}), dirty = useRef(new Set()), flushing = useRef(false), submitting = useRef(false), alive = useRef(true);
  const offset = useRef(0), endMs = useRef(0), sid = useRef(''), phaseRef = useRef(phase);
  phaseRef.current = phase;

  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => { if (finished) loadResult(tryout.sessionId); }, []);

  const loadResult = async (id) => {
    const r = await fetchTryoutResult(id);
    if (!alive.current) return;
    if (r.status === 200) { setResult(r.result); setPhase('result'); } else { setErr(r.error || 'Hasil tidak bisa dimuat. Periksa koneksi internet.'); setPhase('error'); }
  };
  const begin = async () => {
    setPhase('loading'); setErr('');
    const r = await startTryout(tryout.id);
    if (!alive.current) return;
    if (r.status === 200) {
      offset.current = Date.parse(r.serverNow) - Date.now(); endMs.current = Date.parse(r.endsAt); sid.current = r.sessionId;
      const m = {}; (r.answers || []).forEach((a) => { m[a.questionId] = { sel: a.sel, doubt: !!a.doubt }; });
      ansRef.current = m; dirty.current = new Set(); setAns(m); setEx(r); setIdx(0);
      setLeft(Math.max(0, Math.floor((endMs.current - (Date.now() + offset.current)) / 1000))); setPhase('exam');
    } else if (r.status === 409 && r.sessionId) await loadResult(r.sessionId);
    else { setErr(r.status === 401 ? 'Silakan masuk dulu untuk mengerjakan tryout.' : r.error || 'Tidak bisa memulai tryout. Periksa koneksi internet lalu coba lagi.'); setPhase('intro'); }
  };

  // Simpan jawaban ke server (otomatis); gagal = dicoba lagi nanti, jawaban tetap aman di layar
  const flush = async () => {
    if (flushing.current || dirty.current.size === 0 || !sid.current) return true;
    flushing.current = true;
    const ids = [...dirty.current];
    const payload = ids.map((id) => { const a = ansRef.current[id] || {}; return { questionId: id, sel: a.sel == null ? null : a.sel, doubt: !!a.doubt }; });
    const r = await saveTryoutAnswers(sid.current, payload);
    flushing.current = false;
    if (!alive.current) return false;
    if (r.status === 200) { ids.forEach((id) => dirty.current.delete(id)); setSaveWarn(false); return true; }
    if (r.status === 409) { doSubmit(); return false; } // sudah dikumpulkan / waktu habis
    setSaveWarn(true); return false;
  };
  const doSubmit = async () => {
    if (submitting.current) return;
    submitting.current = true; setModal(null); setPhase('submitting');
    await flush();
    for (;;) {
      const r = await submitTryout(sid.current);
      if (!alive.current) return;
      if (r.status === 200) { setResult(r.result); setPhase('result'); return; }
      if (r.status === 404 || r.status === 403) { setErr(r.error || 'Tryout tidak bisa dikumpulkan.'); setPhase('error'); return; }
      setRetrying(true); await sleep(retryMs); // offline / server sibuk: coba lagi otomatis
    }
  };

  useEffect(() => { // hitung mundur (berdasarkan jam server)
    if (phase !== 'exam') return;
    const t = setInterval(() => {
      const s = Math.max(0, Math.floor((endMs.current - (Date.now() + offset.current)) / 1000));
      setLeft(s); if (s <= 0) doSubmit();
    }, 1000);
    return () => clearInterval(t);
  }, [phase]);
  useEffect(() => { // simpan otomatis sebentar setelah jawaban berubah, dan dicoba ulang berkala
    if (phase !== 'exam') return;
    const t = setTimeout(flush, 1200);
    return () => clearTimeout(t);
  }, [ans, phase]);
  useEffect(() => {
    if (phase !== 'exam') return;
    const t = setInterval(flush, 15000);
    const sub = AppState && AppState.addEventListener ? AppState.addEventListener('change', (st) => { if (st !== 'active') flush(); }) : null;
    return () => { clearInterval(t); if (sub && sub.remove) sub.remove(); };
  }, [phase]);
  useEffect(() => { // tombol back Android saat ujian: minta konfirmasi
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { if (phaseRef.current === 'exam') { setModal('exit'); return true; } return false; });
    return () => sub.remove();
  }, []);

  const setAnswer = (qid, patch) => {
    const next = { ...(ansRef.current[qid] || {}), ...patch };
    ansRef.current = { ...ansRef.current, [qid]: next }; dirty.current.add(qid); setAns(ansRef.current);
  };

  const Head = (title, backFn) => (
    <View style={[s.head, { paddingTop: top + 10 }]}>
      <Pressable onPress={backFn} style={s.back}><Text style={s.backTxt}>‹</Text></Pressable>
      <Text style={s.title} numberOfLines={1}>{title}</Text>
      <View style={{ width: 40 }} />
    </View>
  );

  if (phase === 'result' && result) return <TryoutResult r={result} onBack={onBack} onOpenResource={onOpenResource} />;
  if (phase === 'loading') return <View style={s.root}>{Head(tryout.title, onBack)}<ActivityIndicator color={C.pri} style={{ marginTop: 60 }} /></View>;
  if (phase === 'submitting') return (
    <View style={s.root}>{Head(tryout.title, () => {})}
      <ActivityIndicator color={C.pri} style={{ marginTop: 60 }} />
      <Text style={s.center}>{retrying ? 'Belum tersambung ke server. Jawabanmu aman, mencoba mengumpulkan lagi…' : 'Mengumpulkan dan menilai jawabanmu…'}</Text>
    </View>
  );
  if (phase === 'error') return <View style={s.root}>{Head(tryout.title, onBack)}<Text style={s.center}>{err}</Text></View>;

  if (phase === 'intro') {
    const resume = tryout.status === 'in_progress';
    return (
      <View style={s.root}>{Head(tryout.title, onBack)}
        <ScrollView contentContainerStyle={{ padding: 20 }}>
          <View style={s.card}>
            <Text style={s.big}>{tryout.title}</Text>
            <Text style={s.sub}>{tryout.questionCount} soal • {tryout.durationMinutes} menit</Text>
            <Text style={s.rule}>• Dikerjakan <Text style={s.b}>sekali jalan</Text>, tidak bisa diulang.</Text>
            <Text style={s.rule}>• Waktu berjalan di server dan <Text style={s.b}>tetap berjalan</Text> walau aplikasi ditutup.</Text>
            <Text style={s.rule}>• Selama mengerjakan tidak ada penanda benar/salah. Kamu boleh mengganti jawaban dan menandai ragu-ragu.</Text>
            <Text style={s.rule}>• Jawabanmu tersimpan otomatis.</Text>
            <Text style={s.rule}>• Setelah dikumpulkan, kamu mendapat pembahasan dan laporan kemampuan per indikator.</Text>
            {resume && <Text style={s.warn}>Tryout ini sedang berjalan. Waktu tidak berhenti selama kamu pergi.</Text>}
            {!!err && <Text style={s.err}>{err}</Text>}
          </View>
          <Pressable style={s.btn} onPress={begin}><Text style={s.btnT}>{resume ? 'Lanjutkan tryout' : 'Mulai tryout'}</Text></Pressable>
        </ScrollView>
      </View>
    );
  }

  // ---------- ujian ----------
  const qs = ex.questions, q = qs[idx], a = ans[q.id] || {}, last = idx === qs.length - 1;
  const nDone = qs.filter((x) => isAnswered(x, ans[x.id])).length, nLeft = qs.length - nDone;
  const doubtOn = !!a.doubt, urgent = left <= 300;
  const choose = (k) => setAnswer(q.id, { sel: q.type === 'pg_kompleks' ? (Array.isArray(a.sel) && a.sel.includes(k) ? a.sel.filter((x) => x !== k) : [...(Array.isArray(a.sel) ? a.sel : []), k]) : k });
  const setStmt = (n, v) => { const base = Array.isArray(a.sel) ? [...a.sel] : q.statements.map(() => null); base[n] = base[n] === v ? null : v; setAnswer(q.id, { sel: base }); };

  return (
    <View style={s.root}>
      <View style={[s.head, { paddingTop: top + 10 }]}>
        <Pressable onPress={() => setModal('exit')} style={s.back}><Text style={s.backTxt}>‹</Text></Pressable>
        <Text style={s.title} numberOfLines={1}>{ex.title}</Text>
        <Text style={[s.timer, urgent && s.timerRed]}>{mmss(left)}</Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 220 }}>
        {saveWarn && <Text style={s.offline}>Jawaban belum tersimpan ke server (koneksi bermasalah). Tetap kerjakan, akan dicoba lagi otomatis.</Text>}
        <View style={s.bar}><View style={[s.fill, { width: `${((idx + 1) / qs.length) * 100}%` }]} /></View>
        <View style={s.countRow}>
          <Text style={s.count}>Soal {idx + 1} dari {qs.length}</Text>
          {doubtOn && <Text style={s.doubtTag}>⚑ Ragu-ragu</Text>}
        </View>
        <View style={s.card}><RichText text={q.text} size={18} weight="600" /><Pic uri={q.image} /></View>
        {q.type === 'pg_kompleks' && <Text style={s.chip}>Pilih semua jawaban yang benar</Text>}
        {q.type === 'benar_salah' && <Text style={s.chip}>Tentukan setiap pernyataan: Benar atau Salah</Text>}

        {q.type !== 'benar_salah' && KEYS.map((k) => {
          const picked = q.type === 'pg_kompleks' ? Array.isArray(a.sel) && a.sel.includes(k) : a.sel === k;
          return (
            <Pressable key={k} onPress={() => choose(k)} style={[s.opt, picked && s.optSel]}>
              <View style={[s.badge, q.type === 'pg_kompleks' && { borderRadius: 9 }, picked && { backgroundColor: C.pri }]}><Text style={[s.badgeT, picked && { color: '#fff' }]}>{picked && q.type === 'pg_kompleks' ? '✓' : k}</Text></View>
              <View style={{ flex: 1 }} pointerEvents="none"><RichText text={q.options[k]} size={16} /></View>
            </Pressable>
          );
        })}
        {q.type === 'benar_salah' && q.statements.map((st, n) => (
          <View key={n} style={s.stmt}>
            <RichText text={st.text} size={16} />
            <View style={s.tf}>
              {[[true, 'Benar'], [false, 'Salah']].map(([v, label]) => {
                const on = Array.isArray(a.sel) && a.sel[n] === v;
                return <Pressable key={label} onPress={() => setStmt(n, v)} style={[s.tfBtn, on && { backgroundColor: C.pri, borderColor: C.pri }]}><Text style={[s.tfT, on && { color: '#fff' }]}>{label}</Text></Pressable>;
              })}
            </View>
          </View>
        ))}
      </ScrollView>

      <View style={[s.foot, { paddingBottom: bottom + 12 }]}>
        <View style={s.nav}>
          <Pressable disabled={idx === 0} onPress={() => setIdx(idx - 1)} style={[s.navBtn, idx === 0 && { opacity: 0.35 }]}><Text style={s.navI}>‹</Text><Text style={s.navT}>Sebelumnya</Text></Pressable>
          <Pressable onPress={() => setAnswer(q.id, { doubt: !doubtOn })} style={[s.navBtn, doubtOn && s.navDoubt]}><Text style={s.navI}>⚑</Text><Text style={s.navT}>Ragu-ragu</Text></Pressable>
          <Pressable onPress={() => setModal('list')} style={s.navBtn}><Text style={s.navI}>▦</Text><Text style={s.navT}>Daftar soal</Text></Pressable>
          <Pressable onPress={last ? () => setModal('submit') : () => setIdx(idx + 1)} style={[s.navBtn, s.navNext]}>
            <Text style={[s.navI, { color: '#fff' }]}>{last ? '✓' : '›'}</Text><Text style={[s.navT, { color: '#fff' }]}>{last ? 'Selesai' : 'Berikutnya'}</Text>
          </Pressable>
        </View>
      </View>

      <Modal visible={modal === 'list'} transparent animationType="slide" onRequestClose={() => setModal(null)}>
        <View style={s.overlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setModal(null)} />
          <View style={[s.sheet, { paddingBottom: bottom + 16 }]}>
            <Text style={s.sheetT}>Daftar soal</Text>
            <ScrollView style={{ maxHeight: 300 }}>
              <View style={s.grid}>
                {qs.map((x, n) => {
                  const done = isAnswered(x, ans[x.id]);
                  return (
                    <Pressable key={x.id} onPress={() => { setIdx(n); setModal(null); }} style={[s.cell, done && s.cellDone, n === idx && s.cellNow]}>
                      <Text style={[s.cellT, n === idx && { color: '#fff' }]}>{n + 1}</Text>
                      {!!(ans[x.id] && ans[x.id].doubt) && <View style={s.dot} />}
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>
            <View style={s.legend}>
              <Text style={s.lg}><Text style={{ color: C.pri }}>●</Text> Sudah dijawab</Text><Text style={s.lg}><Text style={{ color: C.line }}>●</Text> Belum</Text><Text style={s.lg}><Text style={{ color: C.sun }}>●</Text> Ragu-ragu</Text>
            </View>
            <Pressable style={[s.btn, { marginTop: 14 }]} onPress={() => setModal('submit')}><Text style={s.btnT}>Kumpulkan tryout</Text></Pressable>
          </View>
        </View>
      </Modal>
      <Modal visible={modal === 'submit'} transparent animationType="fade" onRequestClose={() => setModal(null)}>
        <View style={[s.overlay, { justifyContent: 'center', padding: 24 }]}>
          <View style={s.dialog}>
            <Text style={s.sheetT}>Kumpulkan tryout?</Text>
            <Text style={s.dlg}>{nLeft > 0 ? `Masih ada ${nLeft} soal belum dijawab. ` : 'Semua soal sudah dijawab. '}Setelah dikumpulkan, jawaban tidak bisa diubah dan tryout tidak bisa diulang.</Text>
            <Pressable style={[s.btn, { marginTop: 14 }]} onPress={doSubmit}><Text style={s.btnT}>Ya, kumpulkan</Text></Pressable>
            <Pressable style={[s.btn, s.ghost, { marginTop: 10 }]} onPress={() => setModal(null)}><Text style={[s.btnT, { color: C.ink }]}>Kembali mengerjakan</Text></Pressable>
          </View>
        </View>
      </Modal>
      <Modal visible={modal === 'exit'} transparent animationType="fade" onRequestClose={() => setModal(null)}>
        <View style={[s.overlay, { justifyContent: 'center', padding: 24 }]}>
          <View style={s.dialog}>
            <Text style={s.sheetT}>Keluar dari tryout?</Text>
            <Text style={s.dlg}>Waktu tetap berjalan walau kamu keluar. Kamu bisa melanjutkan selama waktunya masih ada, dan jawabanmu sudah tersimpan.</Text>
            <Pressable style={[s.btn, { marginTop: 14 }]} onPress={() => setModal(null)}><Text style={s.btnT}>Lanjut mengerjakan</Text></Pressable>
            <Pressable style={[s.btn, s.ghost, { marginTop: 10 }]} onPress={async () => { await flush(); onBack(); }}><Text style={[s.btnT, { color: C.ink }]}>Keluar</Text></Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 8 },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', ...shadow },
  backTxt: { fontSize: 26, color: C.ink, marginTop: -3 }, title: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700', color: C.ink, marginHorizontal: 8 },
  timer: { minWidth: 64, textAlign: 'center', fontSize: 16, fontWeight: '800', color: C.ink, backgroundColor: C.card, paddingVertical: 8, borderRadius: 14, overflow: 'hidden' }, timerRed: { color: '#fff', backgroundColor: C.bad },
  center: { textAlign: 'center', color: C.sub, marginTop: 24, paddingHorizontal: 30, lineHeight: 22 },
  card: { backgroundColor: C.card, borderRadius: 20, padding: 18, marginBottom: 14, ...shadow },
  big: { fontSize: 22, fontWeight: '800', color: C.ink }, sub: { color: C.sub, marginTop: 4, marginBottom: 12 }, rule: { color: C.ink, fontSize: 15, lineHeight: 22, marginTop: 6 }, b: { fontWeight: '800' },
  warn: { marginTop: 14, backgroundColor: C.sunBg, color: '#8A5A00', padding: 10, borderRadius: 12, fontWeight: '700', overflow: 'hidden' }, err: { marginTop: 12, color: C.bad, fontWeight: '700' },
  offline: { backgroundColor: C.sunBg, color: '#8A5A00', padding: 10, borderRadius: 12, marginBottom: 12, fontSize: 13, overflow: 'hidden' },
  bar: { height: 8, borderRadius: 4, backgroundColor: C.line, overflow: 'hidden' }, fill: { height: 8, backgroundColor: C.pri, borderRadius: 4 },
  countRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8, marginBottom: 14 }, count: { color: C.sub, fontSize: 13 },
  doubtTag: { backgroundColor: C.sunBg, color: '#8A5A00', fontWeight: '700', fontSize: 12, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, overflow: 'hidden' },
  chip: { alignSelf: 'flex-start', backgroundColor: C.lav, color: C.pri, fontWeight: '700', fontSize: 13, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, overflow: 'hidden', marginBottom: 12 },
  opt: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: 16, padding: 14, marginBottom: 10, borderWidth: 2, borderColor: 'transparent', ...shadow }, optSel: { borderColor: C.pri, backgroundColor: C.lav },
  badge: { width: 32, height: 32, borderRadius: 16, backgroundColor: C.lav, alignItems: 'center', justifyContent: 'center' }, badgeT: { fontWeight: '800', color: C.pri },
  stmt: { backgroundColor: C.card, borderRadius: 16, padding: 14, marginBottom: 10, ...shadow }, tf: { flexDirection: 'row', gap: 10, marginTop: 10 },
  tfBtn: { flex: 1, paddingVertical: 10, borderRadius: 12, borderWidth: 2, borderColor: C.line, alignItems: 'center', backgroundColor: '#fff' }, tfT: { fontWeight: '700', color: C.ink },
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, backgroundColor: C.bg, borderTopWidth: 1, borderTopColor: C.line },
  nav: { flexDirection: 'row', gap: 8 }, navBtn: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 14, backgroundColor: '#fff', borderWidth: 1.5, borderColor: C.line },
  navNext: { backgroundColor: C.pri, borderColor: C.pri }, navDoubt: { backgroundColor: C.sunBg, borderColor: C.sun }, navI: { fontSize: 18, fontWeight: '700', color: C.ink, lineHeight: 22 }, navT: { fontSize: 11, fontWeight: '600', color: C.ink },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { backgroundColor: C.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20 }, sheetT: { fontSize: 18, fontWeight: '800', color: C.ink, marginBottom: 10 },
  dialog: { backgroundColor: '#fff', borderRadius: 24, padding: 22 }, dlg: { color: C.sub, lineHeight: 22 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cell: { width: 52, height: 52, borderRadius: 26, backgroundColor: '#fff', borderWidth: 2, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  cellDone: { backgroundColor: C.lav, borderColor: C.pri }, cellNow: { backgroundColor: C.dark, borderColor: C.dark }, cellT: { fontWeight: '800', color: C.ink },
  dot: { position: 'absolute', top: -2, right: -2, width: 14, height: 14, borderRadius: 7, backgroundColor: C.sun, borderWidth: 2, borderColor: C.bg },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 14 }, lg: { fontSize: 12, color: C.sub },
  btn: { backgroundColor: C.dark, borderRadius: 18, paddingVertical: 15, alignItems: 'center' }, btnT: { color: '#fff', fontWeight: '800', fontSize: 15 }, ghost: { backgroundColor: '#fff', borderWidth: 1.5, borderColor: C.line },
});
