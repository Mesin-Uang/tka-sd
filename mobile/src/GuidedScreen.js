import React, { useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, shadow } from './theme';
import { fetchGuided, postGuidedAttempt } from './api';
import { RichText, Pic } from './RichText';
import { Expr } from './Expr';
import Keypad from './Keypad';
import { blanksOf, checkStep, allFilled, pressKey } from './guided';

const MAX_TRY = 3; // setelah 3 kali salah, jawaban boleh dibuka

export default function GuidedScreen({ exerciseId, title, onBack }) {
  const { top, bottom } = useSafeAreaInsets();
  const [ex, setEx] = useState(undefined);   // undefined = memuat, null = gagal
  const [cur, setCur] = useState(0);         // langkah yang sedang dibuka
  const [vals, setVals] = useState({});      // { langkah: { idKotak: isi } }
  const [sts, setSts] = useState({});        // { langkah: { idKotak: 'ok' | 'bad' } }
  const [info, setInfo] = useState({});      // { langkah: { state: 'done' | 'revealed', attempts, msg } }
  const [focus, setFocus] = useState(null);  // { step, id }
  const scroller = useRef(null);

  useEffect(() => {
    fetchGuided(exerciseId).then((e) => {
      setEx(e);
      if (e && e.steps.length) { const b = blanksOf(e.steps[0])[0]; if (b) setFocus({ step: 0, id: b.id }); }
    });
  }, []);

  const Head = (
    <View style={[s.head, { paddingTop: top + 10 }]}>
      <Pressable onPress={onBack} style={s.back}><Text style={s.backTxt}>‹</Text></Pressable>
      <Text style={s.title} numberOfLines={1}>{title || (ex && ex.title) || 'Latihan Terpandu'}</Text>
      <View style={{ width: 40 }} />
    </View>
  );
  if (ex === undefined) return <View style={s.root}>{Head}<ActivityIndicator color={C.pri} style={{ marginTop: 60 }} /></View>;
  if (ex === null || !ex.steps.length) return <View style={s.root}>{Head}<Text style={s.empty}>Latihan tidak bisa dimuat. Pastikan server menyala dan internet tersambung.</Text></View>;

  const steps = ex.steps, total = steps.length;
  const finished = cur >= total;
  const stepState = (i) => (info[i] && info[i].state) || 'open';
  const attemptsOf = (i) => (info[i] && info[i].attempts) || 0;
  const firstTry = steps.filter((_, i) => stepState(i) === 'done' && attemptsOf(i) === 1).length;

  const goNext = (i) => {
    const next = i + 1;
    setCur(next);
    if (next < total) { const b = blanksOf(steps[next])[0]; setFocus(b ? { step: next, id: b.id } : null); } else setFocus(null);
    setTimeout(() => scroller.current && scroller.current.scrollToEnd && scroller.current.scrollToEnd({ animated: true }), 150);
  };
  const focusBlank = focus && blanksOf(steps[focus.step]).find((b) => b.id === focus.id);

  const onKey = (k) => {
    if (!focusBlank) return;
    const i = focus.step, old = (vals[i] || {})[focus.id] || '';
    setVals((v) => ({ ...v, [i]: { ...(v[i] || {}), [focus.id]: pressKey(focusBlank, old, k) } }));
    setSts((x) => ({ ...x, [i]: { ...(x[i] || {}), [focus.id]: undefined } }));
    setInfo((x) => ({ ...x, [i]: { ...(x[i] || {}), msg: '' } }));
  };
  const check = (i) => {
    const r = checkStep(steps[i], vals[i]), n = attemptsOf(i) + 1;
    const stMap = {};
    blanksOf(steps[i]).forEach((b) => { stMap[b.id] = r.wrong.includes(b.id) ? 'bad' : 'ok'; });
    setSts((x) => ({ ...x, [i]: stMap }));
    if (r.ok) {
      setInfo((x) => ({ ...x, [i]: { state: 'done', attempts: n, msg: steps[i].okMsg || '' } }));
      postGuidedAttempt({ exerciseId, stepIndex: i, firstTry: n === 1, attempts: n, revealed: false });
      goNext(i);
    } else {
      setInfo((x) => ({ ...x, [i]: { state: 'open', attempts: n, msg: r.message || steps[i].hint || 'Belum tepat, coba lagi.' } }));
    }
  };
  const reveal = (i) => {
    const fill = {}, stMap = {};
    blanksOf(steps[i]).forEach((b) => { fill[b.id] = b.ans[0]; stMap[b.id] = 'ok'; });
    setVals((v) => ({ ...v, [i]: fill }));
    setSts((x) => ({ ...x, [i]: stMap }));
    setInfo((x) => ({ ...x, [i]: { state: 'revealed', attempts: attemptsOf(i), msg: '' } }));
    postGuidedAttempt({ exerciseId, stepIndex: i, firstTry: false, attempts: attemptsOf(i), revealed: true });
    goNext(i);
  };

  return (
    <View style={s.root}>
      {Head}
      <ScrollView ref={scroller} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingBottom: focusBlank ? 360 : bottom + 40 }}>
        <View style={s.card}>
          <Text style={s.tag}>Soal</Text>
          <RichText text={ex.problemText || ex.title} size={18} weight="600" />
          <Pic uri={ex.problemImage} />
        </View>

        {steps.map((st, i) => {
          if (i > cur) return null;
          const state = stepState(i), locked = state !== 'open', msg = info[i] && info[i].msg;
          return (
            <View key={i} style={[s.step, state === 'done' && s.stepOk, state === 'revealed' && s.stepRev]}>
              <View style={s.stepHead}>
                <View style={[s.no, state === 'done' && { backgroundColor: C.ok }, state === 'revealed' && { backgroundColor: C.sun }]}><Text style={s.noT}>{state === 'done' ? '✓' : i + 1}</Text></View>
                <View style={{ flex: 1 }}>{st.instruction ? <RichText text={st.instruction} size={16} weight="600" /> : null}</View>
              </View>
              <Expr cells={st.expr} vals={vals[i]} sts={sts[i]} locked={locked} focusId={focus && focus.step === i ? focus.id : null}
                onPress={(id) => setFocus({ step: i, id })} />
              {!!msg && <Text style={[s.msg, state === 'done' ? { color: C.ok } : { color: C.bad }]}>{msg}</Text>}
              {state === 'revealed' && <Text style={s.revealed}>Jawaban dibuka</Text>}
              {state === 'open' && (
                <View style={s.actions}>
                  <Pressable disabled={!allFilled(st, vals[i])} onPress={() => check(i)} style={[s.btn, !allFilled(st, vals[i]) && { opacity: 0.4 }]}>
                    <Text style={s.btnT}>Periksa</Text>
                  </Pressable>
                  {attemptsOf(i) >= MAX_TRY && (
                    <Pressable onPress={() => reveal(i)} style={[s.btn, s.btnGhost]}><Text style={[s.btnT, { color: C.ink }]}>Lihat jawaban</Text></Pressable>
                  )}
                </View>
              )}
            </View>
          );
        })}

        {finished && (
          <View style={[s.card, { alignItems: 'center', padding: 28 }]}>
            <Text style={{ fontSize: 44 }}>🎉</Text>
            <Text style={s.big}>Latihan selesai!</Text>
            <Text style={s.sum}>Benar di percobaan pertama: {firstTry} dari {total} langkah</Text>
            <Pressable style={[s.btn, { marginTop: 18, alignSelf: 'stretch' }]} onPress={onBack}><Text style={s.btnT}>Kembali</Text></Pressable>
          </View>
        )}
      </ScrollView>
      {focusBlank && stepState(focus.step) === 'open' && <Keypad pad={focusBlank.pad} onKey={onKey} onClose={() => setFocus(null)} />}
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 8 },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', ...shadow },
  backTxt: { fontSize: 26, color: C.ink, marginTop: -3 }, title: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700', color: C.ink, marginHorizontal: 8 },
  empty: { textAlign: 'center', color: C.sub, marginTop: 60, paddingHorizontal: 30, lineHeight: 22 },
  card: { backgroundColor: C.card, borderRadius: 20, padding: 18, marginBottom: 14, ...shadow },
  tag: { color: C.pri, fontWeight: '800', fontSize: 12, marginBottom: 6 },
  step: { backgroundColor: C.card, borderRadius: 20, padding: 16, marginBottom: 14, borderWidth: 2, borderColor: 'transparent', ...shadow },
  stepOk: { borderColor: C.ok, backgroundColor: '#F6FCF9' }, stepRev: { borderColor: C.sun, backgroundColor: C.sunBg },
  stepHead: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', marginBottom: 6 },
  no: { width: 30, height: 30, borderRadius: 15, backgroundColor: C.pri, alignItems: 'center', justifyContent: 'center' }, noT: { color: '#fff', fontWeight: '800' },
  msg: { marginTop: 8, fontWeight: '700', fontSize: 15, lineHeight: 21 }, revealed: { marginTop: 8, color: '#8A5A00', fontWeight: '700' },
  actions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  btn: { backgroundColor: C.dark, borderRadius: 18, paddingVertical: 13, paddingHorizontal: 22, alignItems: 'center' }, btnT: { color: '#fff', fontWeight: '800', fontSize: 15 },
  btnGhost: { backgroundColor: '#fff', borderWidth: 1.5, borderColor: C.line },
  big: { fontSize: 24, fontWeight: '800', color: C.ink, marginTop: 8 }, sum: { color: C.sub, marginTop: 8, textAlign: 'center', fontSize: 15 },
});
