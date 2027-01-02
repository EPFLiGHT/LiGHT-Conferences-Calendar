import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { resetKv } from '@/slack-bot/testing/fakeKv';
import { SIGNING_SECRET, slashCommand } from '@/slack-bot/testing/slackRequest';
import { conference } from '@/slack-bot/testing/fixtures';

const { fetchEvents } = vi.hoisted(() => ({ fetchEvents: vi.fn() }));

vi.mock('@/slack-bot/lib/kv', async () => ({ kv: (await import('@/slack-bot/testing/fakeKv')).fakeKv }));
vi.mock('@/utils/eventData', () => ({ fetchEvents }));

import { POST } from './route';

async function reply(command: string, text = ''): Promise<{ text: string; response_type: string }> {
  const res = await POST(slashCommand(command, text));
  expect(res.status).toBe(200);
  return res.json();
}

describe('slash commands', () => {
  beforeEach(() => {
    resetKv();
    fetchEvents.mockReset();
    vi.stubEnv('SLACK_SIGNING_SECRET', SIGNING_SECRET);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it('tells the user when loading conference data timed out', async () => {
    fetchEvents.mockRejectedValue(new DOMException('The operation timed out.', 'TimeoutError'));

    const body = await reply('/conf-upcoming');

    expect(body.text).toContain('taking longer than usual');
    expect(body.response_type).toBe('ephemeral');
  });

  it('answers any other failure with the generic error', async () => {
    fetchEvents.mockRejectedValue(new Error('HTTP 503'));

    const body = await reply('/conf-search', 'cvpr');

    expect(body.text).toContain('Something went wrong');
    expect(body.response_type).toBe('ephemeral');
  });

  it('points unknown commands at /conf-help', async () => {
    const body = await reply('/conf-nope');

    expect(body.text).toContain('/conf-help');
    expect(body.response_type).toBe('ephemeral');
  });

  describe('with events', () => {
    const replyText = async (command: string, text?: string) => JSON.stringify(await reply(command, text));

    beforeEach(() => {
      fetchEvents.mockResolvedValue([
        conference({ id: 'pets99', year: 2099, start: '2099-07-20' }),
        conference({ id: 'chil20', title: 'CHIL', year: 2020, full_name: 'Health and Learning', start: '2020-06-01', sub: ['ML'] }),
      ]);
    });

    it('offers the subjects when none or an unknown one is given', async () => {
      expect(await replyText('/conf-subject')).toContain('subject_ML');
      const unknown = await replyText('/conf-subject', 'cooking');
      expect(unknown).toContain('cooking');
      expect(unknown).toContain('subject_ML');
    });

    it('lists a subject by its name', async () => {
      expect(await replyText('/conf-subject', 'security')).toContain('PETS 2099');
    });

    it('says when a search only finds past events, and where to see the last one', async () => {
      const text = await replyText('/conf-search', 'chil');
      expect(text).toContain('Nothing upcoming');
      expect(text).toContain('/conf-info CHIL 2020');
    });

    it('answers /conf-info with a search when it cannot tell which event is meant', async () => {
      expect(await replyText('/conf-info', 'h')).toContain('Results for');
      expect(await replyText('/conf-info', 'nope')).toContain('No event matches');
    });

    it.each(['/conf-search', '/conf-info'])('%s without a name shows an example', async (command) => {
      const text = await replyText(command);
      expect(text).toContain(`${command} `);
      expect(text).not.toContain('Error');
    });

    it('confirms reminders with a button to undo', async () => {
      expect(await replyText('/conf-subscribe')).toContain('disable_notifications');
      expect(await replyText('/conf-settings')).toContain('Reminders are on');
      expect(await replyText('/conf-unsubscribe')).toContain('enable_notifications');
    });
  });
});
