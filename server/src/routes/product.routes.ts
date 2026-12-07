import express, { Router, Response } from 'express';
import { body, validationResult } from 'express-validator';
import prisma from '../lib/prisma';
import { authenticate, requireModule, AuthRequest } from '../middleware/auth.middleware';
import { normalizeBarcode } from '../lib/barcode';
import {
  assignMissingBarcodes,
  barcodeForProductSku,
  findBarcodeOwner,
  getUnusedBarcode,
} from '../lib/barcode-assignment';
import { recordStockMovements } from '../lib/stock';

const router = Router();
router.use(authenticate);
router.use(requireModule('products'));

const optionalText = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? null : value ?? null;

const optionalNumber = (value: unknown) =>
  value === '' || value === undefined || value === null ? null : Number(value);

const optionalDate = (value: unknown) =>
  typeof value === 'string' && value ? new Date(value) : null;

/**
 * Shelves are typed by hand, so the same rack could otherwise be stored as
 * "a-01", "A-01 " and "A - 01" and split into three. Codes are stored
 * upper-cased with single separators, which keeps grouping and filtering
 * reliable once a godown has hundreds of them.
 */
const normalizeShelf = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const cleaned = value
    .trim()
    .toUpperCase()
    .replace(/\s*-\s*/g, '-')
    .replace(/\s+/g, ' ');
  return cleaned.length ? cleaned : null;
};

const productDataFromBody = (bodyData: any, barcode: string | null) => ({
  name: String(bodyData.name ?? '').trim(),
  shortDescription: optionalText(bodyData.shortDescription) as string | null,
  description: optionalText(bodyData.description) as string | null,
  sku: String(bodyData.sku ?? '').trim(),
  barcode,
  imageUrl: optionalText(bodyData.imageUrl) as string | null,
  productType: bodyData.productType || 'PHYSICAL',
  price: Number(bodyData.price),
  costPrice: Number(bodyData.costPrice),
  wholesalePrice: optionalNumber(bodyData.wholesalePrice) as number | null,
  minSellingPrice: optionalNumber(bodyData.minSellingPrice) as number | null,
  taxRate: optionalNumber(bodyData.taxRate) as number | null,
  discountRate: optionalNumber(bodyData.discountRate) as number | null,
  currency: String(bodyData.currency || 'TZS').trim(),
  quantity: Number(bodyData.quantity ?? 0),
  minStock: Number(bodyData.minStock ?? 10),
  maxStock: optionalNumber(bodyData.maxStock) as number | null,
  trackInventory: bodyData.trackInventory ?? true,
  unit: String(bodyData.unit || 'pcs').trim(),
  purchaseUnit: optionalText(bodyData.purchaseUnit) as string | null,
  sellingUnit: optionalText(bodyData.sellingUnit) as string | null,
  unitConversion: optionalText(bodyData.unitConversion) as string | null,
  warehouse: optionalText(bodyData.warehouse) as string | null,
  storageLocation: normalizeShelf(bodyData.storageLocation),
  expiryDate: optionalDate(bodyData.expiryDate) as Date | null,
  batchNumber: optionalText(bodyData.batchNumber) as string | null,
  status: bodyData.status || 'ACTIVE',
  canBeSold: bodyData.canBeSold ?? true,
  featured: bodyData.featured ?? false,
  availableOnline: bodyData.availableOnline ?? false,
  availableInStore: bodyData.availableInStore ?? true,
  allowBackorders: bodyData.allowBackorders ?? false,
  supplierSku: optionalText(bodyData.supplierSku) as string | null,
  supplierLeadTimeDays: optionalNumber(bodyData.supplierLeadTimeDays) as number | null,
  shippingWeight: optionalNumber(bodyData.shippingWeight) as number | null,
  shippingLength: optionalNumber(bodyData.shippingLength) as number | null,
  shippingWidth: optionalNumber(bodyData.shippingWidth) as number | null,
  shippingHeight: optionalNumber(bodyData.shippingHeight) as number | null,
  shippingClass: optionalText(bodyData.shippingClass) as string | null,
  categoryId: String(bodyData.categoryId ?? '').trim(),
  brandId: optionalText(bodyData.brandId) as string | null,
  supplierId: optionalText(bodyData.supplierId) as string | null,
});

