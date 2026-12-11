/** JSON as the package files write it: two-space indent and a final newline. */
export function prettyJson(value: unknown): string {
  return JSON.stringify(value, null, 2) + '\n'
}
