import type { MetadataRoute } from 'next';
import { SITE_URL, eventPath } from '@/constants/routes';
import { isPastEvent } from '@/utils/conferenceQueries';
import { readEvents } from '@/utils/eventFiles';
import { PAGES } from '@/utils/siteMetadata';

// Required by the static export.
export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = Object.keys(PAGES).filter((path) => !PAGES[path].hidden);
  const events = readEvents().filter((event) => !isPastEvent(event)).map((event) => eventPath(event.id));
  return [...pages, ...events].map((path) => ({ url: new URL(path, SITE_URL).href }));
}
