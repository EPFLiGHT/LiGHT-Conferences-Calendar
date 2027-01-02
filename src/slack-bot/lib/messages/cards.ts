/** The conference card every list, digest and /conf-info reply is built from. */

import type { Button, KnownBlock, SectionBlock } from '@slack/web-api';
import type { DateTime } from 'luxon';
import type { Conference, DeadlineInfo } from '@/types/conference';
import type { BlockKitMessage } from '@/types/slack';
import { getDaysUntilDeadline, getUpcomingDeadlines, getUpcomingEvents } from '@/utils/conferenceQueries';
import { getCardDeadlines, getNoDeadlineLabel } from '@/utils/parser';
import { DEADLINE_GROUP_EMOJIS } from '@/constants/deadlineTypes';
import { SUBJECT_LABELS } from '@/constants/subjects';
import { URGENCY_EMOJIS, URGENCY_CONFIG } from '../../config/constants';
import { appUrl } from '../appUrl';
import { context, divider, plural, section } from './blocks';

export type DeadlineItem = { conference: Conference; deadline: DeadlineInfo; daysLeft: number };
/** One event's deadlines in one card. */
export type DeadlineCardItem = {
  conference: Conference;
  deadlines: Array<{ deadline: DeadlineInfo; daysLeft: number }>;
};
export type EventStartItem = { conference: Conference; start: DateTime; daysLeft: number };

export type ConferenceCardItem = ({ kind: 'deadline' } & DeadlineCardItem) | ({ kind: 'event' } & EventStartItem);

/** One card per conference, in first-appearance order, each with its deadlines in due order. */
export function groupDeadlineItems(items: DeadlineItem[]): DeadlineCardItem[] {
  const cards = new Map<string, DeadlineCardItem>();
  for (const { conference, deadline, daysLeft } of items) {
    const card = cards.get(conference.id) ?? { conference, deadlines: [] };
    card.deadlines.push({ deadline, daysLeft });
    cards.set(conference.id, card);
  }
  for (const card of cards.values()) {
    card.deadlines.sort((x, y) => x.deadline.datetime.toMillis() - y.deadline.datetime.toMillis());
  }
  return [...cards.values()];
}

/**
 * Cards for conferences still ahead: each open one's next deadline (soonest due), then those with
 * no open deadline but a future start (soonest first), so attendance-only events still show.
 */
export function upcomingCards(conferences: Conference[]): ConferenceCardItem[] {
  const deadlines = getUpcomingDeadlines(conferences).map(({ conference, deadline }) => ({
    kind: 'deadline' as const,
    conference,
    deadlines: [{ deadline, daysLeft: getDaysUntilDeadline(deadline) }],
  }));
  const open = new Set(deadlines.map((d) => d.conference.id));
  const events = getUpcomingEvents(conferences.filter((c) => !open.has(c.id))).map((e) => ({
    kind: 'event' as const,
    ...e,
  }));
  return [...deadlines, ...events];
}

export function buildConferenceCard(item: ConferenceCardItem): KnownBlock[] {
  const { conference } = item;
  const emoji = urgencyEmoji(soonestDaysLeft(item));
  if (item.kind === 'event') return [card(conference, emoji, { countdown: formatCountdown(item) })];

  // A lone open deadline's countdown sits by the title; several, or a passed one, keep their own.
  const byTitle = item.deadlines.length === 1 && item.deadlines[0].daysLeft >= 0;
  const details = item.deadlines.map(({ deadline: { datetime, group, label }, daysLeft }) => {
    // The conference's own zone, as its website states it; local would be the server's (UTC).
    const line = `${DEADLINE_GROUP_EMOJIS[group]} ${label}: *${datetime.toFormat('MMM d, yyyy')}* (${datetime.zoneName})`;
    return byTitle ? line : `${line} · ${formatDeadlineUrgency(daysLeft)}`;
  });
  return [card(conference, emoji, { countdown: byTitle ? formatCountdown(item) : undefined, details })];
}

