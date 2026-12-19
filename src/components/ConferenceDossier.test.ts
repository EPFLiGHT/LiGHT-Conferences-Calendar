import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { ChakraProvider } from '@chakra-ui/react';
import { describe, expect, it } from 'vitest';
import ConferenceDossier from './ConferenceDossier';
import { system } from '@/theme';
import type { Conference } from '@/types/conference';

const conference: Conference = {
  id: 'demo99',
  title: 'DEMO',
  year: 2099,
  full_name: 'Demo Conference',
  timezone: 'America/Los_Angeles',
  place: 'Kigali, Rwanda',
  sub: ['Global Health'],
  type: 'conference',
  deadlines: [{ type: 'paper', due: '2099-01-15 23:59' }],
};

const render = (conf: Conference) =>
  renderToString(createElement(ChakraProvider, { value: system, children: createElement(ConferenceDossier, { conference: conf }) }));

describe('ConferenceDossier rendered on the server', () => {
  it('states each deadline in the event timezone', () => {
    const html = render(conference);
    expect(html).toContain('Full paper');
    expect(html).toContain('Thursday, January 15, 2099');
    expect(html).toContain('23:59 America/Los_Angeles');
  });

  // Both depend on the visitor's clock, so they would not match at hydration.
  it('leaves out the local time and the countdown', () => {
    const html = render(conference);
    expect(html).not.toContain('Your local time');
    expect(html).not.toContain('Time remaining');
  });

  it('says why there is no deadline', () => {
    expect(render({ ...conference, deadlines: undefined, deadline_status: 'attendance' })).toContain(
      'Registration only, no submission',
    );
  });
});
