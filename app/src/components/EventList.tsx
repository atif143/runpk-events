// Shared list screen used by every tab: search, filter chips, pull-to-refresh, empty states.
import { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { EventCard } from './EventCard';
import { Chip, FilterSheet } from './FilterSheet';
import { activeFilterCount, applyFilters, sortEvents, useStore, type Scope } from '../lib/store';
import { radius, space, useTheme } from '../lib/theme';
import { timeAgo } from '../lib/format';
import type { DistanceKey } from '../lib/types';

const TITLES: Record<Scope, { title: string; subtitle: string; empty: string; icon: keyof typeof Ionicons.glyphMap }> = {
  pakistan: { title: 'Pakistan Races', subtitle: '5K · 10K · Half · Marathon', empty: 'No upcoming races match your filters.', icon: 'flag-outline' },
  virtual: { title: 'Virtual Runs', subtitle: 'Run anywhere · medal shipped to you', empty: 'No virtual runs match your filters.', icon: 'globe-outline' },
  free: {
    title: 'Free Runs',
    subtitle: 'No entry fee · medal, T-shirt or gifts',
    empty: 'No free runs with medals or gifts are listed right now. New ones appear here automatically when organisers post them.',
    icon: 'gift-outline',
  },
  saved: { title: 'Saved', subtitle: 'Your favourites and reminders', empty: 'Tap the heart on any event to save it here.', icon: 'heart-outline' },
};

const QUICK: DistanceKey[] = ['5K', '10K', 'Half', 'Marathon'];

export function EventList({ scope }: { scope: Scope }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { feed, filters, setFilters, favourites, loading, refresh, origin, loadError } = useStore();
  const [sheet, setSheet] = useState(false);
  const meta = TITLES[scope];

  const scoped = useMemo(() => applyFilters(feed.events, { ...filters, query: '', city: null, distances: [], dateRange: 'all', medalOnly: false, shipsToPkOnly: false, mode: 'all' }, scope, favourites), [feed, scope, favourites, filters]);
  const cities = useMemo(
    () => [...new Set(scoped.filter((e) => e.mode === 'in-person').map((e) => e.city))].filter((c) => c && c !== 'Pakistan').sort(),
    [scoped],
  );
  const data = useMemo(() => sortEvents(applyFilters(feed.events, filters, scope, favourites)), [feed, filters, scope, favourites]);
  const nActive = activeFilterCount(filters);

  const header = (
    <View style={{ paddingTop: insets.top + space(3) }}>
      <View style={s.titleRow}>
        <View style={{ flex: 1 }}>
          <Text style={[s.title, { color: t.text }]}>{meta.title}</Text>
          <Text style={[s.subtitle, { color: t.textMuted }]}>{meta.subtitle}</Text>
        </View>
        <Pressable onPress={() => router.push('/settings')} hitSlop={10} accessibilityLabel="Settings and data sources">
          <Ionicons name="options-outline" size={24} color={t.text} />
        </Pressable>
      </View>

      <View style={s.searchRow}>
        <View style={[s.search, { backgroundColor: t.card, borderColor: t.border }]}>
          <Ionicons name="search" size={18} color={t.textMuted} />
          <TextInput
            value={filters.query}
            onChangeText={(q) => setFilters((f) => ({ ...f, query: q }))}
            placeholder={scope === 'virtual' ? 'Search virtual runs' : 'Search races, cities, organisers'}
            placeholderTextColor={t.textMuted}
            style={[s.input, { color: t.text }]}
            returnKeyType="search"
            clearButtonMode="while-editing"
          />
        </View>
        <Pressable onPress={() => setSheet(true)} style={[s.filterBtn, { backgroundColor: nActive ? t.primary : t.card, borderColor: nActive ? t.primary : t.border }]} accessibilityLabel="Filters">
          <Ionicons name="funnel-outline" size={18} color={nActive ? '#fff' : t.text} />
          {nActive > 0 && <Text style={s.filterCount}>{nActive}</Text>}
        </Pressable>
      </View>

      <FlatList
        horizontal
        showsHorizontalScrollIndicator={false}
        data={QUICK}
        keyExtractor={(d) => d}
        contentContainerStyle={s.quick}
        renderItem={({ item }) => (
          <Chip
            label={item}
            active={filters.distances.includes(item)}
            onPress={() =>
              setFilters((f) => ({
                ...f,
                distances: f.distances.includes(item) ? f.distances.filter((x) => x !== item) : [...f.distances, item],
              }))
            }
          />
        )}
        ListFooterComponent={
          <View style={{ flexDirection: 'row', gap: space(2) }}>
            {scope !== 'pakistan' && (
              <Chip label="✈️ Ships to PK" active={filters.shipsToPkOnly} onPress={() => setFilters((f) => ({ ...f, shipsToPkOnly: !f.shipsToPkOnly }))} />
            )}
            <Chip label="🏅 Medal" active={filters.medalOnly} onPress={() => setFilters((f) => ({ ...f, medalOnly: !f.medalOnly }))} />
          </View>
        }
        ListFooterComponentStyle={{ marginLeft: space(2) }}
      />

      {scope !== 'virtual' && cities.length > 1 && (
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={['All cities', ...cities]}
          keyExtractor={(c) => c}
          contentContainerStyle={s.cityRow}
          renderItem={({ item }) => {
            const all = item === 'All cities';
            const active = all ? !filters.city : filters.city === item;
            return (
              <Pressable
                onPress={() => setFilters((f) => ({ ...f, city: all || f.city === item ? null : item }))}
                style={[s.city, { borderColor: active ? t.primary : t.border, backgroundColor: active ? t.primarySoft : 'transparent' }]}
              >
                <Ionicons name={all ? 'map-outline' : 'location'} size={13} color={active ? t.primary : t.textMuted} />
                <Text style={[s.cityText, { color: active ? t.primary : t.text }]}>{item}</Text>
              </Pressable>
            );
          }}
        />
      )}

      <View style={s.statusRow}>
        <Text style={[s.count, { color: t.textMuted }]}>
          {data.length} {data.length === 1 ? 'event' : 'events'}
        </Text>
        <Text style={[s.updated, { color: origin === 'server' || origin === 'hosted' ? t.primary : t.textMuted }]}>
          {origin === 'server' || origin === 'hosted' ? '● Live' : '○ Offline copy'} · updated {timeAgo(feed.generatedAt)}
        </Text>
      </View>
      {loadError && origin !== 'server' && origin !== 'hosted' && (
        <Pressable onPress={() => router.push('/settings')} style={[s.banner, { backgroundColor: t.accentSoft }]}>
          <Ionicons name="cloud-offline-outline" size={16} color={t.accent} />
          <Text style={[s.bannerText, { color: t.text }]}>Can&apos;t reach the live feed. Showing the last saved copy. Tap to fix.</Text>
        </Pressable>
      )}
    </View>
  );

  return (
    <View style={[s.root, { backgroundColor: t.bg }]}>
      <FlatList
        data={data}
        keyExtractor={(e) => e.id}
        renderItem={({ item }) => <EventCard event={item} />}
        ListHeaderComponent={header}
        ListEmptyComponent={
          <View style={s.empty}>
            <Ionicons name={meta.icon} size={44} color={t.textMuted} />
            <Text style={[s.emptyText, { color: t.textMuted }]}>{meta.empty}</Text>
            {nActive > 0 && (
              <Pressable onPress={() => setFilters((f) => ({ ...f, city: null, distances: [], dateRange: 'all', medalOnly: false, shipsToPkOnly: false, mode: 'all' }))}>
                <Text style={[s.clear, { color: t.primary }]}>Clear filters</Text>
              </Pressable>
            )}
          </View>
        }
        refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} tintColor={t.primary} colors={[t.primary]} />}
        contentContainerStyle={{ paddingBottom: space(8) }}
        initialNumToRender={10}
        windowSize={11}
        keyboardShouldPersistTaps="handled"
      />
      <FilterSheet visible={sheet} onClose={() => setSheet(false)} filters={filters} onChange={setFilters} cities={cities} scope={scope} resultCount={data.length} />
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space(4), marginBottom: space(3) },
  title: { fontSize: 28, fontWeight: '800', letterSpacing: -0.5 },
  subtitle: { fontSize: 14, marginTop: 2 },
  searchRow: { flexDirection: 'row', paddingHorizontal: space(4), gap: space(2) },
  search: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space(2), borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: space(3), height: 46 },
  input: { flex: 1, fontSize: 15, height: '100%' },
  filterBtn: { width: 46, height: 46, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center', flexDirection: 'row' },
  filterCount: { color: '#fff', fontWeight: '800', fontSize: 12, marginLeft: 2 },
  quick: { paddingHorizontal: space(4), paddingVertical: space(3), gap: space(2) },
  cityRow: { paddingHorizontal: space(4), paddingBottom: space(3), gap: space(2) },
  city: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, borderWidth: 1 },
  cityText: { fontSize: 13, fontWeight: '600' },
  statusRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: space(4), marginBottom: space(2) },
  count: { fontSize: 13, fontWeight: '600' },
  updated: { fontSize: 12 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: space(2), marginHorizontal: space(4), marginBottom: space(3), padding: space(3), borderRadius: radius.md },
  bannerText: { flex: 1, fontSize: 13 },
  empty: { alignItems: 'center', paddingHorizontal: space(10), paddingTop: space(12), gap: space(3) },
  emptyText: { textAlign: 'center', fontSize: 15, lineHeight: 21 },
  clear: { fontSize: 15, fontWeight: '700' },
});
