import type { BlockKitMessage } from '@/types/slack';
import { searchConferences, sortConferences } from '@/utils/conferenceQueries';
import { getConferences } from '../lib/conferences';
import { upcomingCards } from '../lib/messages/cards';
import { buildNotice, buildResultList } from '../lib/messages/replies';
import type { CommandContext } from './index';

/** /conf-search <name or place> */
export async function handleSearch({ text: query }: CommandContext): Promise<BlockKitMessage> {
  if (!query) return buildNotice('🔍 Add a name, city or country, e.g. `/conf-search geneva`');

  const results = searchConferences(await getConferences(), query);
  if (results.length === 0) {
    return buildNotice(`🔍 No event matches "${query}". Try a shorter word, or \`/conf-upcoming\` to see what's next.`);
  }

  const items = upcomingCards(results);
  if (items.length === 0) {
    const [last] = sortConferences(results, 'deadline');
    const name = `${last.title} ${last.year}`;
    return buildNotice(`🔍 Nothing upcoming for "${query}" yet. The last one was ${name}: \`/conf-info ${name}\``);
  }
  return buildResultList(`🔍 Results for "${query}"`, items);
}
