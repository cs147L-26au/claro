import { Text } from 'react-native';
import type { PlanAction } from '../lib/decision-plan';
import { Body, s, theme } from './ui';

export function ActionDetails({ action }: { action: PlanAction }) {
  return <>
    {action.effort ? <Text style={[s.small, { color: theme.teal }]}>Estimated effort · {action.effort}</Text> : null}
    <Body>{action.details}</Body>
    {action.waiting ? <Body>{action.waiting}</Body> : null}
  </>;
}
