import type { BlockKitMessage } from '@/types/slack';
import { filterBySubject } from '@/utils/conferenceQueries';
import { SUBJECT_LABELS, resolveSubjectCode } from '@/constants/subjects';
import { getConferences } from '../lib/conferences';
import { upcomingCards } from '../lib/messages/cards';
import { buildNotice, buildResultList, buildSubjectPicker } from '../lib/messages/replies';
import type { CommandContext } from './index';

/** /conf-subject <subject>, by code or name; offers the subjects as buttons when it is missing or unknown. */
export async function handleSubject({ text }: Pick<CommandContext, 'text'>): Promise<BlockKitMessage> {
  if (!text) return buildSubjectPicker('📚 Which subject?');

  const subject = resolveSubjectCode(text);
  if (!subject) return buildSubjectPicker(`📚 There is no subject "${text}". Pick one:`);

  const label = SUBJECT_LABELS[subject];
  const items = upcomingCards(filterBySubject(await getConferences(), subject));
  return items.length > 0
    ? buildResultList(`📚 ${label}`, items)
    : buildNotice(`📚 Nothing upcoming in ${label} right now.`);
}
