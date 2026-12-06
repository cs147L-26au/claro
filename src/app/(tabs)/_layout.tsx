import { View, useWindowDimensions } from 'react-native';
import { Tabs } from 'expo-router';
import { Icon, IconName, theme } from '../../components/ui';

export default function TabLayout() {
  const { width } = useWindowDimensions();
  return <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: theme.teal, tabBarInactiveTintColor: theme.ink,
    tabBarStyle: { backgroundColor: theme.bg, borderTopColor: theme.border, paddingTop: 8, height: 85, paddingBottom: 20, paddingHorizontal: Math.max(0, (width - 960) / 2) },
    tabBarLabelStyle: { fontSize: 12, marginTop: 3 }, tabBarItemStyle: { flex: 1 }, tabBarLabelPosition: 'below-icon',
    tabBarHideOnKeyboard: true,
  }}>
    {([['index', 'Home', 'home'], ['tasks', 'Task', 'tasks'], ['priorities', 'Priorities', 'priorities'], ['calendar', 'Calendar', 'calendar']] as const).map(([name, title, icon]) =>
      <Tabs.Screen key={name} name={name} options={{ title, tabBarIcon: ({ color, focused }) => <View style={{ width: 46, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: focused ? theme.teal : 'transparent' }}><Icon name={icon as IconName} color={focused ? theme.white : typeof color === 'string' ? color : theme.ink} /></View> }} />)}
    <Tabs.Screen name="decisions" options={{ href: null }} />
  </Tabs>;
}
