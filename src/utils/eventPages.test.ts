import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eventDescription, eventJsonLd, eventMetadata } from './eventPages';
import type { Conference } from '@/types/conference';

const base: Conference = {
  id: 'demo27',
  title: 'DEMO',
  year: 2027,
  full_name: 'Demo Conference on Global Health',
  timezone: 'America/Los_Angeles',
  place: 'Kigali, Rwanda',
  date: 'May 4-6, 2027',
  start: '2027-05-04',
  end: '2027-05-06',
  sub: ['Global Health'],
  type: 'conference',
  link: 'https://demo.example/',
  deadlines: [
    { type: 'abstract', due: '2026-12-01 23:59' },
    { type: 'paper', due: '2027-01-15 23:59' },
  ],
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime('2026-12-19T12:00:00Z');
});
afterEach(() => {
  vi.useRealTimers();
});

describe('eventDescription', () => {
  it('states dates, place and upcoming deadlines in the event timezone', () => {
    expect(eventDescription(base)).toBe(
      'Demo Conference on Global Health: May 4-6, 2027, Kigali, Rwanda. Full paper: Jan 15, 2027.',
    );
  });

  it('says why there is no deadline', () => {
    expect(eventDescription({ ...base, deadlines: undefined, deadline_status: 'tba' })).toBe(
      'Demo Conference on Global Health: May 4-6, 2027, Kigali, Rwanda. Deadline to be announced.',
    );
  });

  it('leaves out unknown dates', () => {
    expect(eventDescription({ ...base, date: undefined })).toMatch(
      /^Demo Conference on Global Health: Kigali, Rwanda\. /,
    );
  });
});

describe('eventMetadata', () => {
  it('names the event and points at its own page', () => {
    const metadata = eventMetadata(base);
    expect(metadata.title).toBe('DEMO 2027 dates and deadlines | LiGHT Events Radar');
    expect(metadata.alternates?.canonical).toBe('/events/demo27');
    expect(metadata.robots).toBeUndefined();
  });

  it('keeps past events out of search', () => {
    const past = { ...base, start: '2026-05-04', end: '2026-05-06' };
    expect(eventMetadata(past).robots).toEqual({ index: false });
  });
});

describe('eventJsonLd', () => {
  it('describes the event for search engines', () => {
    expect(eventJsonLd(base)).toEqual({
      '@context': 'https://schema.org',
      '@type': 'Event',
      name: 'Demo Conference on Global Health 2027',
      alternateName: 'DEMO 2027',
      description: eventDescription(base),
      startDate: '2027-05-04',
      endDate: '2027-05-06',
      location: { '@type': 'Place', name: 'Kigali, Rwanda', address: 'Kigali, Rwanda' },
      url: 'https://conferences.light-laboratory.org/events/demo27',
      sameAs: 'https://demo.example/',
    });
  });

  it('is omitted without a start date or a physical place', () => {
    expect(eventJsonLd({ ...base, start: undefined })).toBeNull();
    expect(eventJsonLd({ ...base, place: undefined })).toBeNull();
    expect(eventJsonLd({ ...base, place: 'Online' })).toBeNull();
  });
});
