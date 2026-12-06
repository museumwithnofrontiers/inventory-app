/** Types of `related-order.mjs`. */

export function orderRelatedLinks<
  T extends {
    source_id: string
    target_id: string
    display_order?: number | null
    target_internal_name?: string | null
  },
>(rows: readonly T[]): T[]
