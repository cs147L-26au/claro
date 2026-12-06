import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Text, TextInput, View } from 'react-native';
import { askAboutPlan, type ChatMessage } from '../lib/ai';
import type { ReadyDecisionPlan } from '../lib/decision-plan';
import type { Factor } from '../lib/model';
import { Body, IconButton, Notice, s, theme } from './ui';

type Props = { plan: ReadyDecisionPlan; title: string; description: string; deadline: string; priorities: Factor[] };

export function PlanDiscussion({ plan, title, description, deadline, priorities }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => { request.current?.abort(); request.current = null; }, []);

  async function send() {
    if (!draft.trim() || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    Keyboard.dismiss();
    setBusy(true);
    setError('');
    const turns: ChatMessage[] = [...messages, { role: 'user', content: draft.trim() }];
    const context = JSON.stringify({
      title, description, deadline, priorities: priorities.map(({ name, weight }) => ({ name, weight })),
      recommendation: plan.recommendation.name, headline: plan.recommendation.headline, reason: plan.recommendation.reason,
      tradeoff: plan.recommendation.tradeoff, assumptions: plan.assumptions, scheduleReason: plan.scheduleReason,
      durationDays: plan.durationDays,
      days: plan.days.map(({ day, endDay, actions }) => ({ day, endDay, actions: actions.map(({ title, details, effort, waiting }) => ({ title, details, effort, waiting })) })),
    });
    const timer = setTimeout(() => controller.abort(), 40000);
    try {
      const reply = await askAboutPlan(context, turns, controller.signal);
      if (request.current === controller) {
        setMessages([...turns, { role: 'assistant', content: reply }]);
        setDraft('');
      }
    } catch (e) {
      if (request.current === controller) setError(controller.signal.aborted ? 'Claro took too long. Try sending again.' :
        e instanceof Error && !(e instanceof TypeError) ? e.message : 'Could not reach Claro. Try sending again.');
    } finally {
      clearTimeout(timer);
      if (request.current === controller) { request.current = null; setBusy(false); }
    }
  }

  const lastAnswer = messages[messages.length - 1];
  return <View style={{ gap: 8 }}>
    {lastAnswer && <View style={{ gap: 4 }} accessibilityLiveRegion="polite">
      <Text style={s.label}>{messages[messages.length - 2].content}</Text>
      <Body>{lastAnswer.content}</Body>
    </View>}
    <View style={s.row}>
      <TextInput accessibilityLabel="Ask about this plan"
        multiline value={draft} onChangeText={setDraft} maxLength={2000} editable={!busy}
        style={[s.input, { flex: 1, maxHeight: 110 }]} />
      {busy ? <ActivityIndicator accessibilityLabel="Waiting for Claro" color={theme.teal} /> :
        <IconButton name="arrow" label="Send question" disabled={!draft.trim()} onPress={send} />}
    </View>
    {error ? <Notice error>{error}</Notice> : null}
  </View>;
}
