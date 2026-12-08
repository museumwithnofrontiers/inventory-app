import { describe, it, expect } from 'vitest';
import { namesOrBaseName } from '../../src/domain/transformers/partner-name-fallback.js';

type Row = { lang: string; name?: string | null };
const fromBase = (lang: string, name: string): Row => ({ lang, name });

describe('namesOrBaseName (#2790)', () => {
  it('keeps the name rows when one has a name', () => {
    const rows = [{ lang: 'fr', name: 'Musée' }];
    expect(namesOrBaseName(rows, 'Museum', fromBase)).toEqual(rows);
  });

  it('writes the base name in English when there are no name rows', () => {
    expect(namesOrBaseName([], ' Vienna Museum ', fromBase)).toEqual([
      { lang: 'en', name: 'Vienna Museum' },
    ]);
  });

  it('writes the base name when every name row is empty', () => {
    expect(namesOrBaseName([{ lang: 'de', name: ' ' }], 'MWNF', fromBase)).toEqual([
      { lang: 'en', name: 'MWNF' },
    ]);
  });

  it('gives nothing new when the base row has no name either', () => {
    expect(namesOrBaseName([], '', fromBase)).toEqual([]);
    expect(namesOrBaseName([], null, fromBase)).toEqual([]);
  });
});
