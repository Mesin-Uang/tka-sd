import React, { useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from './theme';
import Robot from './Robot';

const SLIDES = [
  { a: 'Selamat datang', b: 'di RoboSD', t: 'Latihan soal TKA SD/MI bersama teman belajar robot.' },
  { a: 'Jawab dulu,', b: 'baru cek', t: 'Pilih jawaban A–D, lalu lihat apakah kamu benar.' },
  { a: 'Pahami lewat', b: 'pembahasan', t: 'Setiap soal punya pembahasan langkah demi langkah.' },
];

export default function WelcomeScreen({ onDone }) {
  const { top, bottom } = useSafeAreaInsets();
  const [i, setI] = useState(0);
  const sl = SLIDES[i], last = i === SLIDES.length - 1;
  return (
    <View style={[s.root, { paddingTop: top + 12 }]}>
      <View style={s.segs}>{SLIDES.map((_, k) => <View key={k} style={[s.seg, k <= i && { backgroundColor: C.pri }]} />)}</View>
      <Text style={s.brand}>RoboSD</Text>
      <View style={s.stage}><Robot size={130} /><View style={s.shadow} /></View>
      <View style={{ paddingHorizontal: 26 }}>
        <Text style={s.h}>{sl.a}</Text>
        <Text style={[s.h, s.hl]}>{sl.b}</Text>
        <Text style={s.p}>{sl.t}</Text>
      </View>
      <View style={[s.foot, { paddingBottom: bottom + 14 }]}>
        <Pressable style={s.skip} onPress={onDone}><Text style={s.skipT}>Lewati</Text></Pressable>
        <Pressable style={s.next} onPress={() => (last ? onDone() : setI(i + 1))}>
          <View style={s.knob}><Text style={{ color: '#fff', fontSize: 20, marginTop: -2 }}>›</Text></View>
          <Text style={s.nextT}>{last ? 'Mulai' : 'Lanjut'}</Text>
        </Pressable>
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.lav },
  segs: { flexDirection: 'row', gap: 6, paddingHorizontal: 16 }, seg: { flex: 1, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.7)' },
  brand: { textAlign: 'center', fontSize: 30, fontWeight: '900', color: C.pri, marginTop: 26 },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' }, shadow: { width: 150, height: 14, borderRadius: 7, backgroundColor: 'rgba(30,106,141,0.18)', marginTop: 14 },
  h: { fontSize: 34, fontWeight: '800', color: C.ink, lineHeight: 40 },
  hl: { color: '#fff', backgroundColor: C.pri, alignSelf: 'flex-start', paddingHorizontal: 8, overflow: 'hidden' },
  p: { color: C.sub, fontSize: 15, marginTop: 12, lineHeight: 22 },
  foot: { flexDirection: 'row', gap: 12, padding: 16, marginTop: 20, backgroundColor: '#fff', borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  skip: { flex: 1, height: 56, borderRadius: 28, borderWidth: 1.5, borderColor: C.line, alignItems: 'center', justifyContent: 'center' }, skipT: { fontWeight: '700', fontSize: 16, color: C.ink },
  next: { flex: 2, height: 56, borderRadius: 28, backgroundColor: C.lav, flexDirection: 'row', alignItems: 'center', paddingLeft: 6 },
  knob: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.pri, alignItems: 'center', justifyContent: 'center' }, nextT: { flex: 1, textAlign: 'center', fontWeight: '700', fontSize: 16, marginRight: 44 },
});
