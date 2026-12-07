import type { Prisma } from '@prisma/client';
import prisma from './prisma';

export interface StockMovementInput {
  productId: string;
  type: Prisma.StockMovementCreateManyInput['type'];
  /** Signed change: negative for stock leaving, positive for stock arriving. */
  quantity: number;
  balanceAfter?: number | null;
  reason?: string | null;
  reference?: string | null;
  userId?: string | null;
}

let ledgerAvailable = true;

function isMissingLedger(error: unknown): boolean {
  const code = (error as { code?: string } | null)?.code;
  if (code === 'P2021') return true;
  const message = error instanceof Error ? error.message : '';
  return /stock_movements/.test(message) && /does not exist/i.test(message);
}

/**
 * Append entries to the stock ledger.
 *
 * The ledger is written after the sale/purchase transaction has committed and
 * failures are swallowed (with one warning): a deployment whose database has
 * not run the `stock_movements` migration yet keeps selling, it just does not
 * keep history until `prisma migrate deploy` is applied.
 */
export async function recordStockMovements(entries: StockMovementInput[]): Promise<void> {
  if (!entries.length || !ledgerAvailable) return;

  try {
    await prisma.stockMovement.createMany({ data: entries });
  } catch (error) {
    if (isMissingLedger(error)) {
      ledgerAvailable = false;
      console.warn(
        '[stock] stock_movements table is missing; run `npx prisma migrate deploy` to start recording the stock ledger.'
      );
      return;
    }
    console.error('[stock] unable to record stock movements:', error);
  }
}
