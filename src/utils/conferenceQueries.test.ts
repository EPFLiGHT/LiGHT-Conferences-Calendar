import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { DateTime, Settings } from 'luxon';
import {
  searchConferences,
  getUpcomingEvents,
  getEventStartsWithin,
  getDeadlinesWithin,
  getDaysUntilDeadline,
  sortConferences,
  isPastEvent,
} from '@/utils/conferenceQueries';
import { getNextDeadline } from '@/utils/parser';
import type { Conference } from '@/types/conference';

function conf(id: string, start?: string): Conference {
  return {
    id,
    title: id,
    year: 2026,
    full_name: id,
    sub: ['ML'],
    type: 'conference',
    ...(start ? { start } : {}),
  } as Conference;
}

describe('searchConferences', () => {
  const at = (id: string, place?: string, full_name = id) => ({ ...conf(id), place, full_name });
  const events = [
    at('GDHD', 'Geneva, Switzerland', 'Geneva Digital Health Day'),
    at('WHA', 'Geneva, Switzerland', 'World Health Assembly'),
    at('WHX', 'Nairobi, Kenya'),
    at('CVPR', 'Denver, Colorado, United States'),
    at('PSB', 'Big Island, Hawaii, USA'),
    at('ICLR', 'Montréal, Canada'),
    at('TBA'),
  ];
  const found = (query: string) => searchConferences(events, query).map((c) => c.id);

  it('matches title, year and full name, ignoring case and spaces', () => {
    expect(found('cvpr 2026')).toEqual(['CVPR']);
    expect(found('digitalhealth')).toEqual(['GDHD']);
    expect(found('')).toHaveLength(events.length);
  });

  it('matches the city and the country', () => {
    expect(found('geneva')).toEqual(['GDHD', 'WHA']);
    expect(found('Geneva, Switzerland')).toEqual(['GDHD', 'WHA']);
    expect(found('kenya')).toEqual(['WHX']);
    expect(found('big island')).toEqual(['PSB']);
  });

  it('matches a place from the start of a word only, so "ai" does not find Nairobi', () => {
    expect(found('nair')).toEqual(['WHX']);
    expect(found('ai')).toEqual([]);
    expect(found('robi')).toEqual([]);
  });

  it('finds a country by either of its names', () => {
    for (const query of ['USA', 'US', 'united states']) expect(found(query)).toEqual(['CVPR', 'PSB']);
  });

  it('ignores accents', () => {
    expect(found('montreal')).toEqual(['ICLR']);
  });

  it('finds nothing in places for a query of symbols', () => {
    expect(found('?!')).toEqual([]);
  });
});

// A conference whose paper deadline is `days` and a half out from now (UTC).
function confDeadlineInDays(id: string, days: number): Conference {
  const deadline = DateTime.now().setZone('utc').plus({ days, hours: 12 }).toFormat('yyyy-MM-dd HH:mm');
  return {
    id,
    title: id,
    year: 2026,
    full_name: id,
    sub: ['ML'],
    type: 'conference',
    timezone: 'utc',
    deadlines: [{ type: 'paper', due: deadline }],
  } as Conference;
}

// ISO date string `days` away from today (local), e.g. iso(2) === day after tomorrow.
const iso = (days: number) => DateTime.now().plus({ days }).toISODate() as string;

describe('getUpcomingEvents', () => {
  it('excludes conferences without a start date', () => {
    expect(getUpcomingEvents([conf('no-start')])).toEqual([]);
  });

  it('excludes events whose start is already in the past', () => {
    expect(getUpcomingEvents([conf('past', iso(-5))])).toEqual([]);
  });

  it('includes today and future starts, soonest first', () => {
    const result = getUpcomingEvents([
      conf('far', iso(20)),
      conf('soon', iso(2)),
      conf('today', iso(0)),
    ]);
    expect(result.map((e) => e.conference.id)).toEqual(['today', 'soon', 'far']);
  });

  it('respects the limit', () => {
    const result = getUpcomingEvents(
      [conf('a', iso(1)), conf('b', iso(2)), conf('c', iso(3))],
      2
    );
    expect(result.map((e) => e.conference.id)).toEqual(['a', 'b']);
  });

  it('reports a non-negative daysLeft for upcoming events', () => {
    const [event] = getUpcomingEvents([conf('x', iso(5))]);
    expect(event.daysLeft).toBeGreaterThanOrEqual(0);
  });
});

