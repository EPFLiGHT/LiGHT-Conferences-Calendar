'use client';

import type { JSX, ReactNode } from 'react';
import { useState } from 'react';
import { useServerInsertedHTML } from 'next/navigation';
import createCache from '@emotion/cache';
import { CacheProvider } from '@emotion/react';

const KEY = 'css';

/** An Emotion cache that remembers which styles were added since the last flush. */
function createRegistry() {
  const cache = createCache({ key: KEY });
  // Makes Emotion hand its styles to the cache instead of rendering style tags in place.
  cache.compat = true;
  let pending: Array<{ name: string; isGlobal: boolean }> = [];
  const insert = cache.insert;
  cache.insert = (selector, serialized, sheet, shouldCache) => {
    if (cache.inserted[serialized.name] === undefined) {
      pending.push({ name: serialized.name, isGlobal: !selector });
    }
    return insert(selector, serialized, sheet, shouldCache);
  };
  const flush = () => {
    const styles = pending.map((style) => ({ ...style, css: String(cache.inserted[style.name]) }));
    pending = [];
    return styles;
  };
  return { cache, flush };
}

/**
 * Puts server-rendered styles in the head. Emotion's default is style tags in the body, which it
 * moves while React hydrates, so hydration fails whenever a page's code loads late.
 */
export default function EmotionRegistry({ children }: { children: ReactNode }): JSX.Element {
  const [{ cache, flush }] = useState(createRegistry);

  useServerInsertedHTML(() => {
    const styles = flush();
    const scoped = styles.filter((style) => !style.isGlobal);
    return (
      <>
        {styles.filter((style) => style.isGlobal).map(({ name, css }) => (
          <style key={name} data-emotion={`${KEY}-global ${name}`} dangerouslySetInnerHTML={{ __html: css }} />
        ))}
        {scoped.length > 0 && (
          <style
            data-emotion={`${KEY} ${scoped.map((style) => style.name).join(' ')}`}
            dangerouslySetInnerHTML={{ __html: scoped.map((style) => style.css).join('') }}
          />
        )}
      </>
    );
  });

  return <CacheProvider value={cache}>{children}</CacheProvider>;
}
