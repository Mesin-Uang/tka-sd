import React, { useState } from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, shadow } from './theme';
import { RichText, Pic } from './RichText';

const level = (p) => (p >= 0.8 ? { t: 'Kuat', c: C.ok, bg: C.okBg } : p >= 0.6 ? { t: 'Cukup', c: '#8A5A00', bg: C.sunBg } : { t: 'Perlu latihan', c: C.bad, bg: C.badBg });
const dur = (s) => `${Math.floor(s / 60)} menit ${s % 60} detik`;

// Teks jawaban untuk pembahasan, per jenis soal
function lines(q, sel, correctKey) {
  const o = q.options || {};
  const pick = (k) => (k ? `${k}. ${o[k] || ''}` : 'Tidak dijawab');
  if (q.type === 'pg_kompleks') {
    const ks = correctKey ? q.answers || [] : Array.isArray(sel) ? sel : [];
    return ks.length ? ks.map(pick) : ['Tidak dijawab'];
  }
  if (q.type === 'benar_salah') {
    return (q.statements || []).map((st, i) => {
      const v = correctKey ? st.value : Array.isArray(sel) ? sel[i] : null;
      return `${st.text} — ${v === true ? 'Benar' : v === false ? 'Salah' : 'Tidak dijawab'}`;
    });
  }
  return [pick(correctKey ? q.answer : typeof sel === 'string' ? sel : '')];
}

