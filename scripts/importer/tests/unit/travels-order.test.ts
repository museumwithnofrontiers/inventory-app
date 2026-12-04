import { describe, expect, it } from 'vitest';
import {
  itineraryDisplayOrder,
  locationDisplayOrder,
  monumentDisplayOrders,
  romanValue,
} from '../../src/utils/travels-order.js';

describe('the Travels display order', () => {
  it("reads an itinerary's Roman number as its place, IX after VIII", () => {
    expect(['I', 'II', 'IV', 'V', 'VIII', 'IX', 'XIV'].map(romanValue)).toEqual([1, 2, 4, 5, 8, 9, 14]);
    expect(itineraryDisplayOrder('IX')).toBe(9);
    expect(itineraryDisplayOrder('3')).toBeNull();
    expect(itineraryDisplayOrder('')).toBeNull();
  });

  it("takes a location's number as its place", () => {
    expect(locationDisplayOrder(3)).toBe(3);
    expect(locationDisplayOrder('2')).toBe(2);
    expect(locationDisplayOrder(0)).toBeNull();
  });

  it("numbers a location's monuments 1, 2, … in legacy's order of their letters", () => {
    const monuments = [
      { location: 'l1', number: 'b' },
      { location: 'l2', number: 'a' },
      { location: 'l1', number: 'c' },
      { location: 'l1', number: 'a' },
    ];
    const orders = monumentDisplayOrders(
      monuments,
      m => m.location,
      m => `${m.location}:${m.number}`
    );
    expect(Object.fromEntries(orders)).toEqual({ 'l1:a': 1, 'l1:b': 2, 'l1:c': 3, 'l2:a': 1 });
  });
});
