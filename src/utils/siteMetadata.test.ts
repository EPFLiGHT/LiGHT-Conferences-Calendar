import { globSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { describe, expect, it } from 'vitest';
import sitemap from '@/app/sitemap';
import { ROUTES, SITE_URL, eventPath } from '@/constants/routes';
import { isPastEvent } from './conferenceQueries';
import { readEvents } from './eventFiles';
import { PAGES, SOCIAL_IMAGE, pageMetadata } from './siteMetadata';

describe('siteMetadata', () => {
  it('describes every static page of the app', () => {
    const paths = globSync('**/page.tsx', { cwd: 'src/app' })
      .map((file) => `/${dirname(file)}`.replace('/.', '/'))
      .filter((path) => !path.includes('['));
    expect(Object.keys(PAGES).sort()).toEqual(paths.sort());
  });

  it('declares the real size of the social image', () => {
    const png = readFileSync(`public${SOCIAL_IMAGE.url}`);
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([
      SOCIAL_IMAGE.width,
      SOCIAL_IMAGE.height,
    ]);
  });

  it('keeps hidden pages out of search and the sitemap', () => {
    expect(pageMetadata(ROUTES.slackSuccess).robots).toEqual({ index: false });
    expect(pageMetadata(ROUTES.home).robots).toBeUndefined();

    const urls = sitemap().map((entry) => entry.url);
    expect(urls).toContain(`${SITE_URL}/calendar`);
    expect(urls).not.toContain(SITE_URL + ROUTES.slackSuccess);
  });

  it('lists the pages of events that are not over in the sitemap', () => {
    const urls = sitemap().map((entry) => entry.url);
    const events = readEvents();
    expect(events.length).toBeGreaterThan(0);
    for (const event of events) {
      expect(urls.includes(SITE_URL + eventPath(event.id)), event.id).toBe(!isPastEvent(event));
    }
  });
});
