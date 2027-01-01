import { LocalNotifications } from "@capacitor/local-notifications";
import { CALENDAR_EVENT_LABELS, type CalendarEvent } from "@diary/shared";
import { isNativeApp } from "@/lib/platform";
import { apiResult } from "@/services/api";
import { formatINR } from "@/utils/format";

const SETTINGS_KEY = "dueNotifications";
const DAYS_AHEAD = 60;
const NOTIFY_HOUR = 9;
/** Android allows 500 per app; this covers two busy months */
const MAX_SCHEDULED = 200;

export interface NotificationSettings {
  enabled: boolean;
  daysBefore: number;
}

export function getNotificationSettings(): NotificationSettings {
  const saved = localStorage.getItem(SETTINGS_KEY);
  return saved ? JSON.parse(saved) : { enabled: false, daysBefore: 2 };
}

export interface PlannedNotification {
  id: number;
  title: string;
  body: string;
  at: Date;
  link: string;
}

/** One notice `daysBefore` days ahead and another on the day, skipping times already past. */
export function planNotifications(events: CalendarEvent[], daysBefore: number, now: Date): PlannedNotification[] {
  const planned: Omit<PlannedNotification, "id">[] = [];
  for (const event of events) {
    const [year, month, day] = event.date.split("-").map(Number);
    for (const ahead of new Set([daysBefore, 0])) {
      const at = new Date(year, month - 1, day - ahead, NOTIFY_HOUR);
      if (at <= now) continue;
      const when = ahead === 0 ? "today" : ahead === 1 ? "tomorrow" : `in ${ahead} days`;
      planned.push({
        title: `${event.title}: ${when}`,
        body: event.amount ? formatINR(event.amount) : CALENDAR_EVENT_LABELS[event.type],
        at,
        link: event.link,
      });
    }
  }
  return planned
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .slice(0, MAX_SCHEDULED)
    .map((n, i) => ({ id: i + 1, ...n }));
}

async function clearScheduled(): Promise<void> {
  const { notifications } = await LocalNotifications.getPending();
  if (notifications.length > 0) await LocalNotifications.cancel({ notifications });
}

/**
 * Replaces everything scheduled with the latest due dates. The phone keeps these
 * itself, so they arrive offline, but it only learns of changes when the app opens.
 */
export async function syncNotifications(): Promise<void> {
  if (!isNativeApp) return;
  const { enabled, daysBefore } = getNotificationSettings();
  if (!enabled) return;
  const res = await apiResult<CalendarEvent[]>(`/calendar/upcoming?days=${DAYS_AHEAD}`, { silent: true });
  if (!res.success) return; // keep what is scheduled rather than lose it offline
  const planned = planNotifications(res.data, daysBefore, new Date());
  await clearScheduled();
  if (planned.length === 0) return;
  await LocalNotifications.schedule({
    notifications: planned.map(({ id, title, body, at, link }) => ({
      id,
      title,
      body,
      schedule: { at, allowWhileIdle: true },
      extra: { link },
    })),
  });
}

/** Returns false if the phone's permission was refused. */
export async function saveNotificationSettings(settings: NotificationSettings): Promise<boolean> {
  if (settings.enabled) {
    const { display } = await LocalNotifications.requestPermissions();
    if (display !== "granted") return false;
  }
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  if (settings.enabled) await syncNotifications();
  else await clearScheduled();
  return true;
}

/** Due dates belong to the account, so signing out removes them from the phone. */
export async function stopNotifications(): Promise<void> {
  if (!isNativeApp) return;
  localStorage.removeItem(SETTINGS_KEY);
  await clearScheduled();
}

/** Opens the right screen when a notification is tapped. */
export function onNotificationTap(open: (link: string) => void): () => void {
  if (!isNativeApp) return () => {};
  const listener = LocalNotifications.addListener("localNotificationActionPerformed", ({ notification }) => {
    if (typeof notification.extra?.link === "string") open(notification.extra.link);
  });
  return () => {
    listener.then((l) => l.remove());
  };
}
