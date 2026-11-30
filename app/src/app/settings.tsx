import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getServerUrl, hostedFeedUrl, setServerUrl } from '../lib/api';
import { useStore } from '../lib/store';
import { radius, space, useTheme } from '../lib/theme';
import { formatDate, timeAgo } from '../lib/format';

export default function Settings() {
  const t = useTheme();
  const { feed, origin, loadError, refresh, scrapeNow, scraping } = useStore();
  const [url, setUrl] = useState('');

  useEffect(() => {
    getServerUrl().then((u) => setUrl(u ?? ''));
  }, []);

  const save = async () => {
    await setServerUrl(url.trim() || null);
    await refresh();
  };

  const scrape = async () => {
    try {
      await scrapeNow();
      Alert.alert('Done', 'Fresh data pulled from every source.');
    } catch (e: any) {
      Alert.alert('Could not scrape', e?.message ?? String(e));
    }
  };

  const live = origin === 'server' || origin === 'hosted';

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={s.wrap}>
      <View style={[s.card, { backgroundColor: t.card, borderColor: t.border }]}>
        <View style={s.row}>
          <Ionicons name={live ? 'cloud-done-outline' : 'cloud-offline-outline'} size={22} color={live ? t.primary : t.accent} />
          <Text style={[s.h, { color: t.text }]}>{live ? 'Live data' : 'Offline copy'}</Text>
        </View>
        <Text style={[s.p, { color: t.textMuted }]}>
          {feed.count} events ({feed.counts.pakistan} Pakistan · {feed.counts.virtual} virtual · {feed.counts.free} free). Scraped {timeAgo(feed.generatedAt)} ({formatDate(feed.generatedAt)}).
        </Text>
        {loadError && !live && <Text style={[s.err, { color: t.danger }]}>{loadError}</Text>}
        <View style={s.btns}>
          <Pressable style={[s.btn, { borderColor: t.border }]} onPress={refresh}>
            <Ionicons name="refresh" size={16} color={t.text} />
            <Text style={[s.btnText, { color: t.text }]}>Reload feed</Text>
          </Pressable>
          <Pressable style={[s.btn, { backgroundColor: t.primary, borderColor: t.primary }]} onPress={scrape} disabled={scraping}>
            {scraping ? <ActivityIndicator color="#fff" size="small" /> : <Ionicons name="flash" size={16} color="#fff" />}
            <Text style={[s.btnText, { color: '#fff' }]}>{scraping ? 'Scraping… (2–5 min)' : 'Scrape all sources now'}</Text>
          </Pressable>
        </View>
      </View>

      <View style={[s.card, { backgroundColor: t.card, borderColor: t.border }]}>
        <Text style={[s.h, { color: t.text }]}>Events server</Text>
        <Text style={[s.p, { color: t.textMuted }]}>
          Address of the computer running the scraper (npm run serve). Leave empty to auto-detect while developing.
        </Text>
        <TextInput
          value={url}
          onChangeText={setUrl}
          placeholder="http://192.168.1.10:4000"
          placeholderTextColor={t.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          style={[s.input, { color: t.text, borderColor: t.border, backgroundColor: t.bg }]}
        />
        <Pressable style={[s.btn, { backgroundColor: t.primary, borderColor: t.primary, alignSelf: 'flex-start' }]} onPress={save}>
          <Text style={[s.btnText, { color: '#fff' }]}>Save & reload</Text>
        </Pressable>
        {hostedFeedUrl ? <Text style={[s.small, { color: t.textMuted }]}>Backup online feed: {hostedFeedUrl}</Text> : null}
      </View>

      <View style={[s.card, { backgroundColor: t.card, borderColor: t.border }]}>
        <Text style={[s.h, { color: t.text }]}>Sources checked in last scrape</Text>
        {feed.sources.map((src) => (
          <View key={src.source} style={s.srcRow}>
            <Ionicons name={src.ok ? 'checkmark-circle' : 'close-circle'} size={16} color={src.ok ? t.primary : t.danger} />
            <Text style={[s.srcName, { color: t.text }]}>{src.source}</Text>
            <Text style={[s.small, { color: t.textMuted }]}>{src.ok ? `${src.events} found` : 'failed'}</Text>
          </View>
        ))}
        <Text style={[s.small, { color: t.textMuted, marginTop: space(2) }]}>
          The scraper respects each site&apos;s robots.txt, identifies itself and waits between requests. Found events are de-duplicated and past events dropped.
        </Text>
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  wrap: { padding: space(4), gap: space(4) },
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space(4), gap: space(2) },
  row: { flexDirection: 'row', alignItems: 'center', gap: space(2) },
  h: { fontSize: 17, fontWeight: '800' },
  p: { fontSize: 14, lineHeight: 20 },
  err: { fontSize: 12 },
  btns: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2), marginTop: space(2) },
  btn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.md, borderWidth: 1 },
  btnText: { fontSize: 14, fontWeight: '700' },
  input: { borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space(3), height: 46, fontSize: 15 },
  small: { fontSize: 12 },
  srcRow: { flexDirection: 'row', alignItems: 'center', gap: space(2), paddingVertical: 3 },
  srcName: { flex: 1, fontSize: 14 },
});
