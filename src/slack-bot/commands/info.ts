import type { Conference } from '@/types/conference';
import type { BlockKitMessage } from '@/types/slack';
import { searchConferences, sortConferences } from '@/utils/conferenceQueries';
import { getConferences } from '../lib/conferences';
import { buildConferenceDetails } from '../lib/messages/cards';
import { buildNotice } from '../lib/messages/replies';
import { handleSearch } from './search';
import type { CommandContext } from './index';

/** /conf-info <name>; answers like /conf-search when the name does not point at one event. */
export async function handleInfo(context: CommandContext): Promise<BlockKitMessage> {
  if (!context.text) return buildNotice('ℹ️ Add the name of an event, e.g. `/conf-info ICML`');

  const conference = findConference(await getConferences(), context.text);
  return conference ? buildConferenceDetails(conference) : handleSearch(context);
}

/**
 * The event with this ID or title, else the only event the search finds: its edition coming up, or the
 * latest one when all are over. Undefined when nothing or several different events match.
 */
export function findConference(conferences: Conference[], query: string): Conference | undefined {
  const normalize = (text: string) => text.toLowerCase().replace(/\s+/g, '');
  const normalized = normalize(query);
  const byId = conferences.find((c) => c.id.toLowerCase() === normalized);
  if (byId) return byId;

  const results = searchConferences(conferences, query);
  const sameTitle = results.filter((c) => normalize(c.title) === normalized);
  const editions = sameTitle.length > 0 ? sameTitle : results;
  if (new Set(editions.map((c) => c.title)).size !== 1) return undefined;
  return sortConferences(editions, 'deadline')[0];
}
