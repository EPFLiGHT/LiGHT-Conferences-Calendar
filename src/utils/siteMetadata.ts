import type { Metadata } from 'next';
import { ROUTES } from '@/constants/routes';

export const SITE_NAME = 'LiGHT Events Radar';

/** Rendered from docs/images/social-preview.html. */
export const SOCIAL_IMAGE = {
  url: '/social-preview.png',
  width: 1280,
  height: 640,
  alt: 'LiGHT Events Radar: conferences, summits and deadlines in global health, humanitarian response and AI',
};

export interface PageInfo {
  title: string;
  description: string;
  /** Kept out of search results and the sitemap. */
  hidden?: boolean;
}

export const PAGES: Record<string, PageInfo> = {
  [ROUTES.home]: {
    title: `${SITE_NAME}: global health, humanitarian and AI conferences`,
    description:
      'Conferences, summits and workshops in global health, humanitarian response and AI, with submission deadlines, live countdowns and calendar export.',
  },
  [ROUTES.calendar]: {
    title: `Events calendar | ${SITE_NAME}`,
    description:
      'Calendar of global health, humanitarian and AI conferences and their submission deadlines, with export to Google Calendar, Apple Calendar or Outlook.',
  },
  [ROUTES.speakers]: {
    title: `Speakers | ${SITE_NAME}`,
    description:
      'Members of LiGHT Lab who have presented their research at conferences, workshops, summits and seminars around the world.',
  },
  [ROUTES.slackInstall]: {
    title: `Slack bot for conference deadlines | ${SITE_NAME}`,
    description:
      'Get conference deadline reminders in your Slack DMs or channels, and search events by name or subject from Slack.',
  },
  [ROUTES.slackPrivacy]: {
    title: `Slack bot privacy policy | ${SITE_NAME}`,
    description: 'How the LiGHT Events Radar Slack bot collects, uses and protects your information.',
  },
  [ROUTES.slackSuccess]: {
    title: `Slack bot installed | ${SITE_NAME}`,
    description: 'The LiGHT Events Radar Slack bot was added to your workspace.',
    hidden: true,
  },
};

/** Search and social tags of a static page. */
export function pageMetadata(path: string): Metadata {
  return buildMetadata(path, PAGES[path]);
}

/**
 * Search and social tags of the page at `path`. Next replaces `openGraph` and `twitter`
 * whole instead of merging them with the parent's, so every page sets all of it.
 */
export function buildMetadata(path: string, { title, description, hidden }: PageInfo): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: 'website',
      siteName: SITE_NAME,
      title,
      description,
      url: path,
      images: [SOCIAL_IMAGE],
    },
    twitter: { card: 'summary_large_image', title, description, images: [SOCIAL_IMAGE] },
    ...(hidden && { robots: { index: false } }),
  };
}
