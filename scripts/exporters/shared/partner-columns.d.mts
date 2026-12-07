/** Types of `partner-columns.mjs`. */

export function partnerContactsSelect(alias: string): string

export function partnerContacts(row: Record<string, unknown>): Record<string, string>[]

export function dropPartnerContacts<T>(rows: T[]): T[]
