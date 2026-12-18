import { describe, it, expect } from 'vitest';
import { findLeads, CALLS_PER_SEARCH } from './search.js';
import { SEARCHES, TOPICS, WORLDWIDE_TOPICS } from './criteria.js';
import { TODAY, fakeLlm, jsonReply } from '../sync-llm/test-helpers.js';

const bySwiss = (swiss) => SEARCHES.find((s) => Boolean(s.swiss) === swiss);

const searchCall = { type: 'web_search_call', action: { type: 'search', query: 'q' } };

describe('findLeads', () => {
  it('asks for a capped, Swiss-located web search and counts the searches made', async () => {
    const llm = fakeLlm({
      ...jsonReply({ leads: [{ name: 'Alpine Forum', url: 'https://alpine.example/' }] }),
      output: [searchCall, searchCall],
    });
    const out = await findLeads(llm, { search: SEARCHES.at(-1), today: TODAY, known: ['GESDA Summit 2026'] });
    expect(out).toEqual({ leads: [{ name: 'Alpine Forum', url: 'https://alpine.example/' }], searches: 2 });
    const [req] = llm.requests;
    expect(req.max_tool_calls).toBe(CALLS_PER_SEARCH);
    expect(req.tools[0]).toMatchObject({ type: 'web_search', user_location: { country: 'CH' } });
    expect(req.input[0].content).toContain('Strategic foresight');
    expect(req.input[0].content).toContain('GESDA Summit 2026');
  });

  it('runs a search that is not Swiss without the Swiss location', async () => {
    const llm = fakeLlm(jsonReply({ leads: [] }));
    await findLeads(llm, { search: bySwiss(false), today: TODAY, known: [] });
    expect(llm.requests[0].tools[0]).not.toHaveProperty('user_location');
    expect(llm.requests[0].input[0].content).toContain(`Search for ${bySwiss(false).ask}.`);
  });

  it.each(['global_health', 'ai'])('searches the whole world for %s, as the gates accept it', (key) => {
    expect(WORLDWIDE_TOPICS.has(key)).toBe(true);
    const searches = SEARCHES.filter((s) => s.label === TOPICS[key]);
    expect(searches).toHaveLength(1);
    expect(searches[0].swiss).toBeFalsy();
  });

  it('drops leads it must never fetch', async () => {
    const llm = fakeLlm(jsonReply({ leads: [
      { name: 'Local', url: 'http://127.0.0.1/admin' },
      { name: 'Odd', url: 'ftp://files.example/' },
      { name: 'Fine', url: 'https://fine.example/' },
    ] }));
    expect((await findLeads(llm, { search: bySwiss(true), today: TODAY, known: [] })).leads.map((l) => l.name)).toEqual(['Fine']);
  });

  it('strips tracking parameters from lead URLs', async () => {
    const llm = fakeLlm(jsonReply({ leads: [{ name: 'Fine', url: 'https://fine.example/event?id=3&utm_source=openai' }] }));
    expect((await findLeads(llm, { search: bySwiss(true), today: TODAY, known: [] })).leads[0].url)
      .toBe('https://fine.example/event?id=3');
  });

  it('returns null leads, still counting searches, when the answer is unusable', async () => {
    const llm = fakeLlm({ output: [searchCall], output_text: '{not json' });
    expect(await findLeads(llm, { search: bySwiss(true), today: TODAY, known: [] })).toEqual({ leads: null, searches: 1 });
  });
});