// GET /api/products
// Without `page`/`pageSize` this returns a plain array (the POS, purchasing and
// invoicing screens need the whole catalogue). With either parameter it returns
// `{ items, total, page, pageSize, totalPages }` for the paged admin table.
router.get('/', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { search, categoryId, lowStock, shelf, shelfSearch, unassigned } = req.query;

    // Built as an AND list so a text search and a shelf filter can be combined
    // (two object spreads of `OR` would silently overwrite each other).
    const conditions: any[] = [];

    if (search) {
      conditions.push({
        OR: [
          { name: { contains: String(search), mode: 'insensitive' as const } },
          { sku: { contains: String(search), mode: 'insensitive' as const } },
          { barcode: { contains: String(search), mode: 'insensitive' as const } },
        ],
      });
    }
    if (categoryId) conditions.push({ categoryId: String(categoryId) });
    // Exact shelf match drives the "open this shelf" view.
    if (shelf) conditions.push({ storageLocation: { equals: String(shelf), mode: 'insensitive' as const } });
    // Partial match powers the shelf search box.
    if (shelfSearch) {
      conditions.push({ storageLocation: { contains: String(shelfSearch), mode: 'insensitive' as const } });
    }
    if (unassigned === 'true') {
      conditions.push({ OR: [{ storageLocation: null }, { storageLocation: '' }] });
    }

    const where: any = conditions.length ? { AND: conditions } : {};

    const include = {
      category: { select: { id: true, name: true } },
      brand: { select: { id: true, name: true } },
      supplier: { select: { id: true, name: true } },
    };
    const orderBy = { createdAt: 'desc' as const };

    const paginated = req.query.page !== undefined || req.query.pageSize !== undefined;
    const page = Math.max(1, Math.floor(Number(req.query.page)) || 1);
    const pageSize = Math.min(100, Math.max(1, Math.floor(Number(req.query.pageSize)) || 25));

    let items: any[];
    let total: number;

    if (lowStock === 'true') {
      // Comparing quantity with minStock is a column-to-column comparison, so
      // this narrow view is filtered in memory and then paged.
      const all = await prisma.product.findMany({ where, include, orderBy });
      const filtered = all.filter((product) => product.quantity <= product.minStock);
      total = filtered.length;
      items = paginated ? filtered.slice((page - 1) * pageSize, page * pageSize) : filtered;
    } else if (paginated) {
      const [rows, count] = await prisma.$transaction([
        prisma.product.findMany({
          where,
          include,
          orderBy,
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
        prisma.product.count({ where }),
      ]);
      items = rows;
      total = count;
    } else {
      items = await prisma.product.findMany({ where, include, orderBy });
      total = items.length;
    }

    if (!paginated) {
      res.json(items);
      return;
    }

    res.json({
      items,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    });
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/products/shelves — the shelf map: what is stored where
// Returns one entry per shelf code with its contents, so staff can answer
// "what is on B-02?" without opening products one at a time.
router.get('/shelves', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const products = await prisma.product.findMany({
      where: { trackInventory: true },
      select: {
        id: true,
        name: true,
        sku: true,
        barcode: true,
        quantity: true,
        minStock: true,
        unit: true,
        price: true,
        status: true,
        storageLocation: true,
        warehouse: true,
        category: { select: { id: true, name: true } },
      },
      orderBy: [{ storageLocation: 'asc' }, { name: 'asc' }],
    });

    type ShelfProduct = {
      id: string;
      name: string;
      sku: string;
      barcode: string | null;
      quantity: number;
      minStock: number;
      unit: string;
      price: number;
      category: { id: string; name: string } | null;
      status: string;
      stockStatus: 'in_stock' | 'low_stock' | 'out_of_stock';
    };

    type Shelf = {
      location: string;
      warehouse: string | null;
      productCount: number;
      totalUnits: number;
      stockValue: number;
      lowStockCount: number;
      outOfStockCount: number;
      products: ShelfProduct[];
    };

    const detail = (product: (typeof products)[number]): ShelfProduct => ({
      id: product.id,
      name: product.name,
      sku: product.sku,
      barcode: product.barcode,
      quantity: product.quantity,
      minStock: product.minStock,
      unit: product.unit,
      price: Number(product.price),
      category: product.category,
      status: product.status,
      stockStatus:
        product.quantity <= 0 ? 'out_of_stock' : product.quantity <= product.minStock ? 'low_stock' : 'in_stock',
    });

    const shelves = new Map<string, Shelf>();
    const unassigned: ShelfProduct[] = [];

    for (const product of products) {
      const location = product.storageLocation?.trim();
      if (!location) {
        unassigned.push(detail(product));
        continue;
      }

      const key = location.toUpperCase();
      let shelf = shelves.get(key);
      if (!shelf) {
        shelf = {
          location: key,
          warehouse: product.warehouse,
          productCount: 0,
          totalUnits: 0,
          stockValue: 0,
          lowStockCount: 0,
          outOfStockCount: 0,
          products: [],
        };
        shelves.set(key, shelf);
      }

      shelf.productCount += 1;
      shelf.totalUnits += product.quantity;
      shelf.stockValue += Number(product.price) * product.quantity;
      if (product.quantity <= 0) shelf.outOfStockCount += 1;
      else if (product.quantity <= product.minStock) shelf.lowStockCount += 1;
      // A shelf can legitimately hold hundreds of lines; the first 100 keep the
      // payload sane while the products endpoint can page the rest.
      if (shelf.products.length < 100) shelf.products.push(detail(product));
    }

    let list = [...shelves.values()].sort((a, b) =>
      a.location.localeCompare(b.location, undefined, { numeric: true, sensitivity: 'base' })
    );

    const search = typeof req.query.search === 'string' ? req.query.search.trim().toUpperCase() : '';
    if (search) {
      list = list.filter(
        (shelf) =>
          shelf.location.includes(search) ||
          shelf.products.some(
            (product) =>
              product.name.toUpperCase().includes(search) || product.sku.toUpperCase().includes(search)
          )
      );
    }

    res.json({
      shelves: list,
      unassigned: {
        productCount: unassigned.length,
        totalUnits: unassigned.reduce((sum, product) => sum + product.quantity, 0),
        products: unassigned.slice(0, 100),
      },
      totalShelves: list.length,
      totalUnits: list.reduce((sum, shelf) => sum + shelf.totalUnits, 0),
      totalValue: list.reduce((sum, shelf) => sum + shelf.stockValue, 0),
    });
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/products/barcode/:code — scanner / POS lookup
router.get('/barcode/:code', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const code = normalizeBarcode(req.params.code);
    if (!code) {
      res.status(400).json({ message: 'Enter a barcode' });
      return;
    }

    const product = await prisma.product.findFirst({
      where: {
        OR: [
          { barcode: { equals: code, mode: 'insensitive' } },
          { sku: { equals: code, mode: 'insensitive' } },
        ],
      },
      include: { category: true, brand: true, supplier: true },
    });

    if (!product) {
      res.status(404).json({ message: `No product matches barcode ${code}` });
      return;
    }

    res.json({
      ...product,
      quantityAvailable: product.quantity,
      stockStatus:
        product.quantity <= 0 ? 'out_of_stock' : product.quantity <= product.minStock ? 'low_stock' : 'in_stock',
      canSell: product.status === 'ACTIVE' && product.canBeSold && product.quantity > 0,
    });
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/products/barcodes/generate — reserve a fresh internal EAN-13 for a form
router.post('/barcodes/generate', async (_req: AuthRequest, res: Response): Promise<void> => {
  try {
    res.json({ barcode: await getUnusedBarcode() });
  } catch {
    res.status(500).json({ message: 'Unable to generate barcode' });
  }
});

// POST /api/products/barcodes/generate-missing — backfill existing catalogue
router.post('/barcodes/generate-missing', async (_req: AuthRequest, res: Response): Promise<void> => {
  try {
    const updated = await prisma.$transaction((tx) => assignMissingBarcodes(tx));
    res.json({ updated });
  } catch {
    res.status(500).json({ message: 'Unable to generate barcodes' });
  }
});

// POST /api/products/image — upload a product photo (binary body, image/*)
// Stored in Supabase Storage when configured; the product keeps the public URL.
router.post(
  '/image',
  express.raw({ type: 'image/*', limit: '8mb' }),
  async (req: AuthRequest, res: Response): Promise<void> => {
    const supabaseUrl = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const bucket = process.env.SUPABASE_BUCKET || 'product-images';

    if (!supabaseUrl || !serviceKey) {
      res.status(503).json({
        message:
          'Image storage is not configured. Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and SUPABASE_BUCKET, or paste an image URL instead.',
      });
      return;
    }

    const contentType = String(req.headers['content-type'] || '').split(';')[0].toLowerCase();
    const extension = ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' } as Record<string, string>)[contentType];

    if (!extension) {
      res.status(415).json({ message: 'Upload a JPEG, PNG, WebP or GIF image' });
      return;
    }

    const body = req.body as Buffer;
    if (!Buffer.isBuffer(body) || body.length === 0) {
      res.status(400).json({ message: 'The uploaded file is empty' });
      return;
    }

    const filePath = `products/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extension}`;

    try {
      const upload = await fetch(`${supabaseUrl}/storage/v1/object/${bucket}/${filePath}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${serviceKey}`,
          apikey: serviceKey,
          'Content-Type': contentType,
          'x-upsert': 'true',
        },
        body,
      });

      if (!upload.ok) {
        console.error('[products] storage upload failed:', upload.status, await upload.text());
        res.status(502).json({ message: 'The image could not be stored. Check the Supabase bucket settings.' });
        return;
      }

      res.status(201).json({
        url: `${supabaseUrl}/storage/v1/object/public/${bucket}/${filePath}`,
      });
    } catch (error) {
      console.error('[products] storage upload error:', error);
      res.status(502).json({ message: 'The image could not be stored right now.' });
    }
  }
);

// GET /api/products/:id/movements — stock ledger for one product
router.get('/:id/movements', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const take = Math.min(200, Math.max(1, Math.floor(Number(req.query.limit)) || 50));
    const movements = await prisma.stockMovement.findMany({
      where: { productId: String(req.params.id) },
      include: { user: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' },
      take,
    });
    res.json(movements);
  } catch (err: any) {
    if (err?.code === 'P2021') {
      res.status(503).json({
        message: 'Stock history is not available yet. Run the database migration first.',
      });
      return;
    }
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/products/:id
router.get('/:id', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const product = await prisma.product.findUnique({
      where: { id: String(req.params.id) },
      include: { category: true, brand: true, supplier: true },
    });
    if (!product) {
      res.status(404).json({ message: 'Product not found' });
      return;
    }
    res.json(product);
  } catch {
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/products
router.post(
  '/',
  [
    body('name').notEmpty().trim(),
    body('sku').notEmpty().trim(),
    body('productType').optional().isIn(['PHYSICAL', 'DIGITAL', 'SERVICE', 'BUNDLE', 'VARIABLE']),
    body('status').optional().isIn(['ACTIVE', 'DRAFT', 'ARCHIVED', 'DISCONTINUED']),
    body('price').isNumeric(),
    body('costPrice').isNumeric(),
    body('categoryId').notEmpty(),
  ],
  async (req: AuthRequest, res: Response): Promise<void> => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json({ errors: errors.array() });
      return;
    }

    try {
      const requested = normalizeBarcode(req.body.barcode);
      if (requested) {
        const owner = await findBarcodeOwner(requested);
        if (owner) {
          res.status(409).json({ message: 'This barcode is already assigned to another product' });
          return;
        }
      }

      // Every sellable product must have a scannable code. If the form leaves
      // the field blank, derive a stable internal EAN-13 from the SKU.
      const barcode = requested ?? (await barcodeForProductSku(String(req.body.sku ?? '')));
      const product = await prisma.product.create({
        data: productDataFromBody(req.body, barcode),
        include: { category: true, brand: true, supplier: true },
      });

      // Opening stock is the first entry of the ledger, so the history of a
      // product starts with how much was counted in at creation.
      await recordStockMovements([
        {
          productId: product.id,
          type: 'OPENING',
          quantity: product.quantity,
          balanceAfter: product.quantity,
          reason: 'Opening stock',
          userId: req.user!.id,
        },
      ]);

      res.status(201).json(product);
    } catch (err: any) {
      if (err.code === 'P2002') {
        res.status(409).json({ message: 'SKU or barcode already exists' });
        return;
      }
      res.status(500).json({ message: 'Server error' });
    }
  }
);

// PUT /api/products/:id
router.put('/:id', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.product.findUnique({
      where: { id },
      select: { sku: true, barcode: true, quantity: true },
    });
    if (!existing) {
      res.status(404).json({ message: 'Product not found' });
      return;
    }

    const requested = normalizeBarcode(req.body.barcode);
    let barcode = existing.barcode;

    // A blank field keeps the current code; a changed code must be unique.
    if (requested && requested !== existing.barcode) {
      const owner = await findBarcodeOwner(requested);
      if (owner && owner.id !== id) {
        res.status(409).json({ message: 'This barcode is already assigned to another product' });
        return;
      }
      barcode = requested;
    }
    if (!barcode) {
      barcode = await barcodeForProductSku(String(req.body.sku ?? existing.sku));
    }

    const product = await prisma.product.update({
      where: { id },
      data: productDataFromBody(req.body, barcode),
      include: { category: true, brand: true, supplier: true },
    });

    // A quantity typed into the edit form is a manual stock adjustment and goes
    // into the ledger with the signed difference.
    const delta = product.quantity - existing.quantity;
    if (delta !== 0) {
      await recordStockMovements([
        {
          productId: product.id,
          type: 'ADJUSTMENT',
          quantity: delta,
          balanceAfter: product.quantity,
          reason: 'Stock edited in the product form',
          userId: req.user!.id,
        },
      ]);
    }

    res.json(product);
  } catch (err: any) {
    if (err.code === 'P2025') {
      res.status(404).json({ message: 'Product not found' });
      return;
    }
    if (err.code === 'P2002') {
      res.status(409).json({ message: 'SKU or barcode already exists' });
      return;
    }
    res.status(500).json({ message: 'Server error' });
  }
});

// DELETE /api/products/:id
router.delete('/:id', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    await prisma.product.delete({ where: { id: String(req.params.id) } });
    res.json({ message: 'Product deleted' });
  } catch (err: any) {
    if (err.code === 'P2025') {
      res.status(404).json({ message: 'Product not found' });
      return;
    }
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;
