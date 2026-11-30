import { useState } from 'react';
import { Alert, Image, Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, Stack } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../../lib/store';
import { countdown, daysUntil, feeText, formatDate, hostOf, shipInfo, timeAgo, whenText } from '../../lib/format';
import { radius, space, useTheme } from '../../lib/theme';

const PERK_ICON: Record<string, keyof typeof Ionicons.glyphMap> = {
  medal: 'medal-outline',
  't-shirt': 'shirt-outline',
  gifts: 'gift-outline',
  certificate: 'ribbon-outline',
  bib: 'pricetag-outline',
  refreshments: 'cafe-outline',
  'chip timing': 'timer-outline',
};

export default function EventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { byId, favourites, toggleFavourite, reminders, toggleReminder } = useStore();
  const [busy, setBusy] = useState(false);
  const e = byId(String(id));

  if (!e) {
    return (
      <View style={[s.missing, { backgroundColor: t.bg }]}>
        <Stack.Screen options={{ headerTintColor: t.text }} />
        <Ionicons name="alert-circle-outline" size={40} color={t.textMuted} />
        <Text style={{ color: t.textMuted, marginTop: 8 }}>This event is no longer listed.</Text>
      </View>
    );
  }

  const fav = favourites.includes(e.id);
  const reminded = !!reminders[e.id];
  const virtual = e.mode === 'virtual';
  const deadlineDays = daysUntil(e.deadline);

  const open = (url: string) => WebBrowser.openBrowserAsync(url).catch(() => {});
  const onRemind = async () => {
    if (Platform.OS === 'web') return Alert.alert('Reminders work in the phone app');
    setBusy(true);
    try {
      const on = await toggleReminder(e);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      Alert.alert(
        on ? 'Reminders set' : 'Reminders removed',
        on ? 'You will get a notification a week before, the evening before race day, and 2 days before registration closes (when known).' : undefined,
      );
    } catch (err: any) {
      Alert.alert('Could not set reminder', err?.message ?? String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 110 }}>
        <View style={[s.hero, { backgroundColor: virtual ? '#8A5A00' : t.primaryDark, paddingTop: insets.top + 56 }]}>
          {e.image && !/og_image|og-sunday/.test(e.image) && <Image source={{ uri: e.image }} style={StyleSheet.absoluteFill} resizeMode="cover" blurRadius={1} />}
          <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.45)' }]} />
          <View style={s.heroBadges}>
            <View style={s.pill}>
              <Ionicons name={virtual ? 'globe-outline' : 'location-outline'} size={12} color="#fff" />
              <Text style={s.pillText}>{virtual ? 'Virtual' : e.city}</Text>
            </View>
            {e.isFree && (
              <View style={[s.pill, { backgroundColor: t.primary }]}>
                <Text style={s.pillText}>FREE</Text>
              </View>
            )}
            {e.status !== 'scheduled' && (
              <View style={[s.pill, { backgroundColor: t.danger }]}>
                <Text style={s.pillText}>{e.status.toUpperCase()}</Text>
              </View>
            )}
          </View>
          <Text style={s.heroTitle}>{e.name}</Text>
          <Text style={s.heroSub}>
            {whenText(e)}
            {!virtual && countdown(e.startDate) ? `  ·  ${countdown(e.startDate)}` : ''}
          </Text>
        </View>

        <View style={s.content}>
          <View style={[s.grid, { backgroundColor: t.card, borderColor: t.border }]}>
            <Info icon="calendar-outline" label={virtual ? 'Window' : 'Race day'} value={whenText(e)} />
            <Info
              icon="location-outline"
              label="Where"
              value={virtual ? 'Anywhere (virtual)' : e.venue && !e.venue.includes(e.city) ? `${e.venue}, ${e.city}` : e.city}
            />
            <Info icon="walk-outline" label="Distances" value={e.distances.join(' · ') || 'See event page'} />
            <Info icon="cash-outline" label="Entry fee" value={e.fee ? feeText(e.fee) : 'See event page'} highlight={e.isFree} />
            <Info
              icon="time-outline"
              label="Registration closes"
              value={e.deadline ? `${formatDate(e.deadline)}${deadlineDays !== null && deadlineDays >= 0 ? ` (${deadlineDays} days)` : ''}` : 'Not stated, check event page'}
            />
            <Info
              icon="medal-outline"
              label="Finisher medal"
              value={e.medal ? (virtual ? 'Yes, posted to you' : 'Yes') : 'Not stated on event page'}
              highlight={!!e.medal}
              last={!virtual}
            />
            {virtual && (
              <Info
                icon="airplane-outline"
                label="Medal delivery to Pakistan"
                value={shipInfo(e.shipsToPakistan)?.long ?? 'Not stated'}
                highlight={e.shipsToPakistan === 'yes'}
                danger={e.shipsToPakistan === 'no'}
                note={e.shippingNote ? `"${e.shippingNote}"` : undefined}
                last
              />
            )}
          </View>

          {e.perks.length > 0 && (
            <>
              <Text style={[s.h2, { color: t.text }]}>What you get</Text>
              <View style={s.perks}>
                {e.perks.map((p) => (
                  <View key={p} style={[s.perk, { backgroundColor: t.card, borderColor: t.border }]}>
                    <Ionicons name={PERK_ICON[p] ?? 'checkmark-circle-outline'} size={16} color={t.primary} />
                    <Text style={[s.perkText, { color: t.text }]}>{p[0].toUpperCase() + p.slice(1)}</Text>
                  </View>
                ))}
              </View>
            </>
          )}

          {virtual && e.isFree && (
            <View style={[s.note, { backgroundColor: t.primarySoft }]}>
              <Ionicons name="information-circle-outline" size={16} color={t.primary} />
              <Text style={[s.noteText, { color: t.text }]}>Entry is free. Some organisers charge for the medal or its shipping, so check the event page.</Text>
            </View>
          )}

          {virtual && e.shipsToPakistan !== 'yes' && (
            <View style={[s.note, { backgroundColor: e.shipsToPakistan === 'no' ? t.dangerSoft : t.accentSoft }]}>
              <Ionicons name="airplane-outline" size={16} color={e.shipsToPakistan === 'no' ? t.danger : t.accent} />
              <Text style={[s.noteText, { color: t.text }]}>
                {e.shipsToPakistan === 'no'
                  ? 'This organiser does not post medals to Pakistan, so you would not receive one.'
                  : 'Confirm with the organiser that they post medals to Pakistan before you pay.'}
              </Text>
            </View>
          )}

          {e.description && (
            <>
              <Text style={[s.h2, { color: t.text }]}>About</Text>
              <Text style={[s.body, { color: t.textMuted }]}>{e.description}</Text>
            </>
          )}

          {e.organizer && (
            <Text style={[s.small, { color: t.textMuted }]}>
              Organiser: <Text style={{ color: t.text }}>{e.organizer}</Text>
            </Text>
          )}

          <Text style={[s.h2, { color: t.text }]}>Sources</Text>
          {e.sources.map((src) => (
            <Pressable key={src.url} onPress={() => open(src.url)} style={s.srcRow}>
              <Ionicons name="link-outline" size={15} color={t.primary} />
              <Text style={[s.src, { color: t.primary }]} numberOfLines={1}>
                {src.name} · {hostOf(src.url)}
              </Text>
            </Pressable>
          ))}
          <Text style={[s.small, { color: t.textMuted }]}>Checked {timeAgo(e.lastChecked)}. Always confirm details on the organiser&apos;s page.</Text>
        </View>
      </ScrollView>

      <View style={[s.bar, { backgroundColor: t.card, borderColor: t.border, paddingBottom: insets.bottom + space(3) }]}>
        <Pressable onPress={() => toggleFavourite(e.id)} style={[s.iconBtn, { borderColor: t.border }]} accessibilityLabel={fav ? 'Remove from saved' : 'Save'}>
          <Ionicons name={fav ? 'heart' : 'heart-outline'} size={22} color={fav ? '#E53950' : t.text} />
        </Pressable>
        <Pressable onPress={onRemind} disabled={busy} style={[s.iconBtn, { borderColor: reminded ? t.primary : t.border, backgroundColor: reminded ? t.primarySoft : 'transparent' }]} accessibilityLabel={reminded ? 'Turn off reminders' : 'Remind me'}>
          <Ionicons name={reminded ? 'notifications' : 'notifications-outline'} size={22} color={reminded ? t.primary : t.text} />
        </Pressable>
        <Pressable
          onPress={() => Share.share({ message: `${e.name} · ${whenText(e)}${virtual ? '' : ' · ' + e.city}\n${e.registrationUrl}` })}
          style={[s.iconBtn, { borderColor: t.border }]}
          accessibilityLabel="Share"
        >
          <Ionicons name="share-social-outline" size={22} color={t.text} />
        </Pressable>
        <Pressable onPress={() => open(e.registrationUrl)} style={[s.cta, { backgroundColor: t.primary }]}>
          <Text style={s.ctaText}>Register</Text>
          <Ionicons name="open-outline" size={18} color="#fff" />
        </Pressable>
      </View>
    </View>
  );
}

