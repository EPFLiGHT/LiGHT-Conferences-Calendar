import type { NextResponse } from 'next/server';
import { withSlackMiddleware } from '@/slack-bot/lib/middleware';
import { acknowledgeResponse, ephemeralReply, successResponse, type EphemeralReply } from '@/slack-bot/lib/responses';
import { handleSubject } from '@/slack-bot/commands/subject';
import { buildNotice, buildRemindersPanel } from '@/slack-bot/lib/messages/replies';
import { enableNotifications, disableNotifications } from '@/slack-bot/lib/userPreferences';
import { appUrl } from '@/slack-bot/lib/appUrl';
import { publishHome } from '@/slack-bot/lib/appHome';
import { logger } from '@/slack-bot/lib/logger';
import type { SlackInteractionPayload } from '@/types/slack-payloads';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const RESPONSE_URL_TIMEOUT_MS = 3000;

// Reminders already posted carry action buttons `calendar_<id>`, which still need a reply with the link.
const LEGACY_CALENDAR_PREFIX = 'calendar_';
const SUBJECT_PREFIX = 'subject_';

/** The reply to a button click, or null when the click needs only an acknowledgement (link buttons). */
async function replyToAction(actionId: string, userId: string, teamId?: string): Promise<EphemeralReply | null> {
  if (actionId === 'enable_notifications') {
    return ephemeralReply(buildRemindersPanel((await enableNotifications(userId, teamId)).notificationsEnabled), true);
  }
  if (actionId === 'disable_notifications') {
    return ephemeralReply(buildRemindersPanel((await disableNotifications(userId)).notificationsEnabled), true);
  }
  if (actionId.startsWith(SUBJECT_PREFIX)) {
    return ephemeralReply(await handleSubject({ text: actionId.slice(SUBJECT_PREFIX.length) }), false);
  }
  if (actionId.startsWith(LEGACY_CALENDAR_PREFIX)) {
    const calendarUrl = `${appUrl()}/api/calendar/${actionId.slice(LEGACY_CALENDAR_PREFIX.length)}`;
    return ephemeralReply(
      buildNotice(`📅 <${calendarUrl}|Download the calendar file>, then open it with your calendar app.`),
      false
    );
  }
  return null;
}

async function handleHomeAction(actionId: string, userId: string, teamId?: string): Promise<void> {
  const toggle =
    actionId === 'enable_notifications'
      ? () => enableNotifications(userId, teamId)
      : actionId === 'disable_notifications'
        ? () => disableNotifications(userId)
        : null;
  if (!toggle) return;
  try {
    await publishHome(userId, teamId, await toggle());
  } catch (error) {
    logger.error('Home tab action failed', { actionId, userId, teamId, error });
  }
}

async function handleInteraction(payload: SlackInteractionPayload, teamId?: string): Promise<NextResponse> {
  const actionId = payload.actions?.[0]?.action_id;
  if (payload.type !== 'block_actions' || !actionId) return acknowledgeResponse();

  const userId = payload.user.id;
  if (payload.view?.type === 'home') {
    await handleHomeAction(actionId, userId, teamId);
    return acknowledgeResponse();
  }

  let reply: EphemeralReply | null;
  try {
    reply = await replyToAction(actionId, userId, teamId);
  } catch (error) {
    logger.error('Button action failed', { actionId, userId, teamId, error });
    reply = ephemeralReply(buildNotice('❌ Something went wrong. Please try again in a moment.'), false);
  }
  if (!reply) return acknowledgeResponse();

  if (!payload.response_url) return successResponse(reply);
  try {
    await fetch(payload.response_url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(reply),
      signal: AbortSignal.timeout(RESPONSE_URL_TIMEOUT_MS),
    });
  } catch (error) {
    logger.warn('Reply via response_url failed', { actionId, error });
  }
  return acknowledgeResponse();
}

export const POST = withSlackMiddleware<SlackInteractionPayload>('form', handleInteraction);
