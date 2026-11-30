// Local reminders: race day (day before, 6 PM PKT) and registration deadline (2 days before).
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { RunEvent } from './types';
import { formatDate } from './format';

const CHANNEL = 'race-reminders';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

export async function ensurePermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Race reminders',
      // eslint-disable-next-line import/namespace -- re-exported enum the lint rule can't follow
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#0B8F4D',
    });
  }
  const { status } = await Notifications.getPermissionsAsync();
  if (status === 'granted') return true;
  const req = await Notifications.requestPermissionsAsync();
  return req.status === 'granted';
}

/** 6 PM Pakistan time (13:00 UTC) on the given UTC day offset from iso. */
function pkEvening(iso: string, dayOffset: number) {
  const d = new Date(iso);
  const base = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + dayOffset, 13, 0, 0));
  return base;
}

export interface ReminderPlan {
  ids: string[];
  times: string[];
}

export async function scheduleReminders(e: RunEvent): Promise<ReminderPlan> {
  const ok = await ensurePermission();
  if (!ok) throw new Error('Notifications are turned off for this app. Allow them in phone settings.');
  const now = Date.now() + 60_000;
  const plans: { at: Date; title: string; body: string }[] = [];

  if (e.startDate) {
    plans.push({
      at: pkEvening(e.startDate, -1),
      title: `Tomorrow: ${e.name}`,
      body: `${e.city} · ${e.distances.join(', ')}. Lay out your kit, hydrate, sleep early!`,
    });
    plans.push({
      at: pkEvening(e.startDate, -7),
      title: `One week to ${e.name}`,
      body: `Race day ${formatDate(e.startDate)}. Time to taper.`,
    });
  }
  if (e.deadline) {
    plans.push({
      at: pkEvening(e.deadline, -2),
      title: `Registration closing: ${e.name}`,
      body: `Entries close ${formatDate(e.deadline)}. Register now if you haven't.`,
    });
  }
  if (e.mode === 'virtual' && e.endDate) {
    plans.push({
      at: pkEvening(e.endDate, -5),
      title: `5 days left: ${e.name}`,
      body: 'Finish and submit your virtual run to get your medal.',
    });
  }

  const future = plans.filter((p) => p.at.getTime() > now);
  if (!future.length) {
    // Nothing dated in the future (e.g. "run any time" challenge): nudge in 3 days.
    future.push({ at: new Date(Date.now() + 3 * 86400000), title: `Reminder: ${e.name}`, body: 'You saved this run. Ready to sign up?' });
  }

  const ids: string[] = [];
  for (const p of future) {
    ids.push(
      await Notifications.scheduleNotificationAsync({
        content: { title: p.title, body: p.body, data: { eventId: e.id } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: p.at, channelId: CHANNEL },
      }),
    );
  }
  return { ids, times: future.map((p) => p.at.toISOString()) };
}

export async function cancelReminders(ids: string[]) {
  for (const id of ids) await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
}
