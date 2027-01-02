import { describe, it, expect } from 'vitest';
import { buildResultList, buildHelpMessage, buildRemindersPanel, buildSubjectPicker } from './replies';
import { COMMANDS } from '../../config/constants';
import { SUBJECT_LABELS } from '@/constants/subjects';
import { deadlineCard, eventItem, sectionText } from '@/slack-bot/testing/fixtures';

const all = (blocks: unknown[]) => JSON.stringify(blocks);

describe('buildResultList (/conf-search, /conf-subject results)', () => {
  const items = (count: number) => Array.from({ length: count }, (_, i) => deadlineCard(`e${i}`, i + 1));

  it('opens with the title and how many events are coming up', () => {
    const msg = buildResultList('🔍 Results for "pets"', items(1));
    expect(msg.blocks[0]).toMatchObject({ type: 'header', text: { text: '🔍 Results for "pets"' } });
    expect(msg.blocks[1]).toMatchObject({ type: 'context', elements: [{ text: '1 upcoming event' }] });
    expect(msg.text).toBe('🔍 Results for "pets": 1 upcoming event');
  });

  it('shows the next ten of a longer list and says so', () => {
    const msg = buildResultList('Results', items(14));
    expect(msg.blocks.filter((b) => b.type === 'section')).toHaveLength(10);
    expect(msg.blocks[1]).toMatchObject({ elements: [{ text: 'Next 10 of 14 upcoming events' }] });
  });

  it('renders deadlines and event starts via the shared card', () => {
    const text = sectionText(buildResultList('Results', [...items(1), { kind: 'event', ...eventItem('gais27', 214) }]).blocks);
    expect(text).toContain('Mar 1, 2026');
    expect(text).toContain('GAIS27');
    expect(text).toContain('starts in 7 months');
  });
});

describe('buildHelpMessage', () => {
  const text = sectionText(buildHelpMessage().blocks);

  it('gives each other command one line, as something to type', () => {
    for (const { name, example, description } of COMMANDS.filter((c) => c.name !== '/conf-help')) {
      expect(text.split('\n')).toContain(`\`${example ? `${name} ${example}` : name}\`  ${description}`);
    }
    expect(text).not.toContain('<');
  });

  it('groups finding events and reminders', () => {
    expect(text.indexOf('*Find events*')).toBeLessThan(text.indexOf('/conf-info'));
    expect(text.indexOf('/conf-info')).toBeLessThan(text.indexOf('*Get reminders*'));
    expect(text.indexOf('*Get reminders*')).toBeLessThan(text.indexOf('/conf-subscribe'));
  });
});

describe('buildSubjectPicker', () => {
  it('offers every subject by name as a button', () => {
    const { blocks } = buildSubjectPicker('Pick one:');
    const buttons = (blocks[1] as { elements: Array<{ action_id: string; text: { text: string } }> }).elements;
    expect(sectionText(blocks)).toBe('Pick one:');
    expect(buttons.map((b) => [b.action_id, b.text.text])).toEqual(
      Object.entries(SUBJECT_LABELS).map(([code, label]) => [`subject_${code}`, label])
    );
  });
});

describe('buildRemindersPanel', () => {
  const panel = (enabled: boolean) => all(buildRemindersPanel(enabled).blocks);

  it('says whether reminders are on, when they come, and offers the opposite', () => {
    expect(panel(true)).toContain('Reminders are on');
    expect(panel(true)).toContain('30, 7 and 3 days before each deadline and event start');
    expect(panel(true)).toContain('"action_id":"disable_notifications"');
    expect(panel(false)).toContain('Reminders are off');
    expect(panel(false)).toContain('"action_id":"enable_notifications"');
  });
});