export default function TryoutResult({ r, onBack, onOpenResource }) {
  const { top, bottom } = useSafeAreaInsets();
  const [open, setOpen] = useState({});
  const weak = r.indicators.filter((x) => !x.few && x.correct / x.total < 0.6 && x.name !== 'Tanpa indikator');
  return (
    <View style={s.root}>
      <View style={[s.head, { paddingTop: top + 10 }]}>
        <Pressable onPress={onBack} style={s.back}><Text style={s.backTxt}>‹</Text></Pressable>
        <Text style={s.title} numberOfLines={1}>Hasil · {r.title}</Text>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: bottom + 40 }}>
        <View style={[s.card, { alignItems: 'center' }]}>
          {r.timedOut && <Text style={s.timed}>Waktu habis — jawaban yang tersimpan dinilai otomatis</Text>}
          <Text style={s.score}>{r.score}</Text>
          <Text style={s.sub}>{r.correct} benar dari {r.total} soal</Text>
          <View style={s.chips}>
            <Text style={[s.chip, { color: C.bad, backgroundColor: C.badBg }]}>Salah {r.wrong}</Text>
            <Text style={[s.chip, { color: '#8A5A00', backgroundColor: C.sunBg }]}>Tidak dijawab {r.unanswered}</Text>
            <Text style={[s.chip, { color: C.pri, backgroundColor: C.lav }]}>Waktu {dur(r.spentSeconds)}</Text>
          </View>
          {r.doubtCorrect > 0 && <Text style={s.note}>{r.doubtCorrect} soal benar tetapi kamu ragu-ragu. Pemahamannya belum kokoh, sebaiknya diulang.</Text>}
          <Text style={s.rule}>Skor = persentase soal yang benar penuh. Ini hasil latihan tryout, bukan prediksi nilai TKA.</Text>
        </View>

        <Text style={s.section}>Kemampuan per indikator</Text>
        {weak.length > 0 && (
          <View style={[s.card, { backgroundColor: C.badBg }]}>
            <Text style={[s.h, { color: C.bad }]}>Perlu diperkuat</Text>
            {weak.map((x) => <Text key={x.name} style={s.row}>• {x.name}</Text>)}
          </View>
        )}
        {r.indicators.map((x) => {
          const p = x.correct / x.total, lv = level(p);
          return (
            <View key={x.name} style={s.card}>
              <View style={s.rowTop}>
                <Text style={s.ind}>{x.name}</Text>
                {x.few ? <Text style={[s.badge, { color: C.sub, backgroundColor: C.bg }]}>Perlu dipastikan lagi</Text> : <Text style={[s.badge, { color: lv.c, backgroundColor: lv.bg }]}>{lv.t}</Text>}
              </View>
              <View style={s.bar}><View style={[s.fill, { width: `${Math.max(p * 100, 4)}%`, backgroundColor: x.few ? C.sub : lv.c }]} /></View>
              <Text style={s.sub2}>Benar {x.correct} dari {x.total} soal{x.wrong ? ` • Salah ${x.wrong}` : ''}{x.unanswered ? ` • Tidak dijawab ${x.unanswered}` : ''}</Text>
              {x.few && <Text style={s.sub2}>Hanya {x.total} soal, jadi belum cukup untuk menyimpulkan.</Text>}
              {x.doubtCorrect > 0 && <Text style={[s.sub2, { color: '#8A5A00' }]}>{x.doubtCorrect} benar tetapi ragu-ragu</Text>}
              {x.correct < x.total && (x.resources || []).map((res) => (
                <Pressable key={res.id} onPress={() => onOpenResource && onOpenResource(res)} style={s.res}>
                  <Text style={s.resT}>{res.kind === 'isian' ? '✏️ Soal isian' : '🪜 Latihan terpandu'}: {res.title}</Text>
                </Pressable>
              ))}
            </View>
          );
        })}

        <Text style={s.section}>Pembahasan</Text>
        {r.review.map((q, i) => (
          <Pressable key={q.id} onPress={() => setOpen((o) => ({ ...o, [q.id]: !o[q.id] }))} style={s.card}>
            <View style={s.rowTop}>
              <Text style={[s.mark, { color: q.correct ? C.ok : q.answered ? C.bad : C.sub }]}>{q.correct ? '✓' : q.answered ? '✗' : '–'}</Text>
              <Text style={s.ind}>Soal {i + 1}{q.doubt ? ' • ragu-ragu' : ''}</Text>
              <Text style={s.sub2}>{open[q.id] ? 'Tutup' : 'Buka'}</Text>
            </View>
            {open[q.id] && (
              <View style={{ marginTop: 8 }}>
                <RichText text={q.text} size={16} weight="600" />
                <Pic uri={q.image} />
                <Text style={s.lbl}>Jawabanmu</Text>
                {lines(q, q.sel, false).map((l, k) => <RichText key={'a' + k} text={l} size={14} />)}
                <Text style={s.lbl}>Jawaban yang benar</Text>
                {lines(q, q.sel, true).map((l, k) => <RichText key={'b' + k} text={l} size={14} />)}
                <Text style={s.lbl}>Pembahasan</Text>
                <RichText text={q.explanation || 'Belum ada pembahasan.'} size={14} />
                <Pic uri={q.explanationImage} />
              </View>
            )}
          </Pressable>
        ))}
        <Pressable style={s.btn} onPress={onBack}><Text style={s.btnT}>Kembali</Text></Pressable>
      </ScrollView>
    </View>
  );
}
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 8 },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', ...shadow },
  backTxt: { fontSize: 26, color: C.ink, marginTop: -3 }, title: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700', color: C.ink, marginHorizontal: 8 },
  card: { backgroundColor: C.card, borderRadius: 20, padding: 16, marginBottom: 12, ...shadow },
  timed: { color: C.bad, fontWeight: '700', marginBottom: 6, textAlign: 'center' },
  score: { fontSize: 64, fontWeight: '800', color: C.ink, lineHeight: 72 }, sub: { color: C.sub, fontSize: 15 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center', marginTop: 12 },
  chip: { fontSize: 12, fontWeight: '800', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, overflow: 'hidden' },
  note: { marginTop: 12, color: '#8A5A00', textAlign: 'center', fontWeight: '600', lineHeight: 20 }, rule: { marginTop: 12, color: C.sub, fontSize: 12, textAlign: 'center', lineHeight: 18 },
  section: { fontSize: 18, fontWeight: '800', color: C.ink, marginTop: 14, marginBottom: 10 }, h: { fontSize: 16, fontWeight: '800', marginBottom: 6 }, row: { marginTop: 4, fontSize: 15, color: C.ink },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 10 }, ind: { flex: 1, fontSize: 15, fontWeight: '700', color: C.ink },
  badge: { fontSize: 11, fontWeight: '800', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 9, overflow: 'hidden' },
  bar: { height: 8, borderRadius: 4, backgroundColor: C.line, overflow: 'hidden', marginTop: 10 }, fill: { height: 8, borderRadius: 4 },
  sub2: { marginTop: 6, color: C.sub, fontSize: 13 },
  res: { marginTop: 10, backgroundColor: C.lav, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 }, resT: { color: C.pri, fontWeight: '700' },
  mark: { fontSize: 20, fontWeight: '800', width: 22, textAlign: 'center' }, lbl: { marginTop: 10, marginBottom: 2, fontSize: 12, fontWeight: '800', color: C.pri },
  btn: { backgroundColor: C.dark, borderRadius: 18, paddingVertical: 15, alignItems: 'center', marginTop: 8 }, btnT: { color: '#fff', fontWeight: '800', fontSize: 15 },
});
