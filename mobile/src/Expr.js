import React from 'react';
import { View, Text, TextInput, Pressable, StyleSheet } from 'react-native';
import { C } from './theme';

function Blank({ c, value, state, focused, locked, onPress, onText }) {
  const w = Math.min(150, 34 + 17 * Math.max(1, c.max || 1));
  const border = state === 'ok' ? C.ok : state === 'bad' ? C.bad : focused ? C.pri : '#C9D6E0';
  const bg = state === 'ok' ? C.okBg : state === 'bad' ? C.badBg : focused ? C.lav : '#fff';
  if (c.pad === 'text') { // jawaban berupa kata: keyboard biasa
    return (
      <TextInput value={value} editable={!locked} maxLength={c.max || 40} placeholder="Ketik jawaban" autoCapitalize="none" autoCorrect={false} spellCheck={false}
        onFocus={onPress} onChangeText={onText}
        style={[s.blank, s.textBox, { minWidth: Math.min(240, 80 + 14 * (c.max || 8)), borderColor: border, backgroundColor: bg }]} />
    );
  }
  return (
    <Pressable disabled={locked} onPress={onPress} style={[s.blank, { minWidth: w, borderColor: border, backgroundColor: bg }]}>
      <Text style={s.blankT}>{value}</Text>
    </Pressable>
  );
}
function Frac({ n, d }) {
  return (
    <View style={s.frac}>
      <View style={s.row}>{n}</View>
      <View style={s.line} />
      <View style={s.row}>{d}</View>
    </View>
  );
}
function cell(c, ctx, key) {
  switch (c.t) {
    case 'num': return <Text key={key} style={s.num}>{c.v}</Text>;
    case 'op': return <Text key={key} style={s.op}>{c.v}</Text>;
    case 'text': return <Text key={key} style={s.txt}>{c.v}</Text>;
    case 'blank':
      return <Blank key={key} c={c} value={(ctx.vals || {})[c.id] || ''} state={(ctx.sts || {})[c.id]} focused={ctx.focusId === c.id} locked={ctx.locked} onPress={() => ctx.onPress && ctx.onPress(c.id)} onText={(t) => ctx.onText && ctx.onText(c.id, t)} />;
    case 'frac': return <Frac key={key} n={list(c.n, ctx, key + 'n')} d={list(c.d, ctx, key + 'd')} />;
    case 'mixed':
      return (
        <View key={key} style={s.mixed}>
          <View style={s.row}>{list(c.w, ctx, key + 'w')}</View>
          <Frac n={list(c.n, ctx, key + 'n')} d={list(c.d, ctx, key + 'd')} />
        </View>
      );
    default: return null;
  }
}
const list = (cells, ctx, key) => (cells || []).map((c, i) => cell(c, ctx, key + i));

// Satu baris ekspresi: angka, operator, pecahan, pecahan campuran, dan kotak isian
export function Expr({ cells, vals, sts, focusId, locked, onPress, onText }) {
  return <View style={s.expr}>{list(cells, { vals, sts, focusId, locked, onPress, onText }, 'e')}</View>;
}
const s = StyleSheet.create({
  expr: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, paddingVertical: 8 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  num: { fontSize: 26, fontWeight: '700', color: C.ink }, op: { fontSize: 26, fontWeight: '700', color: C.sub, marginHorizontal: 2 }, txt: { fontSize: 18, color: C.sub },
  frac: { alignItems: 'stretch' }, line: { height: 3, borderRadius: 2, backgroundColor: C.ink, marginVertical: 6 },
  mixed: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  blank: { height: 48, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  textBox: { paddingHorizontal: 14, fontSize: 20, fontWeight: '700', color: C.ink, textAlign: 'center' },
  blankT: { fontSize: 24, fontWeight: '800', color: C.ink },
});
