import { describe, expect, it } from 'vitest';

import { bibliographyText } from '../../src/utils/bibliography-text.js';
import {
  compareLegacyRelated,
  legacyRelatedDisplayOrders,
  type LegacyRecordKey,
} from '../../src/utils/legacy-related-order.js';
import {
  furtherReadingBibliography,
  type FurtherReadingEntry,
} from '../../src/importers/phase-10/thg-gallery-content-importer.js';
import {
  relatedDisplayOrders,
  type LegacyThemeItemRelated,
} from '../../src/importers/phase-10/thg-item-related-importer.js';

// Pass 10: M3 (a collection text's bibliography column) and M1 (the order of
// an item's related items).

describe('bibliographyText (M3)', () => {
  it('joins the entries as written, a blank line between two', () => {
    expect(bibliographyText(['Hourani, *History*.', 'Said, *Orientalism*.  \n  \nAnd more.'])).toBe(
      'Hourani, *History*.\n\nSaid, *Orientalism*.  \n  \nAnd more.'
    );
  });

  it("doesn't join a list it couldn't split back", () => {
    expect(bibliographyText([])).toBeNull();
    expect(bibliographyText(['a', ''])).toBeNull();
    expect(bibliographyText(['a\n\nb'])).toBeNull();
    expect(bibliographyText(['a\n'])).toBeNull();
    expect(bibliographyText(['a', 3])).toBeNull();
  });
});

describe('furtherReadingBibliography (M3)', () => {
  const entry = (
    legacy_id: number,
    texts: Record<string, string>,
    category_id: number | null = 1
  ): FurtherReadingEntry => ({ legacy_id, category_id, display_order: legacy_id, texts });

  it("gives each language's blocks, in order, to that language's text", () => {
    const { bibliography, kept } = furtherReadingBibliography(
      [entry(1, { eng: '**Theme I**  \n  \nA.' }), entry(2, { eng: '**Theme II**' })],
      ['eng']
    );
    expect([...bibliography]).toEqual([['eng', '**Theme I**  \n  \nA.\n\n**Theme II**']]);
    expect(kept).toEqual([]);
  });

  it('keeps every block when they could not be given back by position', () => {
    const blocks = [entry(1, { eng: 'A', fra: 'A' }), entry(2, { eng: 'B' })];
    expect(furtherReadingBibliography(blocks, ['eng', 'fra']).kept).toEqual(blocks);
    expect(furtherReadingBibliography([entry(1, { ita: 'A' })], ['eng']).kept).toHaveLength(1);
    expect(furtherReadingBibliography([entry(1, { eng: 'A\n\nB' })], ['eng']).kept).toHaveLength(1);
  });

  it('keeps an entry of another category', () => {
    const other = entry(3, { eng: 'C' }, 2);
    const { bibliography, kept } = furtherReadingBibliography([entry(1, { eng: 'A' }), other], ['eng']);
    expect([...bibliography]).toEqual([['eng', 'A']]);
    expect(kept).toEqual([other]);
  });
});

describe('legacy order of related records (M1)', () => {
  const object = (project: string, country: string, holder: string, number: number): LegacyRecordKey => ({
    type: 'objects',
    project,
    country,
    holder,
    number,
  });
  const monument = (project: string, country: string, holder: string, number: number): LegacyRecordKey => ({
    ...object(project, country, holder, number),
    type: 'monuments',
  });

  it('lists monuments first, then by project, country and holder (any case), then number as a number', () => {
    const keys = [
      object('ISL', 'eg', 'mus01', 10),
      object('ISL', 'eg', 'mus01', 9),
      object('isl', 'EG', 'MUS01', 2),
      object('EPM', 'tr', 'mus02', 1),
      monument('ISL', 'tr', 'mon01', 5),
    ];
    expect([...keys].sort(compareLegacyRelated).map((k) => `${k.type}:${k.project}:${k.number}`)).toEqual([
      'monuments:ISL:5',
      'objects:EPM:1',
      'objects:isl:2',
      'objects:ISL:9',
      'objects:ISL:10',
    ]);
  });

  it("numbers each source's links from 1, over every link table", () => {
    const source = object('ISL', 'eg', 'mus01', 1);
    const other = monument('ISL', 'eg', 'mon01', 1);
    const orders = legacyRelatedDisplayOrders([
      { id: 'oo-b', source, target: object('ISL', 'eg', 'mus01', 3) },
      { id: 'oo-a', source, target: object('ISL', 'eg', 'mus01', 2) },
      { id: 'om', source, target: monument('ISL', 'eg', 'mon01', 7) },
      { id: 'mo', source: other, target: source },
    ]);
    expect(Object.fromEntries(orders)).toEqual({ om: 1, 'oo-a': 2, 'oo-b': 3, mo: 1 });
  });
});

describe("a picture's related pictures (M1)", () => {
  const relation = (item_id: number, related_item_id: number, related_theme_id: number | null = null) =>
    ({
      gallery_id: 56,
      theme_id: 1,
      item_id,
      related_gallery_id: null,
      related_theme_id,
      related_item_id,
    }) as LegacyThemeItemRelated;

  it('follows the related pictures’ numbers as numbers, per source picture', () => {
    const relations = [relation(1, 10), relation(1, 7), relation(1, 9), relation(2, 3)];
    const orders = relatedDisplayOrders(relations);
    expect(relations.map((r) => orders.get(r))).toEqual([3, 1, 2, 1]);
  });

  it('puts a picture of another theme with the same number after, by theme', () => {
    const relations = [relation(1, 4, 3), relation(1, 4)];
    const orders = relatedDisplayOrders(relations);
    expect(relations.map((r) => orders.get(r))).toEqual([2, 1]);
  });
});
