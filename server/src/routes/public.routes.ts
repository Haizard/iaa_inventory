import { Router, Request, Response } from 'express';
import prisma from '../lib/prisma';
import { normalizeBarcode } from '../lib/barcode';

const router = Router();

/**
 * Public storefront API — no authentication.
 * Exposes only catalogue-safe fields (no cost price, supplier data or
 * internal warehouse locations).
 */

type ProductLike = {
  id: string;
  name: string;
  shortDescription: string | null;
  description: string | null;
  sku: string;
  barcode: string | null;
  imageUrl: string | null;
  productType: string;
  price: unknown;
  currency: string;
  unit: string;
  quantity: number;
  minStock: number;
  batchNumber: string | null;
  expiryDate: Date | null;
  featured: boolean;
  availableOnline: boolean;
  availableInStore: boolean;
  createdAt: Date;
  category?: { id: string; name: string } | null;
  brand?: { id: string; name: string } | null;
};

function stockStatus(quantity: number, minStock: number): 'in_stock' | 'low_stock' | 'out_of_stock' {
  if (quantity <= 0) return 'out_of_stock';
  if (quantity <= minStock) return 'low_stock';
  return 'in_stock';
}

function toPublicProduct(product: ProductLike) {
  return {
    id: product.id,
    name: product.name,
    shortDescription: product.shortDescription,
    description: product.description,
    sku: product.sku,
    barcode: product.barcode,
    imageUrl: product.imageUrl,
    productType: product.productType,
    price: Number(product.price),
    currency: product.currency,
    unit: product.unit,
    featured: product.featured,
    availableOnline: product.availableOnline,
    availableInStore: product.availableInStore,
    inStock: product.quantity > 0,
    // A scanned product must show the real quantity left in stock.
    quantityAvailable: product.quantity,
    stockStatus: stockStatus(product.quantity, product.minStock),
    batchNumber: product.batchNumber,
    expiryDate: product.expiryDate ? product.expiryDate.toISOString() : null,
    category: product.category ?? null,
    brand: product.brand ?? null,
    createdAt: product.createdAt,
  };
}

const catalogueWhere = {
  status: 'ACTIVE' as const,
  canBeSold: true,
  availableOnline: true,
};

// A physical item can be scanned in-store even when it is not published on
// the website, so barcode lookups only require an active, sellable product.
const scannableWhere = {
  status: 'ACTIVE' as const,
  canBeSold: true,
};

// GET /api/public/products?search=&categoryId=&featured=true&limit=12
router.get('/products', async (req: Request, res: Response): Promise<void> => {
  try {
    const { search, categoryId, featured, limit } = req.query;

    const parsedLimit = Number(limit);
    const take = Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.min(parsedLimit, 60) : 60;

    const products = await prisma.product.findMany({
      where: {
        ...catalogueWhere,
        ...(search
          ? {
              OR: [
                { name: { contains: String(search), mode: 'insensitive' as const } },
                { shortDescription: { contains: String(search), mode: 'insensitive' as const } },
                { description: { contains: String(search), mode: 'insensitive' as const } },
                { sku: { contains: String(search), mode: 'insensitive' as const } },
                { barcode: { contains: String(search), mode: 'insensitive' as const } },
              ],
            }
          : {}),
        ...(categoryId ? { categoryId: String(categoryId) } : {}),
        ...(featured === 'true' ? { featured: true } : {}),
      },
      include: {
        category: { select: { id: true, name: true } },
        brand: { select: { id: true, name: true } },
      },
      orderBy: [{ featured: 'desc' }, { name: 'asc' }],
      take,
    });

    res.json(products.map(toPublicProduct));
  } catch {
    res.status(500).json({ message: 'Unable to load products' });
  }
});

// GET /api/public/products/:id
router.get('/products/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const product = await prisma.product.findFirst({
      where: { id: String(req.params.id), ...catalogueWhere },
      include: {
        category: { select: { id: true, name: true } },
        brand: { select: { id: true, name: true } },
      },
    });

    if (!product) {
      res.status(404).json({ message: 'Product not found' });
      return;
    }

    res.json(toPublicProduct(product));
  } catch {
    res.status(500).json({ message: 'Unable to load product' });
  }
});

// GET /api/public/barcode/:code — public product lookup, no login required.
// Only customer-safe fields are returned (never cost, supplier or warehouse data).
router.get('/barcode/:code', async (req: Request, res: Response): Promise<void> => {
  try {
    const code = normalizeBarcode(req.params.code);
    if (!code) {
      res.status(400).json({ message: 'Enter a barcode' });
      return;
    }

    const product = await prisma.product.findFirst({
      where: {
        ...scannableWhere,
        OR: [
          { barcode: { equals: code, mode: 'insensitive' } },
          { sku: { equals: code, mode: 'insensitive' } },
        ],
      },
      include: {
        category: { select: { id: true, name: true } },
        brand: { select: { id: true, name: true } },
      },
    });

    if (!product) {
      res.status(404).json({ message: `No product matches barcode ${code}` });
      return;
    }

    res.json(toPublicProduct(product));
  } catch {
    res.status(500).json({ message: 'Unable to look up barcode' });
  }
});

// GET /api/public/categories
router.get('/categories', async (_req: Request, res: Response): Promise<void> => {
  try {
    const [categories, grouped] = await Promise.all([
      prisma.category.findMany({
        select: { id: true, name: true, description: true },
        orderBy: { name: 'asc' },
      }),
      prisma.product.groupBy({
        by: ['categoryId'],
        where: catalogueWhere,
        _count: { _all: true },
      }),
    ]);

    const countByCategory = new Map(
      grouped.map((row) => [row.categoryId, row._count._all] as const)
    );

    res.json(
      categories
        .map((category) => ({
          id: category.id,
          name: category.name,
          description: category.description,
          productCount: countByCategory.get(category.id) ?? 0,
        }))
        .filter((category) => category.productCount > 0)
    );
  } catch {
    res.status(500).json({ message: 'Unable to load categories' });
  }
});

// GET /api/public/stats
router.get('/stats', async (_req: Request, res: Response): Promise<void> => {
  // Storefront counters are non-critical. If one aggregate fails (for example a
  // temporary database/pooler issue), keep the page usable and log the cause.
  const [productsResult, categoriesResult, brandsResult, suppliersResult] = await Promise.allSettled([
    prisma.product.count({ where: catalogueWhere }),
    prisma.product.groupBy({ by: ['categoryId'], where: catalogueWhere }),
    prisma.product.groupBy({ by: ['brandId'], where: catalogueWhere }),
    prisma.supplier.count(),
  ]);

  const logFailure = (name: string, result: PromiseSettledResult<unknown>): void => {
    if (result.status === 'rejected') {
      console.error(`[public/stats] ${name} failed:`, result.reason);
    }
  };

  logFailure('product count', productsResult);
  logFailure('category groups', categoriesResult);
  logFailure('brand groups', brandsResult);
  logFailure('supplier count', suppliersResult);

  res.json({
    version: 'stats-v2',
    products: productsResult.status === 'fulfilled' ? productsResult.value : 0,
    categories: categoriesResult.status === 'fulfilled' ? categoriesResult.value.length : 0,
    brands:
      brandsResult.status === 'fulfilled'
        ? brandsResult.value.filter((row) => row.brandId).length
        : 0,
    suppliers: suppliersResult.status === 'fulfilled' ? suppliersResult.value : 0,
  });
});

export default router;
