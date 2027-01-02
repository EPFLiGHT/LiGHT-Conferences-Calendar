import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { DateTime } from 'luxon';
import {
  buildConferenceCard,
  buildConferenceDetails,
  cardList,
  formatDeadlineUrgency,
  formatEventCountdown,
  groupDeadlineItems,
  upcomingCards,
  type ConferenceCardItem,
} from './cards';
import { URGENCY_EMOJIS } from '../../config/constants';
import type { Conference } from '@/types/conference';
import type { DeadlineType } from '@/constants/deadlineTypes';
import {
  conference,
  deadlineCard,
  deadlineInfo as info,
  sectionText,
  typedDeadlineItem as item,
} from '@/slack-bot/testing/fixtures';

const website = (blocks: any[]) => blocks[0].accessory;

describe('buildConferenceCard: deadline', () => {
  const card = (overrides: Partial<Conference> = {}, daysLeft = 1) => {
    const conf = conference({ timezone: 'UTC-12', date: 'July 20-25, 2026', ...overrides });
    return buildConferenceCard({
      kind: 'deadline',
      conference: conf,
      deadlines: [{ deadline: info('paper', '2026-03-01 23:59'), daysLeft }],
    });
  };

  beforeEach(() => {
    vi.stubEnv('APP_URL', '');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('reads title and time left, full name, deadline, where and when, calendar link', () => {
    expect(sectionText(card()).split('\n')).toEqual([
      '🔴 *<https://petsymposium.org|PETS 2026>* · 1 day left',
      'Privacy Enhancing Technologies Symposium',
      '📝 Full paper: *Mar 1, 2026* (UTC-12)',
      '📍 Verona, Italy · July 20-25, 2026 · Security',
      '📅 <https://conferences-calendar.vercel.app/api/calendar/pets25|Add to calendar>',
    ]);
  });

  it('skips a full name that only repeats the title', () => {
    expect(sectionText(card({ full_name: 'PETS' })).split('\n')[1]).toContain('Full paper');
  });

  it('opens the website from a button beside the text', () => {
    expect(website(card())).toMatchObject({ url: 'https://petsymposium.org', text: { text: '🌐 Website' } });
  });

  it('has no button and a plain title without a website', () => {
    const blocks = card({ link: undefined });
    expect(website(blocks)).toBeUndefined();
    expect(sectionText(blocks)).toContain('*PETS 2026* · 1 day left');
  });

  it('marks a passed deadline as expired on its own line, not the event', () => {
    const [title, , deadline] = sectionText(card({}, -1)).split('\n');
    expect(title).not.toContain('Expired');
    expect(title.startsWith('📅')).toBe(true);
    expect(deadline).toBe('📝 Full paper: *Mar 1, 2026* (UTC-12) · Expired');
  });
});

describe('deadline cards with several deadlines', () => {
  const ghf = conference({ id: 'ghf26', title: 'GHF', timezone: 'UTC-12' });
  const a = conference({ id: 'a26', title: 'A' });
  const b = conference({ id: 'b26', title: 'B' });
  const ghfWith = (...deadlines: Array<[DeadlineType, string]>) =>
    conference({ id: 'ghf26', title: 'GHF', timezone: 'UTC-12', deadlines: deadlines.map(([type, due]) => ({ type, due })) });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('lists each deadline on its own line with its group emoji and time left', () => {
    const text = sectionText(buildConferenceCard({ kind: 'deadline', conference: ghf, deadlines: [
      { deadline: info('poster', '2026-09-15 23:59'), daysLeft: 3 },
      { deadline: info('early_registration', '2026-10-14 23:59'), daysLeft: 32 },
    ] }));
    expect(text).toContain('📝 Poster abstract: *Sep 15, 2026* (UTC-12) · 3 days left');
    expect(text).toContain('🎫 Early-bird registration: *Oct 14, 2026* (UTC-12) · 1 month left');
    expect(text.startsWith(URGENCY_EMOJIS.critical)).toBe(true);
  });

  it('groups deadlines by event in first-appearance order', () => {
    const grouped = groupDeadlineItems([item(a, 'poster', 3), item(b, 'paper', 7), item(a, 'grant', 30)]);
    expect(grouped.map((g) => [g.conference.id, g.deadlines.map((d) => d.deadline.type)])).toEqual([
      ['a26', ['poster', 'grant']], ['b26', ['paper']],
    ]);
  });

  it('/conf-info lists every upcoming deadline, else the latest passed one', () => {
    vi.useFakeTimers({ now: new Date('2026-10-01T00:00:00Z') });
    const upcoming = JSON.stringify(buildConferenceDetails(ghfWith(['poster', '2026-09-15 23:59'], ['early_registration', '2026-10-14 23:59'], ['presenter_registration', '2026-10-30 23:59'])).blocks);
    expect(upcoming).toContain('Early-bird registration');
    expect(upcoming).toContain('Presenter registration');
    expect(upcoming).not.toContain('Poster abstract');
    vi.setSystemTime(new Date('2026-12-01T00:00:00Z'));
    expect(JSON.stringify(buildConferenceDetails(ghfWith(['poster', '2026-09-15 23:59'])).blocks)).toContain('Expired');
  });
});

describe('buildConferenceCard: event', () => {
  it('reads title and countdown, full name, where and when, calendar link', () => {
    const lines = sectionText(
      buildConferenceCard({
        kind: 'event',
        conference: conference({ sub: ['SEC', 'UNKNOWN_CODE'], date: 'June 22-26, 2026' }),
        start: DateTime.fromISO('2026-06-22T00:00:00'),
        daysLeft: 7,
      })
    ).split('\n');
    expect(lines[0]).toBe('🟡 *<https://petsymposium.org|PETS 2026>* · starts in 1 week');
    expect(lines[1]).toBe('Privacy Enhancing Technologies Symposium');
    expect(lines[2]).toBe('📍 Verona, Italy · June 22-26, 2026 · Security, UNKNOWN_CODE');
    expect(lines).toHaveLength(4);
  });
});

describe('cardList', () => {
  it('separates cards with dividers', () => {
    const items = ['a', 'b', 'c'].map((id) => deadlineCard(id, 3));
    expect(cardList(items).map((b) => b.type)).toEqual(['section', 'divider', 'section', 'divider', 'section']);
  });
});

describe('buildConferenceDetails', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-02-01T00:00:00Z'), toFake: ['Date'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const paper = { deadlines: [{ type: 'paper' as const, due: '2026-03-01 12:00' }] };

  it('adds the note and the papers link under the card', () => {
    const msg = buildConferenceDetails(conference({ ...paper, note: 'Hybrid', paperslink: 'https://x/papers' }));
    expect(sectionText(msg.blocks)).toContain('Mar 1, 2026');
    expect(msg.blocks[1]).toMatchObject({
      type: 'context',
      elements: [{ text: 'ℹ️ Hybrid  ·  📄 <https://x/papers|Papers>' }],
    });
  });

  it('is just the card without a note or papers', () => {
    expect(buildConferenceDetails(conference(paper)).blocks.map((b) => b.type)).toEqual(['section']);
  });

  it('explains a missing deadline in the card', () => {
    const msg = buildConferenceDetails(conference({ deadline_status: 'tba' }));
    expect(msg.text).toBe('PETS 2026 - Deadline to be announced');
    const text = sectionText(msg.blocks);
    expect(text).toContain('_Deadline to be announced_');
    expect(text).toContain('Privacy Enhancing Technologies Symposium');
  });
});

describe('formatDeadlineUrgency', () => {
  it('handles past, today, and future', () => {
    expect(formatDeadlineUrgency(-1)).toBe('Expired');
    expect(formatDeadlineUrgency(0)).toBe('Due today!');
    expect(formatDeadlineUrgency(1)).toBe('1 day left');
    expect(formatDeadlineUrgency(3)).toBe('3 days left');
    expect(formatDeadlineUrgency(7)).toBe('1 week left');
    expect(formatDeadlineUrgency(12)).toBe('12 days left');
    expect(formatDeadlineUrgency(14)).toBe('2 weeks left');
    expect(formatDeadlineUrgency(45)).toBe('1 month left');
  });
});

describe('formatEventCountdown', () => {
  it('handles today and future', () => {
    expect(formatEventCountdown(0)).toBe('today');
    expect(formatEventCountdown(1)).toBe('in 1 day');
    expect(formatEventCountdown(7)).toBe('in 1 week');
  });
});


describe('upcomingCards', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-11-19T12:00:00Z'), toFake: ['Date'] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const open = conference({ id: 'open', start: '2027-05-01', deadlines: [{ type: 'paper', due: '2027-01-10 23:59' }] });
  const sooner = conference({ id: 'sooner', start: '2027-06-01', deadlines: [{ type: 'paper', due: '2026-12-01 23:59' }] });
  const attendance = conference({ id: 'attendance', start: '2027-06-21', deadline_status: 'attendance' });
  const closed = conference({ id: 'closed', start: '2027-03-01', deadlines: [{ type: 'paper', due: '2026-10-01 23:59' }] });
  const past = conference({ id: 'past', start: '2026-06-01', deadlines: [{ type: 'paper', due: '2026-02-01 23:59' }] });
  const ids = (items: ConferenceCardItem[]) => items.map((i) => `${i.kind}:${i.conference.id}`);

  it('keeps events with no open deadline that are still ahead, after the open deadlines', () => {
    expect(ids(upcomingCards([attendance, open, past, closed, sooner]))).toEqual([
      'deadline:sooner',
      'deadline:open',
      'event:closed',
      'event:attendance',
    ]);
  });
});
