import prisma from './prisma';
import { barcodeForSku, generateEan13, normalizeBarcode } from './barcode';

/**
 * Barcode assignment helpers shared by product routes and seed scripts.
 * Generated codes always use the internal EAN-13 prefix and are checked
 * against the database before they are handed out, so every sellable item
 * gets a unique, scannable code.
 */

// Both the main Prisma client and a $transaction client work here. Their
// generated types differ slightly, so use a structural type rather than
// tying this helper to one concrete PrismaClient instance.
type PrismaClientLike = {
  product: {
    findUnique: (...args: any[]) => any;
    findMany: (...args: any[]) => any;
    update: (...args: any[]) => any;
  };
};

async function isAvailable(code: string, db: PrismaClientLike, excludeProductId?: string) {
  const owner = await db.product.findUnique({
    where: { barcode: code },
    select: { id: true },
  });
  return !owner || owner.id === excludeProductId;
}

/** Return a fresh random internal EAN-13 that is not used by another product. */
export async function getUnusedBarcode(db: PrismaClientLike = prisma): Promise<string> {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const code = generateEan13();
    if (await isAvailable(code, db)) return code;
  }
  throw new Error('Unable to generate a unique barcode');
}

/**
 * Stable barcode for a SKU. Used by seeds so a reseed keeps the same label.
 * Falls back to a random code if a hash collision cannot be resolved.
 */
export async function barcodeForProductSku(
  sku: string,
  db: PrismaClientLike = prisma
): Promise<string> {
  const normalized = normalizeBarcode(sku) || 'SKU';
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const code = barcodeForSku(normalized, attempt);
    if (await isAvailable(code, db)) return code;
  }
  return getUnusedBarcode(db);
}

/** Find the product, if any, that already owns a barcode. */
export async function findBarcodeOwner(
  barcode: string,
  db: PrismaClientLike = prisma
): Promise<{ id: string } | null> {
  const code = normalizeBarcode(barcode);
  if (!code) return null;
  return db.product.findUnique({ where: { barcode: code }, select: { id: true } });
}

/** Assign internal barcodes to every product that does not have one yet. */
export async function assignMissingBarcodes(db: PrismaClientLike = prisma): Promise<number> {
  const products = await db.product.findMany({
    where: { barcode: null },
    select: { id: true, sku: true },
  });

  let updated = 0;
  for (const product of products) {
    const code = await barcodeForProductSku(product.sku, db);
    await db.product.update({ where: { id: product.id }, data: { barcode: code } });
    updated += 1;
  }
  return updated;
}
