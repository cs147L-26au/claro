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
