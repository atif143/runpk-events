import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../lib/theme';
import { useStore } from '../../lib/store';

type IconProps = { color: unknown; size: number };
const FlagIcon = ({ color, size }: IconProps) => <Ionicons name="flag" color={color as string} size={size} />;
const GlobeIcon = ({ color, size }: IconProps) => <Ionicons name="globe" color={color as string} size={size} />;
const GiftIcon = ({ color, size }: IconProps) => <Ionicons name="gift" color={color as string} size={size} />;
const HeartIcon = ({ color, size }: IconProps) => <Ionicons name="heart" color={color as string} size={size} />;

export default function TabLayout() {
  const t = useTheme();
  const { favourites } = useStore();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: t.primary,
        tabBarInactiveTintColor: t.textMuted,
        tabBarStyle: { backgroundColor: t.card, borderTopColor: t.border },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Pakistan', tabBarIcon: FlagIcon }} />
      <Tabs.Screen name="virtual" options={{ title: 'Virtual', tabBarIcon: GlobeIcon }} />
      <Tabs.Screen name="free" options={{ title: 'Free Runs', tabBarIcon: GiftIcon }} />
      <Tabs.Screen
        name="saved"
        options={{ title: 'Saved', tabBarIcon: HeartIcon, tabBarBadge: favourites.length || undefined, tabBarBadgeStyle: { backgroundColor: '#E53950' } }}
      />
    </Tabs>
  );
}
