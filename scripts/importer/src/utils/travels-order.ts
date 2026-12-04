import { compareGeneralCi } from './legacy-collation.js';

/**
 * The display order of the Travels tree, from the numbers legacy gave its
 * records (inventory-app pass 1, I12). Legacy kept the order only in those
 * numbers, which survive in the imported keys; written as `display_order`,
 * it is the inventory's own and no exporter or website has to read a key.
 */

const ROMAN: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100 };

/** A Roman numeral's value (legacy's itinerary numbers, `I`, `II`, … `XIV`); null when it is none. */
export function romanValue(numeral: string): number | null {
  const text = numeral.trim().toUpperCase();
  if (!/^[IVXLC]+$/.test(text)) return null;
  let total = 0;
  for (let i = 0; i < text.length; i++) {
    const value = ROMAN[text[i]!]!;
    const next = i + 1 < text.length ? ROMAN[text[i + 1]!]! : 0;
    total += value < next ? -value : value;
  }
  return total;
}

/** An itinerary's display order: its Roman number's value; null when legacy's number is none. */
export function itineraryDisplayOrder(number: string): number | null {
  return romanValue(String(number));
}

/** A location's display order: legacy's number, a positive integer; null otherwise. */
export function locationDisplayOrder(number: number | string): number | null {
  const value = Number(number);
  return Number.isInteger(value) && value > 0 ? value : null;
}

/**
 * Each monument's place in its location, 1, 2, …, as legacy listed them
 * (`tr_monuments ORDER BY number`, a varchar: a, b, c…, in legacy's
 * collation), keyed by `key(monument)`.
 */
export function monumentDisplayOrders<T extends { number: string }>(
  monuments: T[],
  locationOf: (monument: T) => string,
  key: (monument: T) => string
): Map<string, number> {
  const byLocation = new Map<string, T[]>();
  for (const monument of monuments) {
    const location = locationOf(monument);
    byLocation.set(location, [...(byLocation.get(location) ?? []), monument]);
  }
  const orders = new Map<string, number>();
  for (const list of byLocation.values()) {
    [...list]
      .sort((a, b) => compareGeneralCi(String(a.number), String(b.number)))
      .forEach((monument, index) => orders.set(key(monument), index + 1));
  }
  return orders;
}
