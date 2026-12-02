import { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, Chip, Field, Heading, Icon, Notice, Page, s } from '../../components/ui';
import { useBusiness } from '../../lib/business';

const industries = ['Café or restaurant', 'Retail shop', 'Services', 'Online store', 'Trades', 'Other'];
const stages = ['Just starting', 'Growing', 'Established'];

/** Step 1 of onboarding, right after sign-up: the business behind this account. */
export default function BusinessDetails() {
  const { business: existing, save } = useBusiness();
  const [ownerName, setOwnerName] = useState(existing?.ownerName ?? '');
  const [name, setName] = useState(existing?.name ?? '');
  const [industry, setIndustry] = useState(existing ? (industries.includes(existing.industry) ? existing.industry : existing.industry ? 'Other' : '') : '');
  const [otherIndustry, setOtherIndustry] = useState(existing && !industries.includes(existing.industry) ? existing.industry : '');
  const [stage, setStage] = useState(existing?.stage ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const chosenIndustry = industry === 'Other' ? otherIndustry.trim() : industry;

  async function next() {
    if (!name.trim()) { setError('Add your business name so Claro knows what we’re planning for.'); return; }
    setBusy(true); setError('');
    try {
      await save({ name: name.trim(), ownerName: ownerName.trim(), industry: chosenIndustry, stage,
        onboardedAt: existing?.onboardedAt ?? '', plan: existing?.plan ?? null });
      router.replace('/onboarding/chat');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save your business. Please try again.'); setBusy(false); }
  }

  return <Page title="Claro">
    <View style={{ gap: 6 }}><Heading>Tell us about your business</Heading>
      </View>
    <Card>
      <Field label="Your first name"  value={ownerName} onChangeText={setOwnerName} maxLength={60} autoComplete="given-name" textContentType="givenName" />
      <Field label="Business name"  value={name} onChangeText={v => { setName(v); setError(''); }} maxLength={80} autoComplete="organization" textContentType="organizationName" />
      <Text style={s.label}>What kind of business?</Text>
      <View style={s.wrap}>{industries.map(i => <Chip key={i} label={i} selected={industry === i} onPress={() => setIndustry(industry === i ? '' : i)} />)}</View>
      {industry === 'Other' && <Field label="Describe your business type"  value={otherIndustry} onChangeText={setOtherIndustry} maxLength={80} />}
      <Text style={s.label}>Where are you right now?</Text>
      <View style={s.wrap}>{stages.map(v => <Chip key={v} label={v} selected={stage === v} onPress={() => setStage(stage === v ? '' : v)} />)}</View>
    </Card>
    <Card soft><View style={s.row}><Icon name="sparkles" /><Text style={[s.title, { flex: 1 }]}>Next: plan together</Text></View>
      </Card>
    {error ? <Notice error>{error}</Notice> : null}
    <Button label="Continue to your plan" icon="arrow" busy={busy} onPress={next} />
  </Page>;
}