describe('event start day counts across timezones', () => {
  const ZONES = ['UTC-12', 'America/Los_Angeles', 'America/New_York', 'utc', 'Europe/Paris', 'Asia/Tokyo'];
  let prevZone: typeof Settings.defaultZone;

  // Vercel's daily cron: 09:00 UTC, three days before an Oct 5 start.
  beforeEach(() => {
    prevZone = Settings.defaultZone;
    Settings.defaultZone = 'utc';
    vi.useFakeTimers({ now: new Date('2026-10-02T09:00:00Z') });
  });

  afterEach(() => {
    vi.useRealTimers();
    Settings.defaultZone = prevZone;
  });

  const startingOct5 = (timezone: string) =>
    ({ ...conf(timezone, '2026-10-05'), timezone }) as Conference;

  it.each(ZONES)('getEventStartsWithin counts an event 3 days out for %s', (zone) => {
    expect(getEventStartsWithin([startingOct5(zone)], 3).map((e) => e.daysLeft)).toEqual([3]);
    expect(getEventStartsWithin([startingOct5(zone)], 2)).toEqual([]);
  });

  it.each(ZONES)('getUpcomingEvents reports 3 days left for %s', (zone) => {
    const [event] = getUpcomingEvents([startingOct5(zone)]);
    expect(event?.daysLeft).toBe(3);
  });
});

describe('getDeadlinesWithin', () => {
  it('keeps open deadlines up to the given day, soonest first', () => {
    const result = getDeadlinesWithin(
      [
        confDeadlineInDays('in31', 31),
        confDeadlineInDays('in30', 30),
        confDeadlineInDays('in5', 5),
        confDeadlineInDays('past', -2),
      ],
      30
    );
    expect(result.map((r) => r.conference.id)).toEqual(['in5', 'in30']);
  });
});

describe('deadline day counts', () => {
  let prevZone: typeof Settings.defaultZone;

  beforeEach(() => {
    prevZone = Settings.defaultZone;
    Settings.defaultZone = 'utc';
  });

  afterEach(() => {
    vi.useRealTimers();
    Settings.defaultZone = prevZone;
  });

  // Oct 25 23:59 AoE is Oct 26 11:59 UTC.
  const aoeOct25 = { ...confDeadlineInDays('aoe', 0), timezone: 'UTC-12', deadlines: [{ type: 'paper', due: '2026-10-25 23:59' }] } as Conference;
  const daysLeftAt = (now: string) => {
    vi.useFakeTimers({ now: new Date(now) });
    return getDaysUntilDeadline(getNextDeadline(aoeOct25)!);
  };

  it('counts whole days left, as the site countdown does', () => {
    expect(daysLeftAt('2026-10-23T09:00:00Z')).toBe(3);
    expect(daysLeftAt('2026-10-24T09:00:00Z')).toBe(2);
  });

  it('is due today in the last 24 hours', () => {
    expect(daysLeftAt('2026-10-26T09:00:00Z')).toBe(0);
  });

  it('lists a paper deadline while its abstract deadline is still open', () => {
    vi.useFakeTimers({ now: new Date('2026-10-18T09:00:00Z') });
    const withAbstract = {
      ...aoeOct25,
      deadlines: [{ type: 'paper_abstract', due: '2026-10-18 23:59' }, { type: 'paper', due: '2026-10-25 23:59' }],
    } as Conference;
    const result = getDeadlinesWithin([withAbstract], 30);
    expect(result.map((r) => [r.deadline.type, r.daysLeft])).toEqual([['paper_abstract', 1], ['paper', 8]]);
  });
});

