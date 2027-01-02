import type { BlockKitMessage } from '@/types/slack';
import {
  defaultPreferences,
  disableNotifications,
  enableNotifications,
  getUserPreferences,
} from '../lib/userPreferences';
import { buildRemindersPanel } from '../lib/messages/replies';
import type { CommandContext } from './index';

/** /conf-subscribe */
export async function handleSubscribe({ userId, teamId }: CommandContext): Promise<BlockKitMessage> {
  return buildRemindersPanel((await enableNotifications(userId, teamId)).notificationsEnabled);
}

/** /conf-unsubscribe */
export async function handleUnsubscribe({ userId }: CommandContext): Promise<BlockKitMessage> {
  return buildRemindersPanel((await disableNotifications(userId)).notificationsEnabled);
}

/** /conf-settings */
export async function handleSettings({ userId }: CommandContext): Promise<BlockKitMessage> {
  const prefs = (await getUserPreferences(userId)) ?? defaultPreferences(userId);
  return buildRemindersPanel(prefs.notificationsEnabled);
}
