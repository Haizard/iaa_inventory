import prisma from './prisma';
import { daysUntil } from './reminders';

const num = (value: unknown): number => {
  if (value === null || value === undefined) return 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.round(parsed * 100) / 100 : 0;
};

const day = (value: Date | null): string | null => (value ? value.toISOString().slice(0, 10) : null);

/** Read-only, permission-scoped business data used to ground staff AI answers. */
export async function buildStaffContext() {
  const [
    products,
    recentSales,
    recentPurchases,
    invoices,
    users,
    saleGroups,
    purchaseGroups,
  ] = await Promise.all([
    prisma.product.findMany({
      select: {
        id: true,
        name: true,
        sku: true,
        barcode: true,
        price: true,
        costPrice: true,
        quantity: true,
        minStock: true,
        warehouse: true,
        storageLocation: true,
        status: true,
        canBeSold: true,
        availableOnline: true,
        trackInventory: true,
        category: { select: { name: true } },
        brand: { select: { name: true } },
        supplier: { select: { name: true } },
      },
      orderBy: { name: 'asc' },
      take: 500,
    }),
    prisma.sale.findMany({
      orderBy: { createdAt: 'desc' },
      take: 25,
      select: {
        id: true,
        invoiceNo: true,
        totalAmount: true,
        status: true,
        createdAt: true,
        customer: { select: { name: true } },
        user: { select: { name: true } },
        items: {
          select: {
            quantity: true,
            subtotal: true,
            product: { select: { name: true, sku: true } },
          },
        },
      },
    }),
    prisma.purchase.findMany({
      orderBy: { createdAt: 'desc' },
      take: 25,
      select: {
        id: true,
        referenceNo: true,
        totalAmount: true,
        status: true,
        createdAt: true,
        supplier: { select: { name: true } },
        user: { select: { name: true } },
        items: {
          select: {
            quantity: true,
            subtotal: true,
            product: { select: { name: true, sku: true } },
          },
        },
      },
    }),
    prisma.invoice.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        number: true,
        type: true,
        status: true,
        customerName: true,
        totalAmount: true,
        amountPaid: true,
        dueDate: true,
        issueDate: true,
      },
    }),
    prisma.user.findMany({
      select: {
        name: true,
        email: true,
        createdAt: true,
        role: { select: { name: true } },
        _count: { select: { sales: true, purchases: true, invoices: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
    prisma.saleItem.groupBy({
      by: ['productId'],
      _sum: { quantity: true, subtotal: true },
      orderBy: { _sum: { subtotal: 'desc' } },
      take: 15,
    }),
    // Only the 300 most purchased SKUs are needed for the loss heuristic;
    // sorting server-side keeps the set stable instead of an arbitrary cut.
    prisma.purchaseItem.groupBy({
      by: ['productId'],
      _sum: { quantity: true },
      orderBy: { _sum: { quantity: 'desc' } },
      take: 300,
    }),
  ]);

  const productById = new Map(products.map((product) => [product.id, product]));
  const soldByProduct = new Map(saleGroups.map((row) => [row.productId, num(row._sum.quantity)]));
  const purchasedByProduct = new Map(
    purchaseGroups.map((row) => [row.productId, num(row._sum.quantity)])
  );

  const lowStock = products
    .filter((product) => product.trackInventory && product.quantity <= product.minStock)
    .map((product) => ({
      name: product.name,
      sku: product.sku,
      quantity: product.quantity,
      minStock: product.minStock,
      warehouse: product.warehouse,
      shelf: product.storageLocation,
      price: num(product.price),
    }));

  const outOfStock = lowStock.filter((product) => product.quantity <= 0);

  const shelfMap: Record<string, Array<{ name: string; sku: string; quantity: number }>> = {};
  for (const product of products) {
    const shelf = product.storageLocation?.trim();
    if (!shelf) continue;
    const key = product.warehouse ? `${product.warehouse} / ${shelf}` : shelf;
    if (!shelfMap[key]) shelfMap[key] = [];
    if (shelfMap[key].length < 15) {
      shelfMap[key].push({ name: product.name, sku: product.sku, quantity: product.quantity });
    }
  }

  const unlocatedProducts = products
    .filter((product) => product.trackInventory && !product.storageLocation?.trim())
    .map((product) => ({ name: product.name, sku: product.sku, quantity: product.quantity }));

  const topProducts = saleGroups
    .map((row) => {
      const product = productById.get(row.productId);
      return {
        name: product?.name || row.productId,
        sku: product?.sku || null,
        quantitySold: num(row._sum.quantity),
        revenue: num(row._sum.subtotal),
        currentStock: product?.quantity ?? null,
        unitPrice: product ? num(product.price) : null,
        unitCost: product ? num(product.costPrice) : null,
      };
    })
    .filter((row) => row.name);

  const potentialLoss = products
    .filter((product) => product.trackInventory)
    .map((product) => {
      const purchased = purchasedByProduct.get(product.id) ?? 0;
      const sold = soldByProduct.get(product.id) ?? 0;
      const expected = purchased - sold;
      const discrepancy = expected - product.quantity;
      return {
        name: product.name,
        sku: product.sku,
        purchased,
        sold,
        currentStock: product.quantity,
        discrepancy: Math.round(discrepancy),
      };
    })
    .filter((row) => row.discrepancy > 0)
    .sort((a, b) => b.discrepancy - a.discrepancy)
    .slice(0, 20);

  const paymentGaps = invoices
    .filter((invoice) => invoice.type === 'INVOICE' && invoice.status === 'ISSUED')
    .map((invoice) => {
      const balance = Math.max(num(invoice.totalAmount) - num(invoice.amountPaid), 0);
      const days = daysUntil(invoice.dueDate);
      return {
        number: invoice.number,
        customer: invoice.customerName,
        total: num(invoice.totalAmount),
        paid: num(invoice.amountPaid),
        balance,
        dueDate: day(invoice.dueDate),
        overdue: days !== null && days < 0,
      };
    })
    .filter((invoice) => invoice.balance > 0);

  const totalOutstanding = paymentGaps.reduce((sum, invoice) => sum + invoice.balance, 0);
  const overdueAmount = paymentGaps
    .filter((invoice) => invoice.overdue)
    .reduce((sum, invoice) => sum + invoice.balance, 0);

  const fastMoverSkus = new Set(topProducts.slice(0, 8).map((product) => product.sku));
  const opportunities = [
    ...lowStock
      .filter((product) => fastMoverSkus.has(product.sku))
      .slice(0, 8)
      .map((product) => ({
        type: 'RESTOCK_FAST_MOVER',
        product: product.name,
        detail: `Only ${product.quantity} left, minimum ${product.minStock}, but it is among the top selling products.`,
      })),
    ...topProducts
      .filter((product) => product.unitPrice !== null && product.unitCost !== null)
      .map((product) => ({
        type: 'MARGIN_CHECK',
        product: product.name,
        detail: `Selling price ${product.unitPrice}, cost ${product.unitCost}, gross margin ${Math.round(((product.unitPrice! - product.unitCost!) / product.unitPrice!) * 100)}%.`,
      }))
      .filter((row) => row.detail.includes('margin'))
      .slice(0, 8),
    ...outOfStock.slice(0, 8).map((product) => ({
      type: 'OUT_OF_STOCK',
      product: product.name,
      detail: `No stock on hand; consider replenishment or substitution.`,
    })),
  ];

  return {
    generatedAt: new Date().toISOString(),
    totals: {
      products: products.length,
      lowStock: lowStock.length,
      outOfStock: outOfStock.length,
      activeUsers: users.length,
      recentSales: recentSales.length,
      recentPurchases: recentPurchases.length,
      invoices: invoices.length,
    },
    money: { totalOutstanding, overdueAmount, currency: 'TZS' },
    lowStock,
    outOfStock,
    shelfMap,
    unlocatedProducts,
    topProducts,
    potentialLoss,
    paymentGaps: paymentGaps.slice(0, 25),
    opportunities,
    recentSales: recentSales.slice(0, 15).map((sale) => ({
      number: sale.invoiceNo,
      date: day(sale.createdAt),
      customer: sale.customer?.name || null,
      handledBy: sale.user?.name || null,
      total: num(sale.totalAmount),
      status: sale.status,
      items: sale.items.map((item) => ({
        product: item.product?.name || 'Unknown',
        quantity: num(item.quantity),
        subtotal: num(item.subtotal),
      })),
    })),
    recentPurchases: recentPurchases.slice(0, 15).map((purchase) => ({
      number: purchase.referenceNo,
      date: day(purchase.createdAt),
      supplier: purchase.supplier?.name || null,
      handledBy: purchase.user?.name || null,
      total: num(purchase.totalAmount),
      status: purchase.status,
      items: purchase.items.map((item) => ({
        product: item.product?.name || 'Unknown',
        quantity: num(item.quantity),
        subtotal: num(item.subtotal),
      })),
    })),
    staffActivity: users.map((user) => ({
      name: user.name,
      email: user.email,
      role: user.role.name,
      sales: user._count.sales,
      purchases: user._count.purchases,
      invoices: user._count.invoices,
      joined: day(user.createdAt),
    })),
  };
}

/** Customer-safe catalogue context for the public seller chatbot. */
export async function buildPublicSellerContext() {
  const products = await prisma.product.findMany({
    where: { status: 'ACTIVE', canBeSold: true, availableOnline: true },
    select: {
      id: true,
      name: true,
      sku: true,
      shortDescription: true,
      price: true,
      currency: true,
      unit: true,
      quantity: true,
      minStock: true,
      featured: true,
      category: { select: { name: true } },
      brand: { select: { name: true } },
    },
    orderBy: [{ featured: 'desc' }, { name: 'asc' }],
    take: 80,
  });

  return {
    generatedAt: new Date().toISOString(),
    products: products.map((product) => ({
      id: product.id,
      name: product.name,
      sku: product.sku,
      description: product.shortDescription,
      price: num(product.price),
      currency: product.currency,
      unit: product.unit,
      inStock: product.quantity > 0,
      stockLevel: product.quantity <= product.minStock ? 'low' : product.quantity > 0 ? 'available' : 'out',
      category: product.category?.name || null,
      brand: product.brand?.name || null,
      featured: product.featured,
    })),
  };
}

export const stringifyContext = (context: unknown): string => JSON.stringify(context, null, 2);
