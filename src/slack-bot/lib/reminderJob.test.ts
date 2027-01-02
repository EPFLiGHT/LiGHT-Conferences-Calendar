import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Settings } from 'luxon';
import type { Conference } from '@/types/conference';
import { fakeKv, resetKv } from '@/slack-bot/testing/fakeKv';
import { conference } from '@/slack-bot/testing/fixtures';

const { send, data } = vi.hoisted(() => ({
  send: vi.fn<(...args: unknown[]) => Promise<void>>(),
  data: { conferences: [] as unknown[] },
}));

vi.mock('./kv', async () => ({ kv: (await import('@/slack-bot/testing/fakeKv')).fakeKv }));
vi.mock('./conferences', () => ({ getConferences: async () => data.conferences }));
vi.mock('./slackClient', async (importOriginal) => ({ ...(await importOriginal<object>()), postMessage: send }));

import { runReminderJob } from './reminderJob';
import { CHANNEL_DIGEST } from './messages/digest';

const paperDue = (id: string, date: string, time = '23:59') =>
  conference({ id, deadlines: [{ type: 'paper', due: `${date} ${time}` }] });

/** Runs the job at 09:00 UTC on a January 2026 day. */
async function runOn(day: number) {
  vi.setSystemTime(new Date(Date.UTC(2026, 0, day, 9)));
  return runReminderJob({
    name: 'test',
    reminderDays: [30, 7, 3],
    digest: CHANNEL_DIGEST,
    loadTargets: async () => [{ channel: 'C1', key: 'channel:C1' }],
    dropTarget: async () => {},
  });
}

/** Ids of the events posted by that day's run. */
async function postedOn(day: number): Promise<string[]> {
  send.mockClear();
  await runOn(day);
  return [...JSON.stringify(send.mock.calls).matchAll(/\/api\/calendar\/([^|]+)\|/g)].map((m) => m[1]);
}

describe('runReminderJob', () => {
  let prevZone: typeof Settings.defaultZone;

  beforeEach(() => {
    resetKv();
    send.mockReset();
    send.mockResolvedValue(undefined);
    data.conferences = [] as Conference[];
    prevZone = Settings.defaultZone;
    Settings.defaultZone = 'utc';
    vi.useFakeTimers({ toFake: ['Date'] });
    for (const method of ['log', 'warn', 'error'] as const) vi.spyOn(console, method).mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    Settings.defaultZone = prevZone;
  });

  it('posts a known deadline on its reminder days only', async () => {
    data.conferences = [paperDue('conf', '2026-02-01')];
    const posted: number[] = [];
    for (let day = 1; day <= 32; day++) if ((await postedOn(day)).length > 0) posted.push(day);
    // 30, 7 and 3 days before February 1.
    expect(posted).toEqual([2, 25, 29]);
  });

  it('posts a deadline added between reminder days on the next run, once', async () => {
    await runOn(6);
    data.conferences = [paperDue('late', '2026-02-01')];
    expect(await postedOn(7)).toEqual(['late']);
    expect(await postedOn(8)).toEqual([]);
    expect(await postedOn(25)).toEqual(['late']);
  });

  it('posts an event added between reminder days on the next run, once', async () => {
    await runOn(6);
    data.conferences = [conference({ id: 'summit', start: '2026-02-01' })];
    expect(await postedOn(7)).toEqual(['summit']);
    expect(await postedOn(8)).toEqual([]);
  });

  it('makes up for a failed run the next day', async () => {
    data.conferences = [paperDue('conf', '2026-02-01')];
    send.mockRejectedValueOnce(new Error('ratelimited'));
    expect((await runOn(25)).failed).toBe(1);
    expect(await postedOn(26)).toEqual(['conf']);
    expect(await postedOn(27)).toEqual([]);
  });

  it('starts a new target on the exact reminder days, without the backlog', async () => {
    data.conferences = [paperDue('conf', '2026-02-01'), paperDue('exact', '2026-01-14')];
    expect(await postedOn(7)).toEqual(['exact']);
    expect(await postedOn(8)).toEqual([]);
    expect(await postedOn(25)).toEqual(['conf']);
  });

  it('holds a late addition back when its next reminder day is tomorrow', async () => {
    await runOn(23);
    data.conferences = [paperDue('late', '2026-02-01')];
    expect(await postedOn(24)).toEqual([]);
    expect(await postedOn(25)).toEqual(['late']);
  });

  it('posts the cards that did not fit on the next run', async () => {
    await runOn(6);
    data.conferences = Array.from({ length: 12 }, (_, i) => paperDue(`c${i}`, '2026-02-01'));
    const first = await postedOn(7);
    const second = await postedOn(8);
    expect(first).toHaveLength(10);
    expect([...first, ...second].sort()).toEqual(data.conferences.map((c) => (c as Conference).id).sort());
    expect(await postedOn(9)).toEqual([]);
  });

  it('posts a deadline again when its date moves, not when its time is corrected', async () => {
    data.conferences = [paperDue('conf', '2026-01-14')];
    expect(await postedOn(7)).toEqual(['conf']);
    data.conferences = [paperDue('conf', '2026-01-14', '17:00')];
    expect(await postedOn(8)).toEqual([]);
    data.conferences = [paperDue('conf', '2026-01-24')];
    expect(await postedOn(9)).toEqual(['conf']);
  });

  it('counts a post as sent when it cannot be recorded afterwards', async () => {
    data.conferences = [paperDue('conf', '2026-02-01')];
    await runOn(24);
    send.mockImplementationOnce(async () => {
      vi.spyOn(fakeKv, 'set').mockRejectedValueOnce(new Error('redis down'));
    });
    expect(await runOn(25)).toMatchObject({ sent: 1, failed: 0 });
    // The once-a-day marker stays, so a second run that day does not repeat it.
    expect(await postedOn(25)).toEqual([]);
  });
});
