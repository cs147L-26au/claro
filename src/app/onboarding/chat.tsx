import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, ScrollViewInstance, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Redirect, router } from 'expo-router';
import { Brand, Button, Chip, Icon, IconButton, Notice, s, theme } from '../../components/ui';
import { PrioritySliders } from '../../components/PrioritySliders';
import { useStore } from '../../lib/store';
import { useBusiness } from '../../lib/business';
import type { BusinessProfile as Business } from '../../lib/business-data';
import { setImportance, uid } from '../../lib/model';
import { saveUniversalPriorities } from '../../lib/priorities';
import { onboardingTurn } from '../../lib/ai';
import { aboutReplies, greeting, guidedPlan, guidedQuestions, PlanDraft, Topic } from '../../lib/onboarding';

type Msg = { id: string; role: 'user' | 'assistant'; content: string; quickReplies?: string[]; topic?: Topic };

function answersFrom(messages: Msg[]) {
  const answers: Partial<Record<Topic, string>> = {};
  messages.forEach((m, i) => { const prev = messages[i - 1]; if (m.role === 'user' && prev?.topic && !answers[prev.topic]) answers[prev.topic] = m.content; });
  return answers;
}
function opening(business: Business): Msg[] {
  if (business.onboardedAt && business.plan) return [{ id: uid(), role: 'assistant', content: `Welcome back${business.ownerName ? `, ${business.ownerName}` : ''}. Here’s the plan we made for ${business.name}. What’s changed, or what would you like to rework? You can also edit it directly.`, quickReplies: ['Our goals have changed', 'Costs went up', 'Rebalance my priorities'] }];
  return [{ id: uid(), role: 'assistant', content: greeting(business), topic: 'about', quickReplies: aboutReplies(business) }];
}

