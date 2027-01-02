/** The daily reminder run shared by the DM and channel crons. */

import { getDeadlinesWithin, getEventStartsWithin } from '@/utils/conferenceQueries';
import { getConferences } from './conferences';
import { fitDigest, type DigestStyle } from './messages/digest';
import { postMessage } from './slackClient';
import { sendOncePerDay } from './reminderDedup';
import { isDue, loadLedger, updateLedger, type ReminderItem } from './reminderLedger';
import { classifySlackError } from './slackErrors';
import { purgeTeam } from './purgeTeam';
import { getTeamToken } from './teamStorage';
import { logger } from './logger';

export interface ReminderTarget {
  /** Channel ID, or user ID for a DM. */
  channel: string;
  /** Once-a-day dedup key, e.g. `dm:U123`. */
  key: string;
  teamId?: string;
}

export interface ReminderSummary {
  /** Deadlines and event starts due for at least one target. */
  deadlines: number;
  eventStarts: number;
  targets: number;
  sent: number;
  /** Nothing due, already sent today, or the workspace was found gone earlier in this run. */
  skipped: number;
  failed: number;
  errors?: string[];
}

/**
 * Sends every target the reminders it is due, at most one digest per day. One missed on its exact day
 * (added late, failed run, full digest) goes out on the next run. A workspace Slack reports as gone is
 * purged and a gone target dropped; other failures are counted and retried on the next run.
 */
export async function runReminderJob(job: {
  name: string;
  reminderDays: readonly number[];
  digest: DigestStyle;
  loadTargets: () => Promise<ReminderTarget[]>;
  dropTarget: (target: ReminderTarget) => Promise<unknown>;
}): Promise<ReminderSummary> {
  const conferences = await getConferences();
  const { reminderDays } = job;
  const horizon = Math.max(...reminderDays);
  const deadlines = getDeadlinesWithin(conferences, horizon);
  const eventStarts = getEventStartsWithin(conferences, horizon);
  const items = [...deadlines, ...eventStarts];

  const targets = await job.loadTargets();
  const summary: ReminderSummary = {
    deadlines: 0,
    eventStarts: 0,
    targets: targets.length,
    sent: 0,
    skipped: 0,
    failed: 0,
  };
  const dueItems = new Set<ReminderItem>();
  const goneTeams = new Set<string>();
  const errors: string[] = [];

  for (const target of targets) {
    // SLACK_BOT_TOKEN targets have no team ID and share one token.
    const team = target.teamId ?? 'default';
    if (goneTeams.has(team)) {
      summary.skipped++;
      continue;
    }

    try {
      const ledger = await loadLedger(target.key, items, reminderDays);
      const isDueHere = (item: ReminderItem) => isDue(item, ledger, reminderDays);
      const due = { deadlines: deadlines.filter(isDueHere), eventStarts: eventStarts.filter(isDueHere) };
      const dueHere = [...due.deadlines, ...due.eventStarts];
      dueHere.forEach((item) => dueItems.add(item));
      if (dueHere.length === 0) {
        summary.skipped++;
        await updateLedger(target.key, ledger, items, [], reminderDays);
        continue;
      }

      const { message, shown } = fitDigest({ ...job.digest, ...due, date: new Date() });
      const sent = await sendOncePerDay(target.key, () => postMessage(target.channel, message, target.teamId));
      if (!sent) {
        summary.skipped++;
        continue;
      }
      summary.sent++;
      // The post is out: a failure here only means it may repeat tomorrow.
      await updateLedger(target.key, ledger, items, shown, reminderDays).catch((error) =>
        logger.error('Reminder not recorded', { job: job.name, target: target.key, error })
      );
    } catch (error) {
      summary.failed++;
      errors.push(`${target.key}: ${error instanceof Error ? error.message : String(error)}`);
      const failure = classifySlackError(error);
      logger.error('Reminder failed', { job: job.name, target: target.key, teamId: target.teamId, failure, error });

      try {
        if (failure === 'team_gone') {
          goneTeams.add(team);
          // A revoked SLACK_BOT_TOKEN is a config problem, not an uninstall: only OAuth installs are purged.
          if (target.teamId && (await getTeamToken(target.teamId))) await purgeTeam(target.teamId);
        } else if (failure === 'target_gone') {
          await job.dropTarget(target);
        }
      } catch (cleanupError) {
        logger.error('Reminder cleanup failed', { job: job.name, target: target.key, error: cleanupError });
      }
    }
  }

  summary.deadlines = deadlines.filter((item) => dueItems.has(item)).length;
  summary.eventStarts = eventStarts.filter((item) => dueItems.has(item)).length;
  logger.info('Reminder job finished', { job: job.name, ...summary });
  return errors.length > 0 ? { ...summary, errors } : summary;
}
