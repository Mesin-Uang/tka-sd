import React, { useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, Pressable, ActivityIndicator, Modal, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, shadow } from './theme';
import { fetchQuestions } from './api';
import { RichText, Pic } from './RichText';

const KEYS = ['A', 'B', 'C', 'D'];
const typeOf = (q) => q.type || 'pg';
// Pilihan awal tiap jenis soal: pg -> null, pg_kompleks -> [], benar_salah -> [null, null, null]
const initSel = (q) => (typeOf(q) === 'pg_kompleks' ? [] : typeOf(q) === 'benar_salah' ? [null, null, null] : null);
const ready = (q, sel) => (typeOf(q) === 'pg_kompleks' ? sel.length > 0 : typeOf(q) === 'benar_salah' ? sel.every((v) => v !== null) : sel !== null);
const isOk = (q, sel) => {
  if (typeOf(q) === 'pg_kompleks') { const a = q.answers || []; return sel.length === a.length && a.every((k) => sel.includes(k)); }
  if (typeOf(q) === 'benar_salah') return (q.statements || []).every((s, i) => sel[i] === s.value);
  return sel === q.answer;
};
const HINT = { pg_kompleks: 'Pilih semua jawaban yang benar', benar_salah: 'Tentukan setiap pernyataan: Benar atau Salah' };

