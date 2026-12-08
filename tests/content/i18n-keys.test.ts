import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import en from '../../src/i18n/en.json';
import { GAME_ERROR_CODES } from '../../src/api/errors';

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p] : [];
  });
}

function has(key: string): boolean {
  const get = (k: string) => k.split('.').reduce<unknown>((o, part) => (o as Record<string, unknown> | undefined)?.[part], en);
  return typeof get(key) === 'string' || typeof get(`${key}_one`) === 'string';
}

describe('interface text', () => {
  it('has every literal key the app uses', () => {
    const missing = new Set<string>();
    for (const file of files(join(__dirname, '../../src'))) {
      const src = readFileSync(file, 'utf8');
      for (const m of src.matchAll(/\bt\(\s*'([a-zA-Z0-9_.]+)'/g)) {
        if (!has(m[1]!)) missing.add(`${m[1]} (${file.split('/src/')[1]})`);
      }
    }
    expect([...missing]).toEqual([]);
  });

  it('explains every game error', () => {
    for (const code of GAME_ERROR_CODES) expect(has(`errors.${code}`), code).toBe(true);
  });
});
