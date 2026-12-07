import { View, useWindowDimensions } from 'react-native';
import { Tabs } from 'expo-router';
import { Icon, IconName, theme } from '../../components/ui';

export default function TabLayout() {
  const { width } = useWindowDimensions();
  const desktop = width >= 1000;
  return <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: theme.teal, tabBarInactiveTintColor: theme.ink,
    tabBarPosition: desktop ? 'left' : 'bottom',
    tabBarStyle: desktop
      ? { width: 188, minWidth: 188, maxWidth: 188, backgroundColor: theme.bg, borderRightColor: theme.border, borderRightWidth: 1, paddingTop: 32, paddingHorizontal: 12 }
      : { backgroundColor: theme.bg, borderTopColor: theme.border, paddingTop: 8, height: 85, paddingBottom: 20 },
    tabBarLabelStyle: { fontSize: desktop ? 15 : 12, marginTop: desktop ? 0 : 3 },
    tabBarItemStyle: desktop ? { flex: 0, height: 56, marginBottom: 8, borderRadius: 16 } : { flex: 1 },
    tabBarLabelPosition: desktop ? 'beside-icon' : 'below-icon',
    tabBarActiveBackgroundColor: desktop ? theme.soft : undefined,
    tabBarHideOnKeyboard: true,
  }}>
    {([['index', 'Home', 'home'], ['tasks', 'Task', 'tasks'], ['priorities', 'Priorities', 'priorities'], ['calendar', 'Calendar', 'calendar']] as const).map(([name, title, icon]) =>
      <Tabs.Screen key={name} name={name} options={{ title, tabBarIcon: ({ color, focused }) => <View style={{ width: 46, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: focused ? theme.teal : 'transparent' }}><Icon name={icon as IconName} color={focused ? theme.white : typeof color === 'string' ? color : theme.ink} /></View> }} />)}
    <Tabs.Screen name="decisions" options={{ href: null }} />
  </Tabs>;
}
