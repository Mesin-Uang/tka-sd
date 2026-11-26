import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, Pressable, ActivityIndicator, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, shadow } from './theme';
import { fetchGuided, postGuidedAttempt } from './api';
import { RichText, Pic } from './RichText';
import { Expr } from './Expr';
import Keypad from './Keypad';
import { blanksOf, checkStep, allFilled, pressKey } from './guided';

// Satu soal isian: siswa mengisi sendiri, tanpa panduan langkah.
export default function IsianScreen({ exerciseId, position, total, onBack, onNext }) {
  const { top, bottom } = useSafeAreaInsets();
  const [ex, setEx] = useState(undefined);  // undefined = memuat, null = gagal
  const [vals, setVals] = useState({}), [sts, setSts] = useState({});
  const [tries, setTries] = useState(0), [state, setState] = useState('open'); // open | done | revealed
  const [msg, setMsg] = useState(''), [focus, setFocus] = useState(null);

  useEffect(() => {
    fetchGuided(exerciseId).then((e) => {
      setEx(e);
      if (e && e.steps.length) { const b = blanksOf(e.steps[0])[0]; if (b && b.pad !== 'text') setFocus(b.id); }
    });
  }, []);

  const Head = (
    <View style={[s.head, { paddingTop: top + 10 }]}>
      <Pressable onPress={onBack} style={s.back}><Text style={s.backTxt}>‹</Text></Pressable>
      <Text style={s.title} numberOfLines={1}>Soal Isian{total > 1 ? ` · ${position}/${total}` : ''}</Text>
      <View style={{ width: 40 }} />
    </View>
  );
  if (ex === undefined) return <View style={s.root}>{Head}<ActivityIndicator color={C.pri} style={{ marginTop: 60 }} /></View>;
  if (ex === null || !ex.steps.length) return <View style={s.root}>{Head}<Text style={s.empty}>Soal tidak bisa dimuat. Pastikan server menyala dan internet tersambung.</Text></View>;

  const step = ex.steps[0], max = ex.maxAttempts || 2, locked = state !== 'open';
  const focusBlank = focus && blanksOf(step).find((b) => b.id === focus);
  const clearMsg = () => setMsg('');

  const onKey = (k) => {
    if (!focusBlank) return;
    setVals((v) => ({ ...v, [focus]: pressKey(focusBlank, v[focus] || '', k) }));
    setSts((x) => ({ ...x, [focus]: undefined })); clearMsg();
  };
  const onText = (id, t) => { setVals((v) => ({ ...v, [id]: t })); setSts((x) => ({ ...x, [id]: undefined })); clearMsg(); };
  const onPress = (id) => { const b = blanksOf(step).find((x) => x.id === id); setFocus(b && b.pad === 'text' ? null : id); };

  const finishWith = (newState, n, fill) => {
    if (fill) { const v = {}, st = {}; blanksOf(step).forEach((b) => { v[b.id] = b.ans[0]; st[b.id] = 'ok'; }); setVals(v); setSts(st); }
    setState(newState); setFocus(null);
    postGuidedAttempt({ exerciseId, stepIndex: 0, firstTry: newState === 'done' && n === 1, attempts: n, revealed: newState === 'revealed' });
  };
  const check = () => {
    const r = checkStep(step, vals), n = tries + 1;
    setTries(n);
    if (r.ok) {
      const st = {}; blanksOf(step).forEach((b) => { st[b.id] = 'ok'; });
      setSts(st); setMsg('Benar!'); finishWith('done', n, false);
      return;
    }
    if (n >= max) { setMsg('Kesempatan habis. Ini jawaban yang benar.'); finishWith('revealed', n, true); return; }
    const st = {}; blanksOf(step).forEach((b) => { st[b.id] = r.wrong.includes(b.id) ? 'bad' : 'ok'; });
    setSts(st);
    setMsg((r.message || step.hint || 'Belum tepat, coba lagi.') + `  (sisa kesempatan: ${max - n})`);
  };

  return (
    <KeyboardAvoidingView style={s.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {Head}
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingBottom: focusBlank ? 360 : bottom + 40 }}>
        <View style={s.card}>
          <Text style={s.tag}>Soal</Text>
          <RichText text={ex.problemText || ex.title} size={18} weight="600" />
          <Pic uri={ex.problemImage} />
        </View>

        <View style={[s.card, state === 'done' && s.ok, state === 'revealed' && s.rev]}>
          <Text style={s.tag}>{state === 'revealed' ? 'Jawaban yang benar' : 'Jawabanmu'}</Text>
          <Expr cells={step.expr} vals={vals} sts={sts} locked={locked} focusId={focus} onPress={onPress} onText={onText} />
          {!!msg && <Text style={[s.msg, state === 'done' ? { color: C.ok } : state === 'revealed' ? { color: '#8A5A00' } : { color: C.bad }]}>{msg}</Text>}
          {state === 'open' && (
            <Pressable disabled={!allFilled(step, vals)} onPress={check} style={[s.btn, { marginTop: 12 }, !allFilled(step, vals) && { opacity: 0.4 }]}>
              <Text style={s.btnT}>Periksa</Text>
            </Pressable>
          )}
        </View>

        {locked && (
          <>
            <View style={[s.card, { backgroundColor: C.sunBg }]}>
              <Text style={[s.tag, { color: '#8A5A00' }]}>Pembahasan</Text>
              <RichText text={ex.explanation || 'Belum ada pembahasan.'} size={15} />
              <Pic uri={ex.explanationImage} />
            </View>
            {onNext
              ? <Pressable style={s.btn} onPress={onNext}><Text style={s.btnT}>Soal berikutnya</Text></Pressable>
              : <Pressable style={s.btn} onPress={onBack}><Text style={s.btnT}>Selesai</Text></Pressable>}
          </>
        )}
      </ScrollView>
      {focusBlank && state === 'open' && focusBlank.pad !== 'text' && <Keypad pad={focusBlank.pad} onKey={onKey} onClose={() => setFocus(null)} />}
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 8 },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', ...shadow },
  backTxt: { fontSize: 26, color: C.ink, marginTop: -3 }, title: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700', color: C.ink, marginHorizontal: 8 },
  empty: { textAlign: 'center', color: C.sub, marginTop: 60, paddingHorizontal: 30, lineHeight: 22 },
  card: { backgroundColor: C.card, borderRadius: 20, padding: 18, marginBottom: 14, borderWidth: 2, borderColor: 'transparent', ...shadow },
  ok: { borderColor: C.ok, backgroundColor: '#F6FCF9' }, rev: { borderColor: C.sun, backgroundColor: C.sunBg },
  tag: { color: C.pri, fontWeight: '800', fontSize: 12, marginBottom: 6 },
  msg: { marginTop: 8, fontWeight: '700', fontSize: 15, lineHeight: 21 },
  btn: { backgroundColor: C.dark, borderRadius: 18, paddingVertical: 14, paddingHorizontal: 22, alignItems: 'center' }, btnT: { color: '#fff', fontWeight: '800', fontSize: 15 },
});