export default function OnboardingChat() {
  const { data } = useStore();
  const { business, save, needsOnboarding } = useBusiness();
  // Captured once: finishing the chat sets onboardedAt, which must not flip this screen into revisit mode mid-save.
  const [revisit] = useState(() => !!business?.onboardedAt);
  const [finished, setFinished] = useState(false);
  const [messages, setMessages] = useState<Msg[]>(() => business ? opening(business) : []);
  const [plan, setPlan] = useState<PlanDraft | null>(() => business?.plan ? { summary: business.plan.summary, goals: business.plan.goals, factors: data.factors, reasons: {} } : null);
  const [planAfter, setPlanAfter] = useState(() => messages[0]?.id ?? '');
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<'ai' | 'guided'>('ai');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const requestId = useRef(0);
  const scroll = useRef<ScrollViewInstance>(null);
  useEffect(() => () => { requestId.current++; }, []);
  // The tabs only unlock once the saved profile reaches the route guard, so navigate after that, not before.
  useEffect(() => { if (finished && !needsOnboarding) router.replace('/'); }, [finished, needsOnboarding]);
  useEffect(() => { const t = setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 60); return () => clearTimeout(t); }, [messages.length, busy, error]);
  if (!business) return <Redirect href="/onboarding" />;
  const biz = business;

  function reply(content: string, extra: Partial<Msg> = {}): Msg { return { id: uid(), role: 'assistant', content, ...extra }; }
  function guidedTurn(history: Msg[]) {
    const answers = answersFrom(history);
    const next = guidedQuestions.find(q => !answers[q.topic]);
    if (next && !plan) { setMessages([...history, reply(next.ask, { topic: next.topic, quickReplies: next.quickReplies })]); return; }
    if (!plan) {
      const msg = reply('Here’s a first draft, built from your own words. Make it yours: reword or add goals, and slide the priorities until they feel right. Save when you’re happy.');
      setPlan(guidedPlan(biz, answers, data.factors)); setPlanAfter(msg.id); setMessages([...history, msg]); return;
    }
    setMessages([...history, reply('Noted. Without AI connected I can’t rewrite the draft for you, but you can edit any part of it directly, then save.')]);
  }
  async function aiTurn(history: Msg[]) {
    const request = ++requestId.current;
    setBusy(true); setError('');
    try {
      const base = plan?.factors ?? data.factors;
      const result = await onboardingTurn(biz, history.map(({ role, content }) => ({ role, content })), base, plan && { summary: plan.summary, goals: plan.goals.filter(g => g.trim()) });
      if (request !== requestId.current) return;
      const msg = reply(result.reply, { quickReplies: result.quickReplies });
      if (result.plan) {
        const weights = result.plan.factors;
        setPlan({ summary: result.plan.summary, goals: result.plan.goals,
          factors: base.map(f => ({ ...f, weight: weights.find(w => w.id === f.id)!.weight })),
          reasons: Object.fromEntries(weights.map(w => [w.id, w.reason])) });
        setPlanAfter(msg.id);
      }
      setMessages([...history, msg]);
    } catch (e) {
      if (request === requestId.current) setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
    } finally { if (request === requestId.current) setBusy(false); }
  }
  function send(text = input) {
    const content = text.trim();
    if (!content || busy) return;
    const history = [...messages, { id: uid(), role: 'user' as const, content }];
    setMessages(history); setInput(''); setError('');
    if (mode === 'guided') guidedTurn(history); else aiTurn(history);
  }
  function switchToGuided() { setMode('guided'); setError(''); guidedTurn(messages); }

  async function finish(withPlan: boolean) {
    const goals = plan?.goals.map(g => g.trim()).filter(Boolean) ?? [];
    if (withPlan && !goals.length) { setSaveError('Add at least one goal before saving your plan.'); return; }
    setSaving(true); setSaveError('');
    try {
      if (withPlan && plan) await saveUniversalPriorities(plan.factors);
      await save({ ...biz, onboardedAt: biz.onboardedAt || new Date().toISOString(),
        plan: withPlan && plan ? { summary: plan.summary.trim(), goals } : biz.plan });
      setFinished(true);
    } catch (e) { setSaveError(e instanceof Error ? e.message : 'Could not save your plan. Please try again.'); setSaving(false); }
  }

  const userAnswers = messages.filter(m => m.role === 'user').length;
  const last = messages[messages.length - 1];
  return <SafeAreaView style={s.safe} edges={['top', 'left', 'right', 'bottom']}>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[s.header, { paddingVertical: 12 }]}>
        <Brand />
        {revisit ? <IconButton name="close" label="Close without saving" onPress={() => router.canGoBack() ? router.back() : router.replace('/')} />
          : <Pressable accessibilityRole="button" onPress={() => finish(false)} disabled={saving} style={{ padding: 10 }}><Text style={[s.label, { color: theme.muted }]}>Finish later</Text></Pressable>}
      </View>
      <View style={c.progressWrap}>
        <Text style={s.small}>{plan ? 'Draft plan ready · edit it, then save' : `Getting to know ${biz.name}`}</Text>
        <View style={c.track}><View style={[c.fill, { width: `${plan ? 100 : Math.min(90, 10 + userAnswers * 20)}%` }]} /></View>
      </View>
      <ScrollView ref={scroll} contentContainerStyle={[s.page, { gap: 12 }]} keyboardShouldPersistTaps="handled">
        {messages.map(m => <React.Fragment key={m.id}>
          <View style={[c.bubble, m.role === 'user' ? c.user : c.bot]} accessibilityLabel={`${m.role === 'user' ? 'You' : 'Claro'}: ${m.content}`}>
            <Text style={[c.text, m.role === 'user' && { color: 'white' }]}>{m.content}</Text>
          </View>
          {plan && m.id === planAfter && <PlanCard plan={plan} onChange={p => { setPlan(p); setSaveError(''); }} />}
        </React.Fragment>)}
        {busy && <View style={[c.bubble, c.bot, s.row]}><ActivityIndicator color={theme.teal} /><Text style={c.text}>Claro is thinking…</Text></View>}
        {error ? <View style={{ gap: 10 }}><Notice error>{error}</Notice>
          <Button secondary label="Try again" onPress={() => aiTurn(messages)} />
          <Button secondary label="Continue with guided questions" onPress={switchToGuided} /></View> : null}
        {!busy && !error && last?.role === 'assistant' && !!last.quickReplies?.length && <View style={s.wrap}>{last.quickReplies.map(q => <Chip key={q} label={q} onPress={() => send(q)} />)}</View>}
        {plan && <View style={{ gap: 10, marginTop: 8 }}>
          {saveError ? <Notice error>{saveError}</Notice> : null}
          <Button label={revisit ? 'Save updated plan' : 'Save our plan & continue'} icon="check" busy={saving} onPress={() => finish(true)} />
          <Text style={[s.small, { textAlign: 'center' }]}>Saving also sets your account’s priorities. You can change either any time.</Text>
        </View>}
      </ScrollView>
      <View style={c.composer}>
        <TextInput style={[s.input, { flex: 1, maxHeight: 120 }]} value={input} onChangeText={setInput} placeholder={plan ? 'Ask Claro to change something…' : 'Type your answer…'} placeholderTextColor="#858A81"
          multiline maxLength={1500} editable={!busy && !saving} accessibilityLabel="Your message" returnKeyType="send" submitBehavior="submit" onSubmitEditing={() => send()}
          onKeyPress={e => { const ev = e.nativeEvent as { key: string; shiftKey?: boolean }; if (Platform.OS === 'web' && ev.key === 'Enter' && !ev.shiftKey) { e.preventDefault(); send(); } }} />
        <Pressable accessibilityRole="button" accessibilityLabel="Send" disabled={!input.trim() || busy} onPress={() => send()} style={[c.send, (!input.trim() || busy) && { opacity: 0.4 }]}><Icon name="arrow" color="white" /></Pressable>
      </View>
      <Text style={[s.small, { textAlign: 'center', paddingHorizontal: 24, paddingBottom: 6 }]}>{mode === 'ai' ? 'Your chat replies are sent to Claro’s AI service. Your tasks and decisions aren’t sent.' : 'Guided mode: nothing leaves this device.'}</Text>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

