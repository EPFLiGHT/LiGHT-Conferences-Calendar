/** Slack bot settings and the slash command catalog. Pure data, so client pages can import it. */

export const NOTIFICATION_CONFIG = {
  /** Days before a deadline or event start that DM reminders go out (channels: CHANNEL_REMINDER_DAYS). */
  REMINDER_DAYS: [30, 7, 3],
  MAX_CONFERENCES_PER_MESSAGE: 10,
  CACHE_TTL_SECONDS: 300,
} as const;

interface CommandInfo {
  name: string;
  args?: string;
  description: string;
  /** Sample argument shown in /conf-help. */
  example?: string;
  /** Section of /conf-help, which does not list itself. */
  group?: 'find' | 'reminders';
}

const COMMAND_LIST = [
  { name: '/conf-upcoming', group: 'find', description: "See what's coming up next" },
  { name: '/conf-search', args: '<name or place>', group: 'find', description: 'Search by name, city or country', example: 'geneva' },
  {
    name: '/conf-subject',
    args: '<subject>',
    group: 'find',
    description: 'Browse the events of one subject',
    example: 'global health',
  },
  {
    name: '/conf-info',
    args: '<name>',
    group: 'find',
    description: 'Get every deadline and link of one event',
    example: 'ICML',
  },
  { name: '/conf-subscribe', group: 'reminders', description: 'Turn on reminders in your DMs' },
  { name: '/conf-unsubscribe', group: 'reminders', description: 'Turn reminders off' },
  { name: '/conf-settings', group: 'reminders', description: 'Check whether reminders are on' },
  { name: '/conf-help', description: 'Show all commands' },
] as const satisfies readonly CommandInfo[];

/** Every slash command in help order; commands/index.ts binds a handler to each name. */
export const COMMANDS: readonly CommandInfo[] = COMMAND_LIST;

export type CommandName = (typeof COMMAND_LIST)[number]['name'];

export const commandUsage = ({ name, args }: CommandInfo): string => (args ? `${name} ${args}` : name);

/** Usage to description, for the install page. */
export const COMMAND_DESCRIPTIONS: Record<string, string> = Object.fromEntries(
  COMMANDS.map((command) => [commandUsage(command), command.description])
);

export const URGENCY_CONFIG = {
  CRITICAL_DAYS: 3,
  URGENT_DAYS: 7,
  UPCOMING_DAYS: 30,
} as const;

export const URGENCY_EMOJIS = {
  critical: '🔴',
  urgent: '🟡',
  upcoming: '🟢',
} as const;
