import { createElement, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { Box } from '@chakra-ui/react';
import { ServerInsertedHTMLContext } from 'next/navigation';
import { describe, expect, it } from 'vitest';
import { Providers } from './providers';

describe('Providers rendered on the server', () => {
  // Emotion moves body style tags to the head on load; React then fails to hydrate (error #418).
  it('sends styles to the head and none to the body', () => {
    const inserted: Array<() => ReactNode> = [];
    const body = renderToString(
      createElement(ServerInsertedHTMLContext.Provider, {
        value: (callback) => inserted.push(callback),
        children: createElement(Providers, null, createElement(Box, { color: 'brand.500' }, 'Hello')),
      }),
    );
    const head = inserted.map((callback) => renderToString(callback())).join('');

    expect(body).toContain('Hello');
    expect(body).not.toContain('<style');
    expect(head).toContain('data-emotion="css-global ');
    expect(head).toContain('color:var(--chakra-colors-brand-500)');
  });
});
