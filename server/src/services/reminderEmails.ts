import type { User } from "@prisma/client";
import { prisma } from "../models/prisma.js";
import { daysBetween, startOfDay } from "../utils/dates.js";
import { NotFoundError, ValidationError } from "../utils/errors.js";
import { getUpcomingEvents, type UpcomingEvent } from "./calendar.js";
import { sendReminderEmail } from "./email.js";

const settingsSelect = {
  email: true,
  emailVerified: true,
  provider: true,
  emailRemindersEnabled: true,
  reminderDaysBefore: true,
} as const;

type SettingsRow = Pick<User, keyof typeof settingsSelect>;

/** Google and Microsoft accounts arrive with an address the provider has already checked. */
const hasVerifiedEmail = (user: Pick<User, "emailVerified" | "provider">) =>
  user.emailVerified || user.provider !== "local";

const toSettings = (user: SettingsRow) => ({
  email: user.email,
  emailVerified: hasVerifiedEmail(user),
  enabled: user.emailRemindersEnabled,
  daysBefore: user.reminderDaysBefore,
});

export async function getEmailSettings(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: settingsSelect });
  if (!user) throw new NotFoundError("User not found");
  return toSettings(user);
}

export async function updateEmailSettings(userId: string, data: { enabled: boolean; daysBefore: number }) {
  const current = await getEmailSettings(userId);
  if (data.enabled && !current.emailVerified) {
    throw new ValidationError("Verify your email address before turning on email reminders");
  }
  const user = await prisma.user.update({
    where: { id: userId },
    data: {
      emailRemindersEnabled: data.enabled,
      reminderDaysBefore: data.daysBefore,
      // Start afresh so the first email covers everything already due soon
      ...(data.enabled && !current.enabled && { remindersEmailedOn: null }),
    },
    select: settingsSelect,
  });
  return toSettings(user);
}

/**
 * Items to email about today. Each one is announced `daysBefore` days ahead and again on the
 * day. `lastRun` lets a run catch up on days that were missed; null means everything due soon.
 */
export async function getItemsToAnnounce(
  userId: string,
  today: Date,
  daysBefore: number,
  lastRun: Date | null,
): Promise<UpcomingEvent[]> {
  const sinceLastRun = lastRun ? daysBetween(lastRun, today) : Infinity;
  const items = await getUpcomingEvents(userId, today, daysBefore);
  return items.filter((e) => e.daysLeft === 0 || daysBefore - e.daysLeft < sinceLastRun);
}

/** Sends today's reminder emails. Safe to call more than once a day. */
export async function sendDueReminders(now = new Date()) {
  const today = startOfDay(now);
  const notYetToday = { OR: [{ remindersEmailedOn: null }, { remindersEmailedOn: { lt: today } }] };
  const users = await prisma.user.findMany({
    where: {
      isActive: true,
      emailRemindersEnabled: true,
      AND: [{ OR: [{ emailVerified: true }, { provider: { not: "local" } }] }, notYetToday],
    },
    include: { householdMembership: true },
  });

  const result = { sent: 0, nothingDue: 0, failed: 0 };
  for (const user of users) {
    // Claim the day first, so overlapping runs cannot email the same person twice
    const claim = await prisma.user.updateMany({
      where: { id: user.id, ...notYetToday },
      data: { remindersEmailedOn: today },
    });
    if (claim.count === 0) continue;

    try {
      const financesOf = user.householdMembership?.ownerId ?? user.id;
      const items = await getItemsToAnnounce(financesOf, today, user.reminderDaysBefore, user.remindersEmailedOn);
      if (items.length === 0) {
        result.nothingDue++;
        continue;
      }
      if (!(await sendReminderEmail(user, items))) throw new Error("Email was not accepted for sending");
      result.sent++;
    } catch (error) {
      console.error(`[Reminders] Could not email user ${user.id}:`, error);
      result.failed++;
      // Release the claim so the next run tries again
      await prisma.user.update({
        where: { id: user.id },
        data: { remindersEmailedOn: user.remindersEmailedOn },
      });
    }
  }
  return result;
}
