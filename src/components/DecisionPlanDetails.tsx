import { PriorityChart } from './PriorityChart';
import { useState, type ReactNode } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import type { Factor } from '../lib/model';
import { dateWindowLabel, planDateWindow, planDayLabel } from '../lib/plan-timing';
import type { PlanResource, ReadyDecisionPlan } from '../lib/decision-plan';
import { Body, Button, Card, Heading, Icon, Notice, Sheet, s, theme } from './ui';
import { ChecklistStack } from './ChecklistStack';
import { ActionDetails } from './ActionDetails';

export function PlanResources({ resources }: { resources: PlanResource[] }) {
  const [error, setError] = useState('');
  return <View style={{ gap: 10 }}>
    {resources.map((resource, index) => {
      const address = resource.kind === 'link' ? resource.value : resource.kind === 'email'
        ? `mailto:${encodeURIComponent(resource.value)}` : resource.kind === 'phone' ? `tel:${resource.value.replace(/[^+\d]/g, '')}` : null;
      return <View key={`${index}-${resource.label}`} style={{ gap: 3 }}>
        <Text style={s.small}>{resource.label}</Text>
        {address ? <Pressable accessibilityRole="link" accessibilityLabel={`${resource.label}: ${resource.value}`}
          onPress={() => { setError(''); void Linking.openURL(address).catch(() => setError('Could not open this contact. Please try again.')); }} style={{ minHeight: 36, justifyContent: 'center' }}>
          <Text selectable style={[s.label, { color: theme.teal, textDecorationLine: 'underline' }]}>{resource.kind === 'link' ? 'Open link' : resource.value}</Text>
        </Pressable> : <Text selectable style={s.body}>{resource.value}</Text>}
      </View>;
    })}
    {error ? <Notice error>{error}</Notice> : null}
  </View>;
}

export function DecisionPlanDetails({ plan, startDate, priorities, controls }: {
  plan: ReadyDecisionPlan; startDate: string; priorities: Factor[]; controls?: ReactNode;
}) {
  const [stackOpen, setStackOpen] = useState(false);
  const [specsOpen, setSpecsOpen] = useState(false);
  const [error, setError] = useState('');
  const rec = plan.recommendation;
  const steps = plan.days.flatMap(day => day.actions.map((action, index) => ({ day, action, key: `${day.day}-${index}` })));
  const open = (url: string) => { setError(''); void Linking.openURL(url).catch(() => setError('Could not open this link. Please try again.')); };
  return <>
    <Card soft>
      <Text style={[s.label, { color: theme.teal }]}>Suggested next move</Text>
      <Text accessibilityRole="header" style={[s.title, { color: theme.teal, lineHeight: 24 }]}>{rec.name}</Text>
      {rec.headline !== rec.name && <Body>{rec.headline}</Body>}
      <Pressable accessibilityRole="button" onPress={() => setSpecsOpen(true)} style={{ minHeight: 44, justifyContent: 'center' }}>
        <Text style={[s.label, { color: theme.teal, textDecorationLine: 'underline' }]}>Details & sources</Text>
      </Pressable>
    </Card>
    {controls}
    {error ? <Notice error>{error}</Notice> : null}
    <Heading>Your next steps</Heading>
    <ChecklistStack title="Your next steps" showTitle={false} open={stackOpen} cards={steps.map(({ day, action, key }) => {
      const window = planDateWindow(day, startDate);
      return <View key={key} style={s.card}>
        {steps.length > 1 && <Pressable accessibilityRole="button" accessibilityLabel={`${stackOpen ? 'Fold' : 'Unfold'} next steps`}
          accessibilityState={{ expanded: stackOpen }} onPress={() => setStackOpen(value => !value)}
          style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, borderRadius: 22 }} />}
        <View pointerEvents="none" style={s.between}>
          <Text style={[s.small, { flex: 1, color: theme.teal, fontWeight: '600' }]}>{planDayLabel(day)} · {dateWindowLabel(window.start, window.end)}</Text>
          {steps.length > 1 && <Icon name={stackOpen ? 'close' : 'layers'} size={18} />}
        </View>
        <Text pointerEvents="none" style={s.title}>{action.title}</Text>
        <View pointerEvents="none" style={{ gap: 12 }}><ActionDetails action={action} /></View>
        <PlanResources resources={action.resources} />
      </View>;
    })} />
    <Sheet visible={specsOpen} title={rec.name} close={() => setSpecsOpen(false)}>
      <Body>{rec.reason}</Body>
      <Button secondary label="Learn more" icon="arrow" onPress={() => open(rec.website)} />
      <PlanResources resources={rec.contacts} />
      <Body>{plan.scheduleReason}</Body>
      {rec.specs.map((spec, index) => <View key={index} style={{ gap: 4 }}>
        <Text style={s.label}>{spec.label}</Text><Body>{spec.value}</Body>
        <Pressable accessibilityRole="link" onPress={() => open(spec.sourceUrl)} style={{ minHeight: 36, justifyContent: 'center' }}><Text style={[s.small, { color: theme.teal, textDecorationLine: 'underline' }]}>Source</Text></Pressable>
      </View>)}
      <Heading>Main trade-off</Heading><Body>{rec.tradeoff}</Body>
      {plan.assumptions.length > 0 && <><Heading>Before you commit</Heading>{plan.assumptions.map((item, index) => <Body key={index}>{item}</Body>)}</>}
      <Heading>Your priorities</Heading>
      <PriorityChart factors={priorities} compact />
      <Heading>Sources</Heading>
      {plan.sources.map(source => <Pressable key={source.url} accessibilityRole="link" onPress={() => open(source.url)} style={{ minHeight: 44, justifyContent: 'center' }}>
        <Text style={[s.body, { color: theme.teal, textDecorationLine: 'underline' }]}>{source.title}</Text>
      </Pressable>)}
      {error ? <Notice error>{error}</Notice> : null}
    </Sheet>
  </>;
}