describe('sortConferences', () => {
  let prevZone: typeof Settings.defaultZone;

  beforeEach(() => {
    prevZone = Settings.defaultZone;
    Settings.defaultZone = 'utc';
    vi.useFakeTimers({ now: new Date('2026-06-15T12:00:00Z') });
  });

  afterEach(() => {
    vi.useRealTimers();
    Settings.defaultZone = prevZone;
  });

  const event = (id: string, fields: Partial<Conference> = {}) =>
    ({ id, title: id, year: 2026, full_name: id, sub: ['ML'], type: 'conference', timezone: 'utc', ...fields }) as Conference;

  const ids = (list: Conference[]) => list.map((c) => c.id);

  describe('by deadline', () => {
    const upcomingLate = event('upcoming-late', { deadlines: [{ type: 'paper', due: '2026-07-01 23:59' }] });
    const upcomingSoon = event('upcoming-soon', {
      deadlines: [{ type: 'paper_abstract', due: '2026-06-01 23:59' }, { type: 'paper', due: '2026-06-20 23:59' }],
    });
    const ongoing = event('ongoing', { start: '2026-06-10', end: '2026-06-20' });
    const startsAug = event('starts-aug', { start: '2026-08-01' });
    const startsSep = event('starts-sep', { start: '2026-09-01', end: '2026-09-03' });
    const tba2026 = event('tba-2026');
    const tba2027 = event('tba-2027', { year: 2027 });
    const expiredOld = event('expired-old', { deadlines: [{ type: 'paper', due: '2026-05-01 23:59' }] });
    const expiredRecent = event('expired-recent', { deadlines: [{ type: 'paper', due: '2026-06-01 23:59' }] });
    const pastMarch = event('past-march', { start: '2026-03-01', end: '2026-03-03' });
    const pastOctober = event('past-october', { year: 2025, start: '2025-10-01' });
    const past2025 = event('past-2025', { year: 2025 });

    it('ranks upcoming deadlines, then upcoming events, then expired deadlines, then past events', () => {
      const shuffled = [past2025, expiredOld, tba2027, startsSep, upcomingLate, pastMarch, ongoing, tba2026, expiredRecent, startsAug, pastOctober, upcomingSoon];
      expect(ids(sortConferences(shuffled, 'deadline'))).toEqual([
        'upcoming-soon', 'upcoming-late',
        'ongoing', 'starts-aug', 'starts-sep', 'tba-2026', 'tba-2027',
        'expired-recent', 'expired-old',
        'past-march', 'past-october', 'past-2025',
      ]);
    });

    it('puts the nearest upcoming deadline first', () => {
      expect(ids(sortConferences([upcomingLate, upcomingSoon], 'deadline'))).toEqual(['upcoming-soon', 'upcoming-late']);
    });

    it('orders deadline-free upcoming events by start, then year-only entries by year', () => {
      expect(ids(sortConferences([tba2027, startsSep, tba2026, startsAug], 'deadline'))).toEqual([
        'starts-aug', 'starts-sep', 'tba-2026', 'tba-2027',
      ]);
    });

    it('puts the most recently expired deadline first', () => {
      expect(ids(sortConferences([expiredOld, expiredRecent], 'deadline'))).toEqual(['expired-recent', 'expired-old']);
    });

    it('puts the most recent past event first', () => {
      expect(ids(sortConferences([past2025, pastOctober, pastMarch], 'deadline'))).toEqual([
        'past-march', 'past-october', 'past-2025',
      ]);
    });
  });

  it('by start date: latest start first, undated entries last in input order', () => {
    const list = [
      event('undated-a'),
      event('jan', { start: '2026-01-01' }),
      event('undated-b'),
      event('may', { start: '2026-05-01' }),
    ];
    expect(ids(sortConferences(list, 'start'))).toEqual(['may', 'jan', 'undated-a', 'undated-b']);
  });

  it('returns a new array and leaves the input order alone', () => {
    const list = [event('b', { deadlines: [{ type: 'paper', due: '2026-07-01 23:59' }] }), event('a', { deadlines: [{ type: 'paper', due: '2026-06-20 23:59' }] })];
    const sorted = sortConferences(list, 'deadline');
    expect(sorted).not.toBe(list);
    expect(ids(list)).toEqual(['b', 'a']);
  });
});

describe('isPastEvent', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime('2026-06-15T12:00:00Z');
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('counts an event as over only after its last day', () => {
    expect(isPastEvent({ ...conf('a', '2026-06-10'), end: '2026-06-15' })).toBe(false);
    expect(isPastEvent({ ...conf('b', '2026-06-10'), end: '2026-06-13' })).toBe(true);
    expect(isPastEvent(conf('c', '2026-06-13'))).toBe(true);
  });

  it('keeps an undated event until its year ends', () => {
    expect(isPastEvent(conf('d'))).toBe(false);
    expect(isPastEvent({ ...conf('e'), year: 2025 })).toBe(true);
  });
});
