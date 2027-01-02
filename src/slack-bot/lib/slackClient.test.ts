import { describe, it, expect, vi } from 'vitest';

vi.mock('@/slack-bot/lib/kv', async () => ({ kv: (await import('@/slack-bot/testing/fakeKv')).fakeKv }));

import { getSlackClient, postMessage } from './slackClient';
import { storeTeamToken } from './teamStorage';

describe('getSlackClient', () => {
  it('uses the token stored now, not the one it cached before a reinstall', async () => {
    await storeTeamToken('T1', 'xoxb-old');
    expect((await getSlackClient('T1')).token).toBe('xoxb-old');

    await storeTeamToken('T1', 'xoxb-new');
    expect((await getSlackClient('T1')).token).toBe('xoxb-new');
  });
});

describe('postMessage', () => {
  it('posts without link previews, which would bury the cards', async () => {
    await storeTeamToken('T2', 'xoxb-post');
    const post = vi.spyOn((await getSlackClient('T2')).chat, 'postMessage').mockResolvedValue({ ok: true });

    await postMessage('C1', { blocks: [], text: 'hi' }, 'T2');

    expect(post).toHaveBeenCalledWith(expect.objectContaining({ unfurl_links: false, unfurl_media: false }));
  });
});
