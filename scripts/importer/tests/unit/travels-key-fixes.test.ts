import { describe, expect, it } from 'vitest';
import {
  withMappedLocationId,
  withMappedLocationNumber,
} from '../../src/utils/travels-key-fixes.js';

/** pass 8, D6: the one mistyped location key, IAM:es:1:II:b, is location 2's (user decision 2026-12-06). */
describe('mistyped Travels location keys', () => {
  const key = { project_id: 'IAM', country: 'es', trail_id: 1, itinerary_id: 'II' };

  it("takes location b's rows as location 2's", () => {
    expect(withMappedLocationNumber({ ...key, number: 'b', lang: 'it' }).number).toBe('2');
    expect(
      withMappedLocationId({ ...key, location_id: 'b', number: 'a', lang: 'it' })
    ).toMatchObject({
      location_id: '2',
      number: 'a',
    });
  });

  it('leaves every other key as written', () => {
    const others = [
      { ...key, number: '2' },
      { ...key, itinerary_id: 'III', number: 'b' },
      { ...key, country: 'it', number: 'b' },
      { ...key, trail_id: 2, number: 'b' },
    ];
    for (const row of others) expect(withMappedLocationNumber(row)).toBe(row);
    const monument = { ...key, itinerary_id: 'I', location_id: 'b', number: 'a' };
    expect(withMappedLocationId(monument)).toBe(monument);
  });
});
