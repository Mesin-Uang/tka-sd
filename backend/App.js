import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, BackHandler, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { supabase } from './src/supabase';
import { fetchMe, fetchProgress, postAttempt } from './src/api';
import { C } from './src/theme';
import WelcomeScreen from './src/WelcomeScreen';
import AuthScreen from './src/AuthScreen';
import HomeScreen from './src/HomeScreen';
import SubjectScreen from './src/SubjectScreen';
import QuizScreen from './src/QuizScreen';
import ReportScreen from './src/ReportScreen';
import GuidedScreen from './src/GuidedScreen';
import IsianScreen from './src/IsianScreen';
import TryoutScreen from './src/TryoutScreen';

const ZERO = { answered: 0, correct: 0, finished: 0, todayCount: 0, week: [0, 0, 0, 0, 0, 0, 0] };

// Ubah daftar waktu jawaban (7 hari terakhir) dari server menjadi hitungan per hari (Min..Sab, waktu HP)
function toStats(p) {
  const now = new Date(), week = [0, 0, 0, 0, 0, 0, 0];
  const day0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  (p.recent || []).forEach((iso) => {
    const d = new Date(iso), ago = Math.round((day0 - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 864e5);
    if (ago >= 0 && ago < 7) week[(now.getDay() - ago + 7) % 7]++;
  });
  return { answered: p.answered, correct: p.correct, finished: p.finished, todayCount: week[now.getDay()], week };
}

export default function App() {
  const [screen, setScreen] = useState('boot'); // boot | welcome | auth | home | subject | quiz
  const [session, setSession] = useState(null);
  const [me, setMe] = useState(null);           // null = tamu
  const [subject, setSubject] = useState(null);
  const [curSet, setCurSet] = useState(null);
  const [curGuided, setCurGuided] = useState(null);
  const [curIsian, setCurIsian] = useState(null); // { list, index }
  const [curTryout, setCurTryout] = useState(null);
  const [stats, setStats] = useState(ZERO);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setScreen(data.session ? 'home' : 'welcome'); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  // Ambil profil + progres dari server (hanya jika sudah masuk)
  const refresh = useCallback(async () => {
    if (!session) { setMe(null); return; }
    const [m, p] = await Promise.all([fetchMe(), fetchProgress()]);
    if (m) setMe({ ...m, name: m.name || (m.email || '').split('@')[0] });
    if (p) setStats(toStats(p));
  }, [session]);
  useEffect(() => { if (screen === 'home') refresh(); }, [screen, session]);

  const onAnswer = (ok, q, sel) => {
    setStats((s) => ({ ...s, answered: s.answered + 1, correct: s.correct + (ok ? 1 : 0), todayCount: s.todayCount + 1 }));
    if (session) postAttempt(q, ok, sel);
  };
  const onDone = () => setStats((s) => ({ ...s, finished: s.finished + 1 }));
  const logout = async () => { await supabase.auth.signOut(); setMe(null); setStats(ZERO); setScreen('auth'); };

  // Tombol back Android: soal -> detail pelajaran -> beranda -> keluar
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (screen === 'quiz' || screen === 'guided' || screen === 'isian' || screen === 'tryout') { setScreen('subject'); return true; }
      if (screen === 'subject' || screen === 'report') { setScreen('home'); return true; }
      return false;
    });
    return () => sub.remove();
  }, [screen]);

  let view;
  if (screen === 'boot') view = <View style={{ flex: 1, backgroundColor: C.bg, justifyContent: 'center' }}><ActivityIndicator color={C.pri} size="large" /></View>;
  else if (screen === 'welcome') view = <WelcomeScreen onDone={() => setScreen('auth')} />;
  else if (screen === 'auth') view = <AuthScreen onDone={() => setScreen('home')} />;
  else if (screen === 'home') view = <HomeScreen stats={stats} me={me} onLogout={logout} onLogin={() => setScreen('auth')} onReport={() => setScreen(session ? 'report' : 'auth')} onOpen={(x) => { setSubject(x); setScreen('subject'); }} />;
  else if (screen === 'report') view = <ReportScreen onBack={() => setScreen('home')} />;
  else if (screen === 'subject') view = <SubjectScreen subject={subject} onBack={() => setScreen('home')} onStart={(st) => { setCurSet(st); setScreen('quiz'); }} onGuided={(g) => { setCurGuided(g); setScreen('guided'); }} onIsian={(list, index) => { setCurIsian({ list, index }); setScreen('isian'); }}
    loggedIn={!!session} onTryout={(t) => { if (!session) { setScreen('auth'); return; } setCurTryout(t); setScreen('tryout'); }} />;
  else if (screen === 'guided') view = <GuidedScreen exerciseId={curGuided.id} title={curGuided.title} onBack={() => setScreen('subject')} />;
  else if (screen === 'tryout') {
    view = <TryoutScreen key={curTryout.id} tryout={curTryout} onBack={() => setScreen('subject')}
      onOpenResource={(r) => { if (r.kind === 'isian') { setCurIsian({ list: [r], index: 0 }); setScreen('isian'); } else { setCurGuided(r); setScreen('guided'); } }} />;
  }
  else if (screen === 'isian') {
    const it = curIsian.list[curIsian.index];
    view = <IsianScreen key={it.id} exerciseId={it.id} position={curIsian.index + 1} total={curIsian.list.length} onBack={() => setScreen('subject')}
      onNext={curIsian.index + 1 < curIsian.list.length ? () => setCurIsian((c) => ({ ...c, index: c.index + 1 })) : null} />;
  }
  else view = <QuizScreen subject={subject} quizSet={curSet} onBack={() => setScreen('subject')} onAnswer={onAnswer} onDone={onDone} />;
  return <SafeAreaProvider><StatusBar style="dark" />{view}</SafeAreaProvider>;
}
