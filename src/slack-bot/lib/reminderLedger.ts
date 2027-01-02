/** What each target was last reminded of, so a reminder missed on its exact day goes out on the next run. */

import { kv } from './kv';
import { kvKeys } from './kvKeys';
import type { DeadlineItem, EventStartItem } from './messages/cards';

export type ReminderItem = DeadlineItem | EventStartItem;

/** Item key to the lowest reminder day it was covered for. */
type ReminderLedger = Record<string, number>;

// Renewed by every run; a target without runs for longer starts over without a backlog.
const LEDGER_TTL_SECONDS = 7 * 24 * 60 * 60;

// By date, so a moved deadline is reminded again and a corrected time is not.
function itemKey(item: ReminderItem): string {
  const [type, date] = 'deadline' in item ? [item.deadline.type, item.deadline.datetime] : ['start', item.start];
  return `${item.conference.id}:${type}:${date.toISODate()}`;
}

/** The reminder day an item is at: the lowest one not below its days left. */
function reminderStage(daysLeft: number, reminderDays: readonly number[]): number {
  return Math.min(...reminderDays.filter((day) => day >= daysLeft));
}

/** Whether the target still misses the reminder for the item's stage. */
export function isDue(item: ReminderItem, ledger: ReminderLedger, reminderDays: readonly number[]): boolean {
  const { daysLeft } = item;
  const stage = reminderStage(daysLeft, reminderDays);
  if ((ledger[itemKey(item)] ?? Infinity) <= stage) return false;
  // A late one waits when its next reminder day is tomorrow, rather than posting twice in a row.
  return daysLeft === stage || !reminderDays.includes(daysLeft - 1);
}

/** The target's ledger; a new target starts with every item covered except those exactly on a reminder day. */
export async function loadLedger(
  target: string,
  items: ReminderItem[],
  reminderDays: readonly number[]
): Promise<ReminderLedger> {
  const stored = await kv.get<ReminderLedger>(kvKeys.reminder.ledger(target));
  if (stored) return stored;

  const ledger: ReminderLedger = {};
  for (const item of items) {
    const stage = reminderStage(item.daysLeft, reminderDays);
    if (item.daysLeft !== stage) ledger[itemKey(item)] = stage;
  }
  await writeLedger(target, ledger);
  return ledger;
}

/** Records the items just sent and forgets those no longer in `items`. */
export async function updateLedger(
  target: string,
  ledger: ReminderLedger,
  items: ReminderItem[],
  sent: ReminderItem[],
  reminderDays: readonly number[]
): Promise<void> {
  const next: ReminderLedger = {};
  for (const item of items) {
    const key = itemKey(item);
    if (key in ledger) next[key] = ledger[key];
  }
  for (const item of sent) next[itemKey(item)] = reminderStage(item.daysLeft, reminderDays);
  await writeLedger(target, next);
}

const writeLedger = (target: string, ledger: ReminderLedger) =>
  kv.set(kvKeys.reminder.ledger(target), ledger, { ex: LEDGER_TTL_SECONDS });