function Info({
  icon,
  label,
  value,
  highlight,
  danger,
  note,
  last,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  highlight?: boolean;
  danger?: boolean;
  note?: string;
  last?: boolean;
}) {
  const t = useTheme();
  const color = danger ? t.danger : highlight ? t.primary : undefined;
  return (
    <View style={[s.info, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: t.border }]}>
      <Ionicons name={icon} size={20} color={color ?? t.textMuted} />
      <View style={{ flex: 1 }}>
        <Text style={[s.infoLabel, { color: t.textMuted }]}>{label}</Text>
        <Text style={[s.infoValue, { color: color ?? t.text }]}>{value}</Text>
        {note && (
          <Text style={[s.infoNote, { color: t.textMuted }]} numberOfLines={3}>
            {note}
          </Text>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  hero: { paddingHorizontal: space(5), paddingBottom: space(6), overflow: 'hidden' },
  heroBadges: { flexDirection: 'row', gap: space(2), marginBottom: space(3) },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(255,255,255,0.2)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  pillText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  heroTitle: { color: '#fff', fontSize: 28, fontWeight: '800', lineHeight: 33, letterSpacing: -0.5 },
  heroSub: { color: 'rgba(255,255,255,0.9)', fontSize: 15, marginTop: space(2) },
  content: { padding: space(4), gap: space(2) },
  grid: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, marginTop: -space(8), paddingHorizontal: space(4) },
  info: { flexDirection: 'row', gap: space(3), paddingVertical: space(3), alignItems: 'center' },
  infoLabel: { fontSize: 12, fontWeight: '600' },
  infoValue: { fontSize: 15, fontWeight: '600', marginTop: 1 },
  infoNote: { fontSize: 12, fontStyle: 'italic', marginTop: 3 },
  h2: { fontSize: 18, fontWeight: '800', marginTop: space(4) },
  perks: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2) },
  perk: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  perkText: { fontSize: 14, fontWeight: '600' },
  note: { flexDirection: 'row', gap: space(2), padding: space(3), borderRadius: radius.md, marginTop: space(3), alignItems: 'center' },
  noteText: { flex: 1, fontSize: 13 },
  body: { fontSize: 15, lineHeight: 22 },
  small: { fontSize: 12, marginTop: space(2) },
  srcRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
  src: { fontSize: 14, flex: 1 },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', gap: space(2), paddingHorizontal: space(4), paddingTop: space(3), borderTopWidth: StyleSheet.hairlineWidth },
  iconBtn: { width: 50, height: 50, borderRadius: radius.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  cta: { flex: 1, height: 50, borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space(2) },
  ctaText: { color: '#fff', fontSize: 17, fontWeight: '800' },
});