function PlanCard({ plan, onChange }: { plan: PlanDraft; onChange: (plan: PlanDraft) => void }) {
  const [why, setWhy] = useState('');
  const explained = plan.factors.find(f => f.id === why);
  const setGoal = (i: number, value: string) => onChange({ ...plan, goals: plan.goals.map((g, j) => j === i ? value : g) });
  return <View style={[s.card, { gap: 14, borderColor: theme.teal }]}>
    <View style={s.row}><Icon name="layers" /><Text style={[s.heading, { flex: 1, fontSize: 19 }]}>Our draft plan</Text><Text style={s.small}>Tap to edit</Text></View>
    <View style={{ gap: 6 }}><Text style={s.label}>Direction</Text>
      <TextInput accessibilityLabel="Plan summary" multiline maxLength={1200} value={plan.summary} onChangeText={summary => onChange({ ...plan, summary })} style={[s.input, { minHeight: 72, textAlignVertical: 'top' }]} placeholder="Where is the business heading?" placeholderTextColor="#858A81" /></View>
    <View style={{ gap: 8 }}><Text style={s.label}>Goals</Text>
      {plan.goals.map((g, i) => <View key={i} style={s.row}>
        <TextInput accessibilityLabel={`Goal ${i + 1}`} value={g} maxLength={200} onChangeText={v => setGoal(i, v)} style={[s.input, { flex: 1, minHeight: 46, padding: 11 }]} placeholder="A goal in your words" placeholderTextColor="#858A81" />
        <IconButton name="close" label={`Remove goal ${i + 1}`} disabled={plan.goals.length <= 1} onPress={() => onChange({ ...plan, goals: plan.goals.filter((_, j) => j !== i) })} />
      </View>)}
      {plan.goals.length < 6 && <Pressable accessibilityRole="button" onPress={() => onChange({ ...plan, goals: [...plan.goals, ''] })} style={[s.row, { paddingVertical: 6 }]}><Icon name="plus" size={18} /><Text style={[s.label, { color: theme.teal }]}>Add a goal</Text></Pressable>}
    </View>
    <View style={{ gap: 8 }}><Text style={s.label}>What matters most when deciding</Text>
      <PrioritySliders title="Your priorities" factors={plan.factors} showLegend={false} onChange={(id, v) => onChange({ ...plan, factors: setImportance(plan.factors, id, v) })}
        onExplain={Object.keys(plan.reasons).length ? f => setWhy(why === f.id ? '' : f.id) : undefined} />
      {explained && plan.reasons[explained.id] ? <Notice>{explained.name}: {plan.reasons[explained.id]}</Notice> : null}
    </View>
  </View>;
}

const c = StyleSheet.create({
  progressWrap: { width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: 24, gap: 6, paddingBottom: 6 },
  track: { height: 4, borderRadius: 2, backgroundColor: theme.soft, overflow: 'hidden' }, fill: { height: 4, backgroundColor: theme.teal },
  bubble: { maxWidth: '86%', paddingHorizontal: 16, paddingVertical: 12, borderRadius: 20, gap: 10 },
  bot: { alignSelf: 'flex-start', backgroundColor: theme.soft, borderBottomLeftRadius: 6 },
  user: { alignSelf: 'flex-end', backgroundColor: theme.teal, borderBottomRightRadius: 6 },
  text: { fontSize: 15, lineHeight: 22, color: theme.ink },
  composer: { width: '100%', maxWidth: 600, alignSelf: 'center', flexDirection: 'row', alignItems: 'flex-end', gap: 10, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 6 },
  send: { width: 50, height: 50, borderRadius: 25, backgroundColor: theme.teal, alignItems: 'center', justifyContent: 'center' },
});
