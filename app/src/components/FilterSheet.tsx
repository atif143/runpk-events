import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { DateRange, DistanceKey, Filters } from '../lib/types';
import { EMPTY_FILTERS } from '../lib/types';
import { radius, space, useTheme } from '../lib/theme';
import type { Scope } from '../lib/store';

const DISTANCES: DistanceKey[] = ['5K', '10K', 'Half', 'Marathon', 'Ultra'];
const RANGES: { key: DateRange; label: string }[] = [
  { key: 'all', label: 'Any time' },
  { key: 'month', label: 'Next 30 days' },
  { key: '3months', label: 'Next 3 months' },
  { key: 'year', label: 'Next 12 months' },
];

export function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={[s.chip, { backgroundColor: active ? t.primary : t.chip, borderColor: active ? t.primary : t.border }]}
      accessibilityState={{ selected: active }}
    >
      <Text style={[s.chipText, { color: active ? '#fff' : t.text }]}>{label}</Text>
    </Pressable>
  );
}

interface Props {
  visible: boolean;
  onClose: () => void;
  filters: Filters;
  onChange: (f: Filters) => void;
  cities: string[];
  scope: Scope;
  resultCount: number;
}

export function FilterSheet({ visible, onClose, filters, onChange, cities, scope, resultCount }: Props) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const set = (patch: Partial<Filters>) => onChange({ ...filters, ...patch });
  const toggleDist = (d: DistanceKey) =>
    set({ distances: filters.distances.includes(d) ? filters.distances.filter((x) => x !== d) : [...filters.distances, d] });

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={[s.backdrop, { backgroundColor: t.overlay }]} onPress={onClose} />
      <View style={[s.sheet, { backgroundColor: t.card, paddingBottom: insets.bottom + space(4) }]}>
        <View style={[s.grip, { backgroundColor: t.border }]} />
        <View style={s.header}>
          <Text style={[s.h1, { color: t.text }]}>Filters</Text>
          <Pressable onPress={() => onChange({ ...EMPTY_FILTERS, query: filters.query })}>
            <Text style={[s.reset, { color: t.primary }]}>Reset</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ paddingBottom: space(4) }}>
          <Text style={[s.label, { color: t.textMuted }]}>DISTANCE</Text>
          <View style={s.row}>
            {DISTANCES.map((d) => (
              <Chip key={d} label={d} active={filters.distances.includes(d)} onPress={() => toggleDist(d)} />
            ))}
          </View>

          <Text style={[s.label, { color: t.textMuted }]}>DATE</Text>
          <View style={s.row}>
            {RANGES.map((r) => (
              <Chip key={r.key} label={r.label} active={filters.dateRange === r.key} onPress={() => set({ dateRange: r.key })} />
            ))}
          </View>

          {scope !== 'virtual' && cities.length > 0 && (
            <>
              <Text style={[s.label, { color: t.textMuted }]}>CITY</Text>
              <View style={s.row}>
                <Chip label="All cities" active={!filters.city} onPress={() => set({ city: null })} />
                {cities.map((c) => (
                  <Chip key={c} label={c} active={filters.city === c} onPress={() => set({ city: filters.city === c ? null : c })} />
                ))}
              </View>
            </>
          )}

          {(scope === 'free' || scope === 'saved') && (
            <>
              <Text style={[s.label, { color: t.textMuted }]}>TYPE</Text>
              <View style={s.row}>
                <Chip label="All" active={filters.mode === 'all'} onPress={() => set({ mode: 'all' })} />
                <Chip label="In-person" active={filters.mode === 'in-person'} onPress={() => set({ mode: 'in-person' })} />
                <Chip label="Virtual" active={filters.mode === 'virtual'} onPress={() => set({ mode: 'virtual' })} />
              </View>
            </>
          )}

          {scope !== 'pakistan' && (
            <View style={[s.switchRow, { borderColor: t.border }]}>
              <View style={{ flex: 1 }}>
                <Text style={[s.switchTitle, { color: t.text }]}>Ships medal to Pakistan</Text>
                <Text style={[s.switchSub, { color: t.textMuted }]}>Virtual runs whose organiser ships worldwide or internationally</Text>
              </View>
              <Switch
                value={filters.shipsToPkOnly}
                onValueChange={(v) => set({ shipsToPkOnly: v })}
                trackColor={{ true: t.primary, false: t.border }}
                thumbColor="#fff"
              />
            </View>
          )}

          <View style={[s.switchRow, { borderColor: t.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={[s.switchTitle, { color: t.text }]}>Medal confirmed</Text>
              <Text style={[s.switchSub, { color: t.textMuted }]}>Only events whose page says finishers get a medal</Text>
            </View>
            <Switch
              value={filters.medalOnly}
              onValueChange={(v) => set({ medalOnly: v })}
              trackColor={{ true: t.primary, false: t.border }}
              thumbColor="#fff"
            />
          </View>
        </ScrollView>
        <Pressable style={[s.apply, { backgroundColor: t.primary }]} onPress={onClose}>
          <Text style={s.applyText}>Show {resultCount} {resultCount === 1 ? 'event' : 'events'}</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1 },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    maxHeight: '85%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: space(5),
    paddingTop: space(2),
  },
  grip: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: space(3) },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: space(2) },
  h1: { fontSize: 20, fontWeight: '800' },
  reset: { fontSize: 15, fontWeight: '600' },
  label: { fontSize: 12, fontWeight: '700', letterSpacing: 1, marginTop: space(4), marginBottom: space(2) },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2) },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill, borderWidth: 1 },
  chipText: { fontSize: 14, fontWeight: '600' },
  switchRow: { flexDirection: 'row', alignItems: 'center', marginTop: space(5), paddingTop: space(4), borderTopWidth: StyleSheet.hairlineWidth, gap: space(3) },
  switchTitle: { fontSize: 15, fontWeight: '600' },
  switchSub: { fontSize: 12, marginTop: 2 },
  apply: { borderRadius: radius.md, paddingVertical: 15, alignItems: 'center', marginTop: space(2) },
  applyText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
