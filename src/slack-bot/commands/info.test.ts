import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { findConference } from './info';
import { conference } from '@/slack-bot/testing/fixtures';

const CONFERENCES = [
  conference({ id: 'icmlw26', title: 'ICML Workshop', full_name: 'ICML Workshop on Health' }),
  conference({ id: 'icml26', title: 'ICML', full_name: 'International Conference on Machine Learning' }),
  conference({ id: 'neurips26', title: 'NeurIPS', full_name: 'Neural Information Processing Systems' }),
];

describe('findConference', () => {
  it('matches an ID exactly, ignoring case', () => {
    expect(findConference(CONFERENCES, 'NEURIPS26')?.id).toBe('neurips26');
  });

  it('prefers an exact title over other search hits', () => {
    expect(findConference(CONFERENCES, 'icml')?.id).toBe('icml26');
  });

  it('matches on the full name when it points at one event', () => {
    expect(findConference(CONFERENCES, 'machine learning')?.id).toBe('icml26');
  });

  it('does not guess between different events', () => {
    expect(findConference(CONFERENCES, 'ICML W')?.id).toBe('icmlw26');
    expect(findConference(CONFERENCES, 'i')).toBeUndefined();
  });

  it('returns undefined when nothing matches', () => {
    expect(findConference(CONFERENCES, 'cvpr')).toBeUndefined();
  });

  describe('with several editions', () => {
    const edition = (year: number, due: string, start: string) =>
      conference({ id: `icml${year}`, title: 'ICML', year, start, end: start, deadlines: [{ type: 'paper', due }] });
    const editions = [
      edition(2025, '2025-01-30 23:59', '2025-07-13'),
      edition(2026, '2026-01-28 23:59', '2026-07-06'),
      edition(2027, '2027-01-22 23:59', '2027-07-31'),
    ];

    beforeEach(() => {
      vi.useFakeTimers({ now: new Date('2027-01-02T12:00:00Z'), toFake: ['Date'] });
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it('picks the one coming up', () => {
      expect(findConference(editions, 'icml')?.year).toBe(2027);
    });

    it('picks the latest one when all are over', () => {
      expect(findConference(editions.slice(0, 2), 'icml')?.year).toBe(2026);
    });

    it('picks the year asked for', () => {
      expect(findConference(editions, 'ICML 2025')?.year).toBe(2025);
    });
  });
});
