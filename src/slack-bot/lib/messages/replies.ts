/** Replies to slash commands and buttons. */

import type { Button, SectionBlock } from '@slack/web-api';
import type { BlockKitMessage } from '@/types/slack';
import { SITE_URL } from '@/constants/routes';
import { SUBJECT_LABELS } from '@/constants/subjects';
import { COMMANDS, NOTIFICATION_CONFIG } from '../../config/constants';
import { cardList, type ConferenceCardItem } from './cards';
import { context, divider, header, plural, section } from './blocks';

const MAX_RESULTS = 10;

/** The next events under a caller-chosen title, e.g. search or subject results. */
export function buildResultList(title: string, items: ConferenceCardItem[]): BlockKitMessage {
  const count = plural(items.length, 'upcoming event');
  const subtitle = items.length > MAX_RESULTS ? `Next ${MAX_RESULTS} of ${count}` : count;
  return {
    blocks: [header(title), context(subtitle), divider, ...cardList(items.slice(0, MAX_RESULTS))],
    text: `${title}: ${count}`,
  };
}

export function buildHelpMessage(): BlockKitMessage {
  const commandList = (heading: string, group: 'find' | 'reminders') =>
    section(
      [
        `*${heading}*`,
        ...COMMANDS.filter((command) => command.group === group).map(
          ({ name, example, description }) => `\`${example ? `${name} ${example}` : name}\`  ${description}`
        ),
      ].join('\n')
    );

  return {
    blocks: [
      header('📡 LiGHT Events Radar'),
      commandList('Find events', 'find'),
      commandList('Get reminders', 'reminders'),
      context(`Only you can see the replies. Every event is also on the <${SITE_URL}|website>.`),
    ],
    text: 'LiGHT Events Radar commands',
  };
}

/** One button per subject; the interactions route answers `subject_<code>` with that subject's events. */
export function buildSubjectPicker(intro: string): BlockKitMessage {
  const elements = Object.entries(SUBJECT_LABELS).map(
    ([code, label]): Button => ({
      type: 'button',
      text: { type: 'plain_text', text: label },
      action_id: `subject_${code}`,
    })
  );
  return { blocks: [section(intro), { type: 'actions', elements }], text: intro };
}

/** Whether DM reminders are on, when they come, and the button to flip them. */
export function remindersSection(enabled: boolean): SectionBlock {
  const days = NOTIFICATION_CONFIG.REMINDER_DAYS;
  const when = `${days.slice(0, -1).join(', ')} and ${days[days.length - 1]} days before each deadline and event start`;
  const text = enabled
    ? `*🔔 Reminders are on*\nYou'll get a DM ${when}.`
    : `*🔕 Reminders are off*\nTurn them on to get a DM ${when}.`;
  return { ...section(text), accessory: remindersButton(enabled) };
}

/** Reply to /conf-settings, /conf-subscribe, /conf-unsubscribe and the button itself. */
export function buildRemindersPanel(enabled: boolean): BlockKitMessage {
  return { blocks: [remindersSection(enabled)], text: `Reminders are ${enabled ? 'on' : 'off'}` };
}

/** Flips DM reminders; the interactions route handles both action IDs. */
function remindersButton(enabled: boolean): Button {
  return {
    type: 'button',
    text: { type: 'plain_text', text: enabled ? 'Turn off' : 'Turn on', emoji: true },
    action_id: enabled ? 'disable_notifications' : 'enable_notifications',
    ...(!enabled && { style: 'primary' as const }),
  };
}

/** A plain reply: a hint, or nothing to show. */
export function buildNotice(text: string): BlockKitMessage {
  return { blocks: [section(text)], text };
}