export default function QuizScreen({ subject, quizSet, onBack, onAnswer, onDone }) {
  const { top, bottom } = useSafeAreaInsets();
  const [qs, setQs] = useState(null), [offline, setOffline] = useState(false), [locked, setLocked] = useState(false);
  const [i, setI] = useState(0);
  const [ans, setAns] = useState({});     // nomor soal -> { sel, checked }
  const [doubt, setDoubt] = useState({}); // nomor soal -> true (ragu-ragu)
  const [showEx, setShowEx] = useState(false), [listOpen, setListOpen] = useState(false), [done, setDone] = useState(false);
  const scroller = useRef(null), reported = useRef(false);

  useEffect(() => { fetchQuestions(quizSet.id, subject.id).then(({ items, offline, locked }) => { setQs(items); setOffline(offline); setLocked(!!locked); }); }, []);

  const Head = (
    <View style={[s.head, { paddingTop: top + 10 }]}>
      <Pressable onPress={onBack} style={s.back}><Text style={s.backTxt}>‹</Text></Pressable>
      <Text style={s.title} numberOfLines={1}>{subject.name} · {quizSet.title}</Text>
      <View style={{ width: 40 }} />
    </View>
  );
  if (!qs) return <View style={s.root}>{Head}<ActivityIndicator color={C.pri} style={{ marginTop: 60 }} /></View>;
  if (!qs.length) return <View style={s.root}>{Head}<Text style={s.empty}>{locked ? 'Set ini khusus Premium. Paket Premium akan segera hadir.' : 'Belum ada soal di set ini.'}</Text></View>;

  const stateOf = (n) => ans[n] || { sel: initSel(qs[n]), checked: false };
  const total = qs.length, openTotal = qs.filter((x) => !x.locked).length, lockedN = total - openTotal;
  const score = qs.reduce((c, q, n) => c + (stateOf(n).checked && isOk(q, stateOf(n).sel) ? 1 : 0), 0);
  const nChecked = qs.reduce((c, _, n) => c + (stateOf(n).checked ? 1 : 0), 0);
  const nDoubt = Object.values(doubt).filter(Boolean).length;

  const finish = () => {
    setListOpen(false);
    if (nChecked === openTotal && !reported.current) { reported.current = true; onDone && onDone(); }
    setDone(true);
  };

  if (done) {
    // Kelompokkan jawaban sesi ini per indikator kompetensi
    const byInd = {};
    qs.forEach((x, n) => {
      const st = stateOf(n);
      if (x.locked || !st.checked || !x.indicator) return;
      const e = byInd[x.indicator] || (byInd[x.indicator] = { ind: x.indicator, wrong: 0, nums: [] });
      if (!isOk(x, st.sel)) { e.wrong++; e.nums.push(n + 1); }
    });
    const all = Object.values(byInd), weak = all.filter((e) => e.wrong > 0).sort((a, b) => b.wrong - a.wrong), good = all.length - weak.length;
    return (
      <View style={s.root}>{Head}
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
          <View style={[s.card, { alignItems: 'center', padding: 30 }]}>
            <Text style={{ fontSize: 44 }}>🤖</Text>
            <Text style={s.big}>{score} / {openTotal} benar</Text>
            <Text style={{ color: C.sub, marginTop: 8, textAlign: 'center' }}>
              {openTotal - nChecked > 0 ? `${openTotal - nChecked} soal belum diperiksa. ` : ''}{lockedN > 0 ? `${lockedN} soal Premium terkunci. ` : ''}{nDoubt > 0 ? `${nDoubt} soal ditandai ragu-ragu.` : ''}
            </Text>
            <Pressable style={[s.btn, { marginTop: 22, alignSelf: 'stretch' }]} onPress={() => setDone(false)}><Text style={s.btnTxt}>Tinjau soal</Text></Pressable>
            <Pressable style={[s.btn, s.btnGhost, { marginTop: 10, alignSelf: 'stretch' }]} onPress={onBack}><Text style={[s.btnTxt, { color: C.ink }]}>Kembali</Text></Pressable>
          </View>
          {weak.length > 0 && (
            <View style={s.card}>
              <Text style={s.weakT}>Perlu diperkuat</Text>
              {weak.map((e) => (
                <View key={e.ind} style={s.weakRow}>
                  <Text style={s.weakInd}>{e.ind}</Text>
                  <Text style={s.weakSub}>Salah di soal no. {e.nums.join(', ')}</Text>
                </View>
              ))}
              {good > 0 && <Text style={s.goodNote}>{good} indikator lain sudah baik.</Text>}
            </View>
          )}
          {all.length > 0 && weak.length === 0 && <View style={s.card}><Text style={s.okT}>Semua indikator sudah baik 🎉</Text></View>}
        </ScrollView>
      </View>
    );
  }

  const q = qs[i], type = typeOf(q), cur = stateOf(i), sel = cur.sel, checked = cur.checked;
  const ok = checked && isOk(q, sel), last = i === total - 1;
  const update = (patch) => setAns((a) => ({ ...a, [i]: { ...stateOf(i), ...patch } }));
  const go = (n) => { setI(n); setShowEx(false); scroller.current && scroller.current.scrollTo({ y: 0, animated: false }); };
  const check = () => { update({ checked: true }); const good = isOk(q, sel); onAnswer && onAnswer(good, q, sel); };
  const choose = (k) => update({ sel: type === 'pg_kompleks' ? (sel.includes(k) ? sel.filter((x) => x !== k) : [...sel, k]) : k });
  const setStmt = (n, v) => update({ sel: sel.map((x, idx) => (idx === n ? v : x)) });
  const toggleDoubt = () => setDoubt((d) => ({ ...d, [i]: !d[i] }));
  const nCorrect = type === 'benar_salah' ? (q.statements || []).filter((st, n) => sel[n] === st.value).length : 0;

  let resultText = '';
  if (checked) {
    if (ok) resultText = type === 'benar_salah' ? 'Semua pernyataan benar!' : 'Jawabanmu benar!';
    else if (type === 'pg_kompleks') resultText = `Jawaban yang benar: ${(q.answers || []).join(', ')}`;
    else if (type === 'benar_salah') resultText = `${nCorrect} dari ${(q.statements || []).length} pernyataan benar`;
    else resultText = `Jawaban yang benar: ${q.answer}`;
  }
  const status = (n) => { if (qs[n].locked) return 'lock'; const st = stateOf(n); return st.checked ? (isOk(qs[n], st.sel) ? 'ok' : 'bad') : 'none'; };

  return (
    <View style={s.root}>
      {Head}
      <ScrollView ref={scroller} contentContainerStyle={{ padding: 20, paddingBottom: 230 }}>
        {offline && <Text style={s.offline}>Server tidak terhubung — memakai soal contoh.</Text>}
        <View style={s.bar}><View style={[s.barFill, { width: `${((i + 1) / total) * 100}%` }]} /></View>
        <View style={s.countRow}>
          <Text style={s.count}>Soal {i + 1} dari {total}</Text>
          {doubt[i] && <Text style={s.doubtTag}>⚑ Ragu-ragu</Text>}
        </View>

        {q.locked ? (
          <View style={[s.card, { alignItems: 'center', paddingVertical: 36 }]}>
            <Text style={{ fontSize: 44 }}>🔒</Text>
            <Text style={s.lockT}>Soal Premium</Text>
            <Text style={s.lockD}>Soal ini hanya tersedia untuk pengguna Premium. Paket Premium akan segera hadir.</Text>
          </View>
        ) : (
          <>
        <View style={s.card}>
          <RichText text={q.text} size={18} weight="600" />
          <Pic uri={q.image} />
        </View>
        {HINT[type] && <Text style={s.chip}>{HINT[type]}</Text>}

        {type !== 'benar_salah' && KEYS.map((k) => {
          const multi = type === 'pg_kompleks';
          const picked = multi ? sel.includes(k) : sel === k;
          const right = multi ? (q.answers || []).includes(k) : k === q.answer;
          const isAns = checked && right, wrong = checked && picked && !right;
          return (
            <Pressable key={k} disabled={checked} onPress={() => choose(k)} style={[s.opt, picked && s.optSel, isAns && s.optOk, wrong && s.optBad]}>
              <View style={[s.badge, multi && { borderRadius: 9 }, picked && { backgroundColor: C.pri }, isAns && { backgroundColor: C.ok }, wrong && { backgroundColor: C.bad }]}>
                <Text style={[s.badgeTxt, (picked || isAns || wrong) && { color: '#fff' }]}>{multi && picked && !checked ? '✓' : k}</Text>
              </View>
              <View style={{ flex: 1 }} pointerEvents="none"><RichText text={q.options[k]} size={16} /></View>
            </Pressable>
          );
        })}

        {type === 'benar_salah' && (q.statements || []).map((st, n) => {
          const good = checked && sel[n] === st.value;
          return (
            <View key={n} style={[s.stmt, checked && { borderColor: good ? C.ok : C.bad, backgroundColor: good ? C.okBg : C.badBg }]}>
              <RichText text={st.text} size={16} />
              <View style={s.tf}>
                {[[true, 'Benar'], [false, 'Salah']].map(([val, label]) => {
                  const picked = sel[n] === val, right = checked && st.value === val, wrong = checked && picked && st.value !== val;
                  return (
                    <Pressable key={label} disabled={checked} onPress={() => setStmt(n, val)}
                      style={[s.tfBtn, picked && { backgroundColor: C.pri, borderColor: C.pri }, right && { backgroundColor: C.ok, borderColor: C.ok }, wrong && { backgroundColor: C.bad, borderColor: C.bad }]}>
                      <Text style={[s.tfTxt, (picked || right) && { color: '#fff' }]}>{label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          );
        })}

        {checked && (
          <View style={[s.result, { backgroundColor: ok ? C.okBg : C.badBg }]}>
            <Text style={{ fontWeight: '700', color: ok ? C.ok : C.bad, fontSize: 16 }}>{resultText}</Text>
          </View>
        )}
        {checked && (
          <Pressable style={s.exBtn} onPress={() => setShowEx(!showEx)}>
            <Text style={s.exBtnTxt}>{showEx ? 'Sembunyikan pembahasan' : 'Lihat pembahasan'}</Text>
          </Pressable>
        )}
        {checked && showEx && (
          <View style={[s.card, { marginTop: 10, backgroundColor: C.sunBg }]}>
            <Text style={{ fontWeight: '700', color: '#8A5A00', marginBottom: 6 }}>Pembahasan</Text>
            <RichText text={q.explanation || 'Belum ada pembahasan.'} size={15} />
            <Pic uri={q.explanationImage} />
          </View>
        )}
          </>
        )}
      </ScrollView>

      <View style={[s.foot, { paddingBottom: bottom + 12 }]}>
        {!checked && !q.locked && (
          <Pressable disabled={!ready(q, sel)} onPress={check} style={[s.btn, { marginBottom: 10 }, !ready(q, sel) && { opacity: 0.4 }]}>
            <Text style={s.btnTxt}>Periksa jawaban</Text>
          </Pressable>
        )}
        <View style={s.nav}>
          <Pressable disabled={i === 0} onPress={() => go(i - 1)} style={[s.navBtn, i === 0 && { opacity: 0.35 }]}>
            <Text style={s.navIcon}>‹</Text><Text style={s.navTxt}>Sebelumnya</Text>
          </Pressable>
          <Pressable onPress={toggleDoubt} style={[s.navBtn, doubt[i] && s.navDoubt]}>
            <Text style={s.navIcon}>⚑</Text><Text style={s.navTxt}>Ragu-ragu</Text>
          </Pressable>
          <Pressable onPress={() => setListOpen(true)} style={s.navBtn}>
            <Text style={s.navIcon}>▦</Text><Text style={s.navTxt}>Daftar soal</Text>
          </Pressable>
          <Pressable onPress={last ? finish : () => go(i + 1)} style={[s.navBtn, s.navNext]}>
            <Text style={[s.navIcon, { color: '#fff' }]}>{last ? '✓' : '›'}</Text><Text style={[s.navTxt, { color: '#fff' }]}>{last ? 'Selesai' : 'Berikutnya'}</Text>
          </Pressable>
        </View>
      </View>

      <Modal visible={listOpen} transparent animationType="slide" onRequestClose={() => setListOpen(false)}>
        <View style={s.overlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setListOpen(false)} />
          <View style={[s.sheet, { paddingBottom: bottom + 16 }]}>
            <Text style={s.sheetT}>Daftar soal</Text>
            <ScrollView style={{ maxHeight: 300 }}>
              <View style={s.grid}>
                {qs.map((_, n) => {
                  const st = status(n);
                  return (
                    <Pressable key={n} onPress={() => { go(n); setListOpen(false); }}
                      style={[s.cell, st === 'ok' && { backgroundColor: C.okBg, borderColor: C.ok }, st === 'bad' && { backgroundColor: C.badBg, borderColor: C.bad }, st === 'lock' && { backgroundColor: '#ECECEC', borderColor: '#BDBDBD' }, n === i && s.cellNow]}>
                      <Text style={[s.cellTxt, n === i && { color: '#fff' }]}>{st === 'lock' ? '🔒' : n + 1}</Text>
                      {doubt[n] && <View style={s.dot} />}
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>
            <View style={s.legend}>
              <Text style={s.lg}><Text style={{ color: C.ok }}>●</Text> Benar</Text>
              <Text style={s.lg}><Text style={{ color: C.bad }}>●</Text> Salah</Text>
              <Text style={s.lg}><Text style={{ color: C.line }}>●</Text> Belum</Text>
              <Text style={s.lg}><Text style={{ color: C.sun }}>●</Text> Ragu-ragu</Text>
              {lockedN > 0 && <Text style={s.lg}>🔒 Premium</Text>}
            </View>
            <Pressable style={[s.btn, { marginTop: 14 }]} onPress={finish}><Text style={s.btnTxt}>Selesai & lihat skor</Text></Pressable>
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
  backTxt: { fontSize: 26, color: C.ink, marginTop: -3 }, title: { fontSize: 17, fontWeight: '700', color: C.ink },
  offline: { backgroundColor: C.sunBg, color: '#8A5A00', padding: 10, borderRadius: 12, marginBottom: 12, fontSize: 13 },
  bar: { height: 8, borderRadius: 4, backgroundColor: C.line, overflow: 'hidden' }, barFill: { height: 8, backgroundColor: C.pri, borderRadius: 4 },
  count: { color: C.sub, fontSize: 13, marginTop: 8, marginBottom: 14 },
  card: { backgroundColor: C.card, borderRadius: 20, padding: 18, marginBottom: 14, ...shadow },
  chip: { alignSelf: 'flex-start', backgroundColor: C.lav, color: C.pri, fontWeight: '700', fontSize: 13, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, overflow: 'hidden', marginBottom: 12 },
  opt: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: 16, padding: 14, marginBottom: 10, borderWidth: 2, borderColor: 'transparent', ...shadow },
  optSel: { borderColor: C.pri, backgroundColor: C.lav }, optOk: { borderColor: C.ok, backgroundColor: C.okBg }, optBad: { borderColor: C.bad, backgroundColor: C.badBg },
  badge: { width: 32, height: 32, borderRadius: 16, backgroundColor: C.lav, alignItems: 'center', justifyContent: 'center' },
  badgeTxt: { fontWeight: '800', color: C.pri },
  stmt: { backgroundColor: C.card, borderRadius: 16, padding: 14, marginBottom: 10, borderWidth: 2, borderColor: 'transparent', ...shadow },
  tf: { flexDirection: 'row', gap: 10, marginTop: 10 },
  tfBtn: { flex: 1, paddingVertical: 10, borderRadius: 12, borderWidth: 2, borderColor: C.line, alignItems: 'center', backgroundColor: '#fff' }, tfTxt: { fontWeight: '700', color: C.ink },
  result: { borderRadius: 14, padding: 14, marginTop: 4 },
  exBtn: { marginTop: 12, alignSelf: 'flex-start', backgroundColor: C.lav, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12 },
  exBtnTxt: { color: C.pri, fontWeight: '700' },
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, backgroundColor: C.bg, borderTopWidth: 1, borderTopColor: C.line },
  btn: { backgroundColor: C.dark, borderRadius: 24, paddingVertical: 18, alignItems: 'center' }, btnTxt: { color: '#fff', fontWeight: '800', fontSize: 16 },
  btnGhost: { backgroundColor: '#fff', borderWidth: 1.5, borderColor: C.line },
  countRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8, marginBottom: 14 },
  doubtTag: { backgroundColor: C.sunBg, color: '#8A5A00', fontWeight: '700', fontSize: 12, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, overflow: 'hidden' },
  nav: { flexDirection: 'row', gap: 8 },
  navBtn: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 14, backgroundColor: '#fff', borderWidth: 1.5, borderColor: C.line },
  navNext: { backgroundColor: C.pri, borderColor: C.pri }, navDoubt: { backgroundColor: C.sunBg, borderColor: C.sun },
  navIcon: { fontSize: 18, fontWeight: '700', color: C.ink, lineHeight: 22 }, navTxt: { fontSize: 11, fontWeight: '600', color: C.ink },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: { backgroundColor: C.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20 }, sheetT: { fontSize: 18, fontWeight: '800', color: C.ink, marginBottom: 14 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cell: { width: 52, height: 52, borderRadius: 26, backgroundColor: '#fff', borderWidth: 2, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  cellNow: { backgroundColor: C.dark, borderColor: C.dark }, cellTxt: { fontWeight: '800', color: C.ink },
  dot: { position: 'absolute', top: -2, right: -2, width: 14, height: 14, borderRadius: 7, backgroundColor: C.sun, borderWidth: 2, borderColor: C.bg },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 14 }, lg: { fontSize: 12, color: C.sub },
  lockT: { fontSize: 20, fontWeight: '800', color: C.ink, marginTop: 10 }, lockD: { color: C.sub, textAlign: 'center', marginTop: 8, lineHeight: 21 },
  weakT: { fontSize: 17, fontWeight: '800', color: C.ink, marginBottom: 6 },
  weakRow: { paddingVertical: 10, borderTopWidth: 1, borderTopColor: C.line }, weakInd: { fontSize: 15, fontWeight: '700', color: C.ink }, weakSub: { fontSize: 13, color: C.bad, marginTop: 3, fontWeight: '600' },
  goodNote: { marginTop: 10, color: C.sub, fontSize: 13 }, okT: { fontSize: 16, fontWeight: '800', color: C.ok, textAlign: 'center' },
  empty: { textAlign: 'center', color: C.sub, marginTop: 60 }, big: { fontSize: 28, fontWeight: '800', color: C.ink, marginTop: 10 },
});
