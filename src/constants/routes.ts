/**
 * App routes and external URLs. Single source so a path change happens once.
 */

/** Public static site (GitHub Pages). */
export const SITE_URL = 'https://conferences.light-laboratory.org';

/** Production Vercel deployment serving the API routes; APP_URL overrides it server-side. */
export const APP_ORIGIN = 'https://conferences-calendar.vercel.app';

export const ROUTES = {
  home: '/',
  calendar: '/calendar',
  speakers: '/speakers',
  slackInstall: '/slack-install',
  slackPrivacy: '/slack-install/privacy',
  slackSuccess: '/slack-install/success',
} as const;

/** An event's own page. */
export const eventPath = (id: string): string => `/events/${id}`;

export const EXTERNAL_URLS = {
  slackOauthInstall: `${APP_ORIGIN}/api/slack/install`,
  lightLab: 'https://www.light-laboratory.org/',
  githubOrg: 'https://github.com/EPFLiGHT',
  repo: 'https://github.com/EPFLiGHT/Conferences-Calendar',
  addEvent: 'https://github.com/EPFLiGHT/Conferences-Calendar/issues/new?template=add-conference.md',
} as const;
