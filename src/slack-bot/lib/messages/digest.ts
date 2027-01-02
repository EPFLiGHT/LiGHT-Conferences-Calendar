/** One digest layout for the daily channel post, the daily DM and /conf-upcoming. */

import type { KnownBlock } from '@slack/web-api';
import type { BlockKitMessage } from '@/types/slack';
import { NOTIFICATION_CONFIG } from '../../config/constants';
import {
  cardList,
  formatCountdown,
  groupDeadlineItems,
  soonestDaysLeft,
  type ConferenceCardItem,
  type DeadlineItem,
  type EventStartItem,
} from './cards';
import { context, divider, header, section } from './blocks';

export interface DigestStyle {
  /** Header and notification text when nothing is coming up. */
  title: string;
  footer: string;
}

export const CHANNEL_DIGEST: DigestStyle = {
  title: '📅 Conference Update',
  footer: '💡 New here? Type `/conf-help`. Want reminders in your DMs? `/conf-subscribe`',
};

export const DM_DIGEST: DigestStyle = {
  title: '🔔 Your deadline reminder',
  footer: '💡 View your settings with `/conf-settings` · stop with `/conf-unsubscribe`',
};

const SLACK_MAX_BLOCKS = 50;
const NOTIFICATION_EVENTS = 3;

type DigestParams = DigestStyle & {
  deadlines: DeadlineItem[];
  eventStarts: EventStartItem[];
  date: Date;
  maxItems?: number;
};

export function buildDigest(params: DigestParams): BlockKitMessage {
  return fitDigest(params).message;
}

/**
 * The digest, with fewer cards per section when the full list would exceed Slack's block limit,
 * and the items it has a card for.
 */
export function fitDigest(params: DigestParams): { message: BlockKitMessage; shown: Array<DeadlineItem | EventStartItem> } {
  let maxItems = params.maxItems ?? NOTIFICATION_CONFIG.MAX_CONFERENCES_PER_MESSAGE;
  let message = renderDigest(params, maxItems);
  while (message.blocks.length > SLACK_MAX_BLOCKS && maxItems > 1) {
    message = renderDigest(params, --maxItems);
  }
  const cards = groupDeadlineItems(params.deadlines).slice(0, maxItems);
  const shown = [
    ...cards.flatMap(({ conference, deadlines }) => deadlines.map((d) => ({ conference, ...d }))),
    ...params.eventStarts.slice(0, maxItems),
  ];
  return { message, shown };
}

function renderDigest(params: DigestParams, maxItems: number): BlockKitMessage {
  const { title, footer, deadlines, eventStarts, date } = params;
  const dateLine = context(formatDigestDate(date));

  // Each section opens with its own header; the date sits under the first one.
  const digestSection = (heading: string, items: ConferenceCardItem[], first: boolean): KnownBlock[] => [
    header(heading),
    ...(first ? [dateLine, divider] : []),
    ...cardList(items.slice(0, maxItems)),
    ...(items.length > maxItems
      ? [context(`_+ ${items.length - maxItems} more tomorrow. Type \`/conf-upcoming\` for the next ones_`)]
      : []),
  ];

  const sections: Array<[string, ConferenceCardItem[]]> = [];
  if (deadlines.length > 0) {
    sections.push(['⏳ Deadlines approaching', groupDeadlineItems(deadlines).map((card) => ({ kind: 'deadline' as const, ...card }))]);
  }
  if (eventStarts.length > 0) {
    sections.push(['🎟️ Starting soon', eventStarts.map((e) => ({ kind: 'event' as const, ...e }))]);
  }
  const body: KnownBlock[] =
    sections.length > 0
      ? sections.flatMap(([heading, items], i) => [...(i === 0 ? [] : [divider]), ...digestSection(heading, items, i === 0)])
      : [header(title), dateLine, divider, section('✨ Nothing coming up right now. Check back later!')];

  return {
    blocks: [...body, divider, context(footer)],
    text: notificationText(sections.flatMap(([, items]) => items)) || title,
  };
}

/** The soonest events by name, e.g. "MICCAI: 6 days left, ICML: 13 days left and 2 more". */
function notificationText(items: ConferenceCardItem[]): string {
  const soonest = [...items].sort((a, b) => soonestDaysLeft(a) - soonestDaysLeft(b));
  const named = soonest.slice(0, NOTIFICATION_EVENTS).map((item) => `${item.conference.title}: ${formatCountdown(item)}`);
  const more = items.length - named.length;
  return named.join(', ') + (more > 0 ? ` and ${more} more` : '');
}

function formatDigestDate(date: Date): string {
  return date.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
}
