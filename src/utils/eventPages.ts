/** Search tags and structured data of an event's page. */

import type { Metadata } from 'next';
import { SITE_URL, eventPath } from '@/constants/routes';
import { isPastEvent } from '@/utils/conferenceQueries';
import { getCardDeadlines, getNoDeadlineLabel } from '@/utils/parser';
import { SITE_NAME, buildMetadata } from '@/utils/siteMetadata';
import type { Conference } from '@/types/conference';

const MAX_DEADLINES = 3;

export function eventDescription(conference: Conference): string {
  const when = [conference.date, conference.place].filter(Boolean).join(', ');
  const deadlines = getCardDeadlines(conference, MAX_DEADLINES).shown.map(
    (d) => `${d.label}: ${d.datetime.toFormat('MMM d, yyyy')}`,
  );
  return [
    when ? `${conference.full_name}: ${when}` : conference.full_name,
    ...(deadlines.length > 0 ? deadlines : [getNoDeadlineLabel(conference)]),
  ].map((sentence) => `${sentence}.`).join(' ');
}

/** Past events keep their page, so shared links still work, but leave search results. */
export function eventMetadata(conference: Conference): Metadata {
  return buildMetadata(eventPath(conference.id), {
    title: `${conference.title} ${conference.year} dates and deadlines | ${SITE_NAME}`,
    description: eventDescription(conference),
    hidden: isPastEvent(conference),
  });
}

/** schema.org Event, or null when a field search engines require (start, physical place) is missing. */
export function eventJsonLd(conference: Conference): Record<string, unknown> | null {
  const { title, year, full_name, start, end, place, link } = conference;
  if (!start || !place || /^(online|virtual)$/i.test(place)) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: full_name.includes(String(year)) ? full_name : `${full_name} ${year}`,
    alternateName: `${title} ${year}`,
    description: eventDescription(conference),
    startDate: start,
    endDate: end ?? start,
    location: { '@type': 'Place', name: place, address: place },
    url: SITE_URL + eventPath(conference.id),
    ...(link && { sameAs: link }),
  };
}