function card(
  conference: Conference,
  emoji: string,
  { countdown, details = [] }: { countdown?: string; details?: string[] }
): SectionBlock {
  const { id, title, full_name, place, date, sub, link } = conference;
  const lines = [
    [`${emoji} ${eventName(conference)}`, countdown].filter(Boolean).join(' · '),
    full_name !== title && full_name,
    ...details,
    `📍 ${[place, date, sub.map((s) => SUBJECT_LABELS[s] || s).join(', ')].filter(Boolean).join(' · ')}`,
    `📅 <${appUrl()}/api/calendar/${id}|Add to calendar>`,
  ];
  return { ...section(lines.filter(Boolean).join('\n')), ...(link && { accessory: websiteButton(id, link) }) };
}

/** Title and year, linked to the website when there is one. */
export function eventName({ title, year, link }: Conference): string {
  return link ? `*<${link}|${title} ${year}>*` : `*${title} ${year}*`;
}

/** Cards separated by dividers. */
export function cardList(items: ConferenceCardItem[]): KnownBlock[] {
  return items.flatMap((item, i) => [...(i === 0 ? [] : [divider]), ...buildConferenceCard(item)]);
}

/** /conf-info reply: the card (every upcoming deadline, else the latest passed one) plus note and papers. */
export function buildConferenceDetails(conference: Conference): BlockKitMessage {
  const { note, paperslink } = conference;
  const extras = [note && `ℹ️ ${note}`, paperslink && `📄 <${paperslink}|Papers>`].filter(Boolean).join('  ·  ');
  const details = extras ? [context(extras)] : [];
  const name = `${conference.title} ${conference.year}`;
  const { shown } = getCardDeadlines(conference, Infinity);

  if (shown.length === 0) {
    const noDeadline = getNoDeadlineLabel(conference);
    return {
      blocks: [card(conference, '📅', { details: [`_${noDeadline}_`] }), ...details],
      text: `${name} - ${noDeadline}`,
    };
  }

  const deadlines = shown.map((deadline) => ({ deadline, daysLeft: getDaysUntilDeadline(deadline) }));
  return {
    blocks: [...buildConferenceCard({ kind: 'deadline', conference, deadlines }), ...details],
    text: `${name} - ${shown.map((d) => d.label).join(', ')}`,
  };
}

function websiteButton(id: string, url: string): Button {
  return {
    type: 'button',
    text: { type: 'plain_text', text: '🌐 Website', emoji: true },
    url,
    action_id: `website_${id}`,
  };
}

/** Days until the card's nearest date. */
export function soonestDaysLeft(item: ConferenceCardItem): number {
  return item.kind === 'deadline' ? Math.min(...item.deadlines.map((d) => d.daysLeft)) : item.daysLeft;
}

/** Time left until the card's nearest date, e.g. "6 days left" or "starts in 1 day". */
export function formatCountdown(item: ConferenceCardItem): string {
  const daysLeft = soonestDaysLeft(item);
  return item.kind === 'deadline' ? formatDeadlineUrgency(daysLeft) : `starts ${formatEventCountdown(daysLeft)}`;
}

export function urgencyEmoji(daysLeft: number): string {
  if (daysLeft < 0) return '📅';
  if (daysLeft <= URGENCY_CONFIG.CRITICAL_DAYS) return URGENCY_EMOJIS.critical;
  if (daysLeft <= URGENCY_CONFIG.URGENT_DAYS) return URGENCY_EMOJIS.urgent;
  if (daysLeft <= URGENCY_CONFIG.UPCOMING_DAYS) return URGENCY_EMOJIS.upcoming;
  return '📅';
}

/** Days as words, exact up to two weeks; callers handle today and the past. */
function formatTimeRemaining(days: number): string {
  if (days < 14 && days !== 7) return plural(days, 'day');
  if (days < 30) return plural(Math.floor(days / 7), 'week');
  return plural(Math.floor(days / 30), 'month');
}

export function formatDeadlineUrgency(daysLeft: number): string {
  if (daysLeft < 0) return 'Expired';
  if (daysLeft === 0) return 'Due today!';
  return `${formatTimeRemaining(daysLeft)} left`;
}

export function formatEventCountdown(daysLeft: number): string {
  if (daysLeft <= 0) return 'today';
  return `in ${formatTimeRemaining(daysLeft)}`;
}
