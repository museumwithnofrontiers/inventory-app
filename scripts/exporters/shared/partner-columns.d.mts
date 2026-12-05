/** Types of `partner-columns.mjs`. */

export function partnerColumnsSelect(alias: string): string

export function withPartnerColumns(extra: unknown, row: Record<string, unknown>): unknown

export function restorePartnerColumns<T extends { extra?: unknown }>(rows: T[]): T[]

export function partnerContactsSelect(alias: string): string

export function partnerContacts(row: Record<string, unknown>): Record<string, string>[]

export function dropPartnerContacts<T>(rows: T[]): T[]
