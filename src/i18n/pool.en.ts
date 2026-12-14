/**
 * The English text pool (spec etap 3, ch. 10). Empty until the first batch is
 * written and accepted; every card then keeps its own text. The format, `when`
 * and the placeholders are described in `src/lib/cards/copyPool.ts`, the slots
 * and facts of each card in `docs/pula-tekstow-sloty.md`.
 */
import type { CopyVariant } from "../lib/cards/copyPool";

export const POOL_EN: CopyVariant[] = [];
