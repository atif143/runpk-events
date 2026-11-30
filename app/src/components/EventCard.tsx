import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import type { RunEvent } from '../lib/types';
import { countdown, dateBadge, feeText, shipInfo, whenText } from '../lib/format';
import { radius, space, useTheme } from '../lib/theme';
import { useStore } from '../lib/store';

function EventCardBase({ event }: { event: RunEvent }) {
  const t = useTheme();
  const { favourites, toggleFavourite, reminders } = useStore();
  const fav = favourites.includes(event.id);
  const badge = dateBadge(event.mode === 'virtual' ? event.endDate : event.startDate);
  const soon = event.mode === 'in-person' ? countdown(event.startDate) : null;
  const virtual = event.mode === 'virtual';
  const ship = shipInfo(event.shipsToPakistan);
  const shipFg = ship?.tone === 'good' ? t.primary : ship?.tone === 'bad' ? t.danger : t.accent;
  const shipBg = ship?.tone === 'good' ? t.primarySoft : ship?.tone === 'bad' ? t.dangerSoft : t.accentSoft;

  return (
    <Pressable
      onPress={() => router.push(`/event/${event.id}`)}
      style={({ pressed }) => [s.card, { backgroundColor: t.card, borderColor: t.border, opacity: pressed ? 0.85 : 1 }]}
      accessibilityRole="button"
      accessibilityLabel={`${event.name}, ${whenText(event)}`}
    >
      <View style={[s.date, { backgroundColor: virtual ? t.accentSoft : t.primarySoft }]}>
        {badge ? (
          <>
            {virtual && <Text style={[s.dateSmall, { color: t.accent }]}>BY</Text>}
            <Text style={[s.dateDay, { color: virtual ? t.accent : t.primary }]}>{badge.day}</Text>
            <Text style={[s.dateMonth, { color: virtual ? t.accent : t.primary }]}>{badge.month}</Text>
          </>
        ) : (
          <Ionicons name={virtual ? 'globe-outline' : 'calendar-outline'} size={26} color={virtual ? t.accent : t.primary} />
        )}
      </View>

      <View style={s.body}>
        <Text style={[s.title, { color: t.text }]} numberOfLines={2}>
          {event.name}
        </Text>
        <View style={s.metaRow}>
          <Ionicons name={virtual ? 'globe-outline' : 'location-outline'} size={13} color={t.textMuted} />
          <Text style={[s.meta, { color: t.textMuted }]} numberOfLines={1}>
            {virtual ? 'Virtual · ' + whenText(event) : `${event.city} · ${whenText(event)}`}
          </Text>
        </View>
        <View style={s.tags}>
          {event.distances.slice(0, 4).map((d) => d.replace(/^(\d+)\.\d+ km$/, '$1 km')).map((d) => (
            <View key={d} style={[s.tag, { backgroundColor: t.chip }]}>
              <Text style={[s.tagText, { color: t.text }]}>{d}</Text>
            </View>
          ))}
          {event.distances.length > 4 && <Text style={[s.more, { color: t.textMuted }]}>+{event.distances.length - 4}</Text>}
        </View>
        <View style={s.footer}>
          <Text style={[s.fee, { color: event.isFree ? t.primary : t.text }]}>{feeText(event.fee)}</Text>
          {event.medal && (
            <View style={[s.medal, { backgroundColor: t.accentSoft }]}>
              <Ionicons name="medal" size={12} color={t.accent} />
              <Text style={[s.medalText, { color: t.accent }]}>Medal</Text>
            </View>
          )}
          {virtual && ship && ship.tone !== 'muted' && (
            <View style={[s.medal, { backgroundColor: shipBg }]}>
              <Ionicons name="airplane" size={11} color={shipFg} />
              <Text style={[s.medalText, { color: shipFg }]}>{ship.short}</Text>
            </View>
          )}
          {reminders[event.id] && <Ionicons name="notifications" size={14} color={t.primary} />}
          {soon && <Text style={[s.soon, { color: t.textMuted }]}>{soon}</Text>}
        </View>
      </View>

      <Pressable
        hitSlop={12}
        onPress={() => {
          Haptics.selectionAsync().catch(() => {});
          toggleFavourite(event.id);
        }}
        style={s.heart}
        accessibilityLabel={fav ? 'Remove from saved' : 'Save event'}
      >
        <Ionicons name={fav ? 'heart' : 'heart-outline'} size={22} color={fav ? '#E53950' : t.textMuted} />
      </Pressable>
    </Pressable>
  );
}

export const EventCard = memo(EventCardBase);

const s = StyleSheet.create({
  card: {
    flexDirection: 'row',
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: space(3),
    marginHorizontal: space(4),
    marginBottom: space(3),
    gap: space(3),
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  date: { width: 58, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', paddingVertical: space(2) },
  dateSmall: { fontSize: 9, fontWeight: '800', letterSpacing: 1 },
  dateDay: { fontSize: 22, fontWeight: '800', lineHeight: 26 },
  dateMonth: { fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  body: { flex: 1, gap: 4 },
  title: { fontSize: 16, fontWeight: '700', lineHeight: 21, paddingRight: space(6) },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  meta: { fontSize: 13, flexShrink: 1 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  tag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill },
  tagText: { fontSize: 12, fontWeight: '600' },
  more: { fontSize: 12, alignSelf: 'center' },
  footer: { flexDirection: 'row', alignItems: 'center', gap: space(2), marginTop: 4, flexWrap: 'wrap' },
  fee: { fontSize: 14, fontWeight: '700' },
  medal: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 7, paddingVertical: 2, borderRadius: radius.pill },
  medalText: { fontSize: 11, fontWeight: '700' },
  soon: { fontSize: 12, marginLeft: 'auto' },
  heart: { position: 'absolute', top: space(3), right: space(3) },
});
