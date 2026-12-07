import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { Body, Button, Card, Heading, Icon, IconButton, Notice, Page, s, theme } from '../../components/ui';
import { useStore } from '../../lib/store';
import { useBusiness } from '../../lib/business';
import { dueStatus, today } from '../../lib/model';
import { UpcomingFollowUps } from '../../components/UpcomingFollowUps';

export default function Home() {
  const { width } = useWindowDimensions();
  const isWide = width >= 1000;
  const { data } = useStore();
  const { business, schemaMissing } = useBusiness();
  const open = data.tasks.filter(t => !t.done);
  const upcoming = data.decisions.filter(d => d.status === 'active' && d.reviewDate).sort((a, b) => a.reviewDate.localeCompare(b.reviewDate));
  // Red with the overdue count, yellow when something is due within 3 days, green when all is well.
  // Only deadlines the owner set count: plan steps carry suggested pacing dates, not deadlines.
  const { overdue, soon } = dueStatus([...open.map(t => t.dueDate), ...upcoming.map(d => d.reviewDate)]);
  const badge = overdue ? theme.error : soon ? theme.gold : theme.teal;
  if (isWide) return <Page wide title="Claro" action={<IconButton name="account" label="Account" onPress={() => router.push('/account')} />}>
    <View style={[s.row, { gap: 10 }]}>
      <View style={{ backgroundColor: badge, width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' }}><Icon name={overdue ? 'calendar' : 'check'} color={soon ? theme.ink : theme.white} size={18} /></View>
      <Text style={s.label}>{overdue ? `${overdue} overdue` : soon ? `${soon} due soon` : 'All good for now'}</Text>
      <Text style={s.small}>{!overdue && !soon ? 'No deadlines need your attention today.' : 'Check your tasks and review dates below.'}</Text>
    </View>
    {!business?.plan && !schemaMissing && <View style={[s.card, s.soft, { padding: 28, gap: 14 }]}>
      <Text style={[s.small, { color: theme.teal }]}>START HERE</Text>
      <Text accessibilityRole="header" style={[s.heading, { fontSize: 28, lineHeight: 34 }]}>A clearer direction for your business.</Text>
      <Body>Tell Claro about your business and goals. Together, we’ll build a plan around what matters to you.</Body>
      <View style={{ alignSelf: 'flex-start', marginTop: 4 }}><Button icon="sparkles" label="Start planning with Claro" onPress={() => router.push(business ? '/onboarding/chat' : '/onboarding')} /></View>
    </View>}
    {schemaMissing && <Notice>Your business plan is unavailable right now. You can still work on your tasks.</Notice>}
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 24 }}>
      <View style={{ flex: 1.45, minWidth: 0, gap: 24 }}>
        <Card>
          <View style={s.between}><Heading>Your decisions to make</Heading><Text style={s.small}>{open.length} open</Text></View>
          <Body>{open.length ? 'Pick up where you left off, or start a new decision.' : 'Describe a decision and turn it into practical next steps.'}</Body>
          {open.slice(0, 3).map(t => <Pressable key={t.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/task/[id]', params: { id: t.id } })} style={[s.row, { paddingVertical: 16, borderTopWidth: 1, borderTopColor: theme.border }]}>
            <Icon name="tasks" size={20} /><Text style={[s.title, { flex: 1 }]}>{t.title}</Text><Icon name="arrow" size={18} />
          </Pressable>)}
          <View style={{ alignSelf: 'flex-start' }}><Button secondary={!business?.plan} icon="plus" label="Add task" onPress={() => router.push('/task/new')} /></View>
          {open.length > 3 && <Button secondary label="View all tasks" onPress={() => router.push('/tasks')} />}
        </Card>
        <Card><UpcomingFollowUps showEmpty /></Card>
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 24 }}>
        <Card>
          <Heading>Upcoming decisions</Heading>
          {upcoming.length ? upcoming.slice(0, 3).map(d => <Pressable key={d.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/decision/[id]', params: { id: d.id } })} style={[s.row, { paddingVertical: 10 }]}>
            <View style={{ backgroundColor: theme.soft, borderRadius: 12, padding: 10, minWidth: 48, alignItems: 'center' }}><Text style={s.small}>{new Date(d.reviewDate + 'T12:00:00').toLocaleDateString(undefined, { month: 'short' })}</Text><Heading>{d.reviewDate.slice(8)}</Heading></View>
            <View style={{ flex: 1, gap: 4 }}><Text style={s.label}>{d.title}</Text><Text style={s.small}>{d.reviewDate <= today() ? 'Ready for your review' : d.choice}</Text></View>
          </Pressable>) : <><Text style={s.label}>No reviews scheduled</Text><Body>Add a review date to a saved decision to revisit it here.</Body></>}
        </Card>
        {business?.plan && <Card>
          <Heading>{business.name}’s plan</Heading>
          {!!business.plan.summary && <Body>{business.plan.summary}</Body>}
          {business.plan.goals.map((goal, i) => <View key={i} style={[s.row, { alignItems: 'flex-start' }]}><Icon name="check" size={18} /><Text style={[s.body, { flex: 1 }]}>{goal}</Text></View>)}
          <Button secondary icon="sparkles" label="Revisit with Claro" onPress={() => router.push('/onboarding/chat')} />
        </Card>}
        <Card><Heading>What matters most</Heading><Body>Keep your decisions aligned with your business priorities.</Body><Button secondary icon="priorities" label="Review priorities" onPress={() => router.push('/priorities')} /></Card>
      </View>
    </View>
  </Page>;
  return <Page wide title="Claro" action={<IconButton name="account" label="Account" onPress={() => router.push('/account')} />}>
    <Card soft><View style={[s.row, { alignItems: 'flex-start' }]}>
      <View accessibilityLabel={overdue ? `${overdue} overdue` : soon ? `${soon} due soon` : 'Nothing due'} style={{ backgroundColor: badge, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }}>
        {overdue ? <Text style={{ color: 'white', fontSize: 18, fontWeight: '800' }}>{overdue}</Text> : <Icon name="check" color={soon ? theme.ink : 'white'} />}
      </View>
      <View style={{ flex: 1, gap: 6 }}>
        <Heading>{overdue ? `${overdue} overdue` : soon ? `${soon} due soon` : 'All good for now'}</Heading>

      </View>
    </View></Card>
    <View style={{ flexDirection: isWide ? 'row' : 'column', alignItems: 'stretch', gap: isWide ? 28 : 20 }}>
    <View style={{ flex: isWide ? 1 : undefined, minWidth: 0, gap: 20 }}>
    {schemaMissing ? <Notice>Business plans need one more Supabase step: run supabase/migrations/202611300001_business_profiles.sql in the SQL Editor.</Notice> : <Card>
      <View style={s.row}><Icon name="layers" /><View style={{ flex: 1 }}><Heading>{business?.plan ? `${business.name}’s plan` : 'Build your business plan'}</Heading></View></View>
      {business?.plan ? <>
        {business.plan.summary ? <Body>{business.plan.summary}</Body> : null}
        {business.plan.goals.map((g, i) => <View key={i} style={[s.row, { alignItems: 'flex-start' }]}><Icon name="check" size={18} /><Text style={[s.title, { flex: 1, fontSize: 15 }]}>{g}</Text></View>)}
      </> : null}
      <Button secondary icon="sparkles" label={business?.plan ? 'Revisit with Claro' : 'Start planning with Claro'} onPress={() => router.push(business ? '/onboarding/chat' : '/onboarding')} />
    </Card>}
    <View style={{ marginTop: 8 }}><Heading>Upcoming decisions</Heading></View>
    <Card>{upcoming.length ? upcoming.slice(0, 3).map((d, index) => <View key={d.id} style={{ gap: 16 }}>
      {index > 0 && <View style={s.divider} />}<Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/decision/[id]', params: { id: d.id } })} style={s.row}>
        <View style={{ backgroundColor: theme.soft, borderRadius: 14, padding: 10, minWidth: 52, alignItems: 'center' }}><Text style={s.small}>{new Date(`${d.reviewDate}T12:00:00`).toLocaleDateString(undefined, { month: 'short' }).toUpperCase()}</Text><Text style={[s.heading, { fontSize: 24 }]}>{d.reviewDate.slice(8)}</Text></View>
        <View style={{ flex: 1, gap: 4 }}><Text style={s.title}>{d.title}</Text><Body>{d.reviewDate <= today() ? 'Ready for your review' : d.choice}</Body></View><Icon name="arrow" size={18} />
      </Pressable></View>) : <Text style={s.title}>A little space to think ahead.</Text>}</Card>
    </View>
    <View style={{ flex: isWide ? 1 : undefined, minWidth: 0, gap: 20 }}>
    <View style={{ gap: 10, marginTop: 8 }}><Heading>{open.length ? 'One thing at a time.' : 'A next step, when you’re ready.'}</Heading>
      {open.slice(0, 2).map(t => <Pressable key={t.id} onPress={() => router.push({ pathname: '/task/[id]', params: { id: t.id } })} accessibilityRole="button"><Card><View style={s.between}><Text style={[s.title, { flex: 1 }]}>{t.title}</Text><Icon name="arrow" size={18} /></View></Card></Pressable>)}
      <Button icon="plus" label="Add task" onPress={() => router.push('/task/new')} /></View>
    <UpcomingFollowUps />
    </View>
    </View>
    <Pressable accessibilityRole="button" onPress={() => router.push('/priorities')} style={[s.row, { justifyContent: 'center', padding: 8 }]}><Icon name="priorities" size={18} /><Text style={[s.label, { color: theme.teal }]}>Make room for what matters</Text></Pressable>
  </Page>;
}
