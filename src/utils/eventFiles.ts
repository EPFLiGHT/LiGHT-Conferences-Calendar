import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_FILES } from '@/constants/dataFiles';
import { parseConferences } from '@/utils/parser';
import type { Conference } from '@/types/conference';

/** Every event, read from disk at build time; the browser and the bot use `fetchEvents`. */
export function readEvents(): Conference[] {
  return DATA_FILES.flatMap((name) =>
    parseConferences(readFileSync(join(process.cwd(), 'public/data', `${name}.yaml`), 'utf8')),
  );
}
