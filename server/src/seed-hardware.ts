import prisma from './lib/prisma';
import { assignMissingBarcodes } from './lib/barcode-assignment';

/**
 * Adds a hardware catalogue for the public storefront.
 * Additive only: existing records are never deleted. Re-running is safe
 * because every record is upserted by its unique key.
 *
 * Run with: npx tsx src/seed-hardware.ts
 */

type ProductSeed = {
  sku: string;
  name: string;
  shortDescription: string;
  description: string;
  price: number;
  costPrice: number;
  quantity: number;
  minStock: number;
  unit: string;
  category: string;
  brand?: string;
  featured?: boolean;
};

const CATEGORIES: { name: string; description: string }[] = [
  { name: 'Building Materials', description: 'Cement, aggregates, steel and structural supplies' },
  { name: 'Tools & Equipment', description: 'Power tools, hand tools and site equipment' },
  { name: 'Plumbing', description: 'Pipes, fittings, tanks and water systems' },
  { name: 'Electrical', description: 'Cable, fittings, lighting and protection devices' },
  { name: 'Paint & Finishes', description: 'Paint, primers, fillers and finishing products' },
  { name: 'Safety & PPE', description: 'Protective equipment for site and workshop' },
];

const BRANDS: { name: string; description: string }[] = [
  { name: 'Simba Cement', description: 'Tanzanian cement manufacturer' },
  { name: 'Twiga Cement', description: 'Tanzanian cement manufacturer' },
  { name: 'Bosch', description: 'Power tools and equipment' },
  { name: 'Stanley', description: 'Hand tools and hardware' },
  { name: 'Sika', description: 'Construction chemicals and adhesives' },
  { name: 'Crown Paints', description: 'Decorative and protective coatings' },
  { name: 'KiliMax', description: 'Local plumbing and electrical fittings' },
];

const SUPPLIERS: { id: string; name: string; email: string; phone: string; address: string }[] = [
  {
    id: 'supplier-3',
    name: 'Kariakoo Hardware Distributors',
    email: 'orders@kariakoohardware.co.tz',
    phone: '+255-712-000-003',
    address: 'Kariakoo, Dar es Salaam, Tanzania',
  },
  {
    id: 'supplier-4',
    name: 'Arusha Build Mart',
    email: 'supply@arushabuildmart.co.tz',
    phone: '+255-712-000-004',
    address: 'Njiro Road, Arusha, Tanzania',
  },
];

const PRODUCTS: ProductSeed[] = [
  // Building materials
  { sku: 'BLD-001', name: 'Simba Cement 50kg', shortDescription: 'Portland cement, 50kg bag', description: 'General-purpose Portland cement for structural concrete, blockwork and plastering. Sold per 50kg bag.', price: 18500, costPrice: 15200, quantity: 240, minStock: 50, unit: 'bag', category: 'Building Materials', brand: 'Simba Cement', featured: true },
  { sku: 'BLD-002', name: 'Twiga Cement 50kg', shortDescription: 'Twiga Extra 32.5R, 50kg bag', description: 'Twiga Extra 32.5R cement for general construction. Consistent strength and workability. Sold per 50kg bag.', price: 17900, costPrice: 14800, quantity: 120, minStock: 50, unit: 'bag', category: 'Building Materials', brand: 'Twiga Cement' },
  { sku: 'BLD-003', name: 'River Sand', shortDescription: 'Washed river sand, per tonne', description: 'Clean washed river sand suitable for concrete mixing and screeding. Delivered per tonne within Arusha.', price: 45000, costPrice: 32000, quantity: 30, minStock: 10, unit: 'tonne', category: 'Building Materials' },
  { sku: 'BLD-004', name: 'Machine Cut Stones 6"', shortDescription: '6-inch machine cut building stones', description: 'Precision machine cut stones for wall construction. Sold per piece, delivered in bulk.', price: 1200, costPrice: 850, quantity: 800, minStock: 200, unit: 'piece', category: 'Building Materials' },
  { sku: 'BLD-005', name: 'Steel Reinforcement Bar 12mm', shortDescription: 'Deformed Y12 reinforcement bar, 12m', description: 'High-yield deformed steel reinforcement bar, 12mm diameter, 12 metre length. Compliant with local standards.', price: 24000, costPrice: 19500, quantity: 150, minStock: 40, unit: 'length', category: 'Building Materials', featured: true },

  // Tools
  { sku: 'TOL-001', name: 'Bosch Impact Drill 650W', shortDescription: 'Corded impact drill, 650W', description: 'Bosch GSB 13 RE 650W impact drill with variable speed, reverse and keyless chuck. Ideal for masonry, wood and metal.', price: 285000, costPrice: 232000, quantity: 18, minStock: 5, unit: 'unit', category: 'Tools & Equipment', brand: 'Bosch', featured: true },
  { sku: 'TOL-002', name: 'Stanley Claw Hammer 16oz', shortDescription: 'Steel shaft claw hammer', description: 'Stanley 16oz claw hammer with a forged steel head and shock-absorbing grip.', price: 32000, costPrice: 24000, quantity: 45, minStock: 10, unit: 'unit', category: 'Tools & Equipment', brand: 'Stanley' },
  { sku: 'TOL-003', name: 'Angle Grinder 850W', shortDescription: '115mm angle grinder', description: '850W angle grinder with 115mm disc capacity, side handle and spindle lock. Supplied with one cutting disc.', price: 165000, costPrice: 128000, quantity: 12, minStock: 4, unit: 'unit', category: 'Tools & Equipment' },
  { sku: 'TOL-004', name: 'Tape Measure 5m', shortDescription: '5 metre steel tape measure', description: 'Durable 5m steel tape measure with magnetic hook and belt clip.', price: 12000, costPrice: 7800, quantity: 60, minStock: 15, unit: 'unit', category: 'Tools & Equipment', brand: 'Stanley' },

  // Plumbing
  { sku: 'PLB-001', name: 'PVC Pipe 4" x 6m', shortDescription: '110mm PVC drainage pipe', description: '110mm diameter PVC drainage pipe, 6 metre length. Suitable for soil and waste systems.', price: 38000, costPrice: 29000, quantity: 70, minStock: 20, unit: 'length', category: 'Plumbing', brand: 'KiliMax' },
  { sku: 'PLB-002', name: 'Brass Bib Tap 1/2"', shortDescription: 'Chrome brass garden tap', description: '1/2 inch brass bib tap with chrome finish and replaceable washer.', price: 15000, costPrice: 9800, quantity: 90, minStock: 20, unit: 'unit', category: 'Plumbing', brand: 'KiliMax' },
  { sku: 'PLB-003', name: 'Water Tank 1000L', shortDescription: '1000 litre polyethylene tank', description: 'Food-grade 1000 litre water storage tank with lockable lid and threaded outlet. UV stabilised.', price: 420000, costPrice: 340000, quantity: 9, minStock: 3, unit: 'unit', category: 'Plumbing', featured: true },

  // Electrical
  { sku: 'ELE-001', name: 'Electrical Cable 2.5mm (100m)', shortDescription: 'Single core copper cable, 100m roll', description: '2.5mm single core copper cable supplied on a 100 metre roll. Suitable for lighting and socket circuits.', price: 185000, costPrice: 148000, quantity: 25, minStock: 8, unit: 'roll', category: 'Electrical' },
  { sku: 'ELE-002', name: 'LED Bulb 12W', shortDescription: 'E27 daylight LED bulb', description: '12W E27 LED bulb, 6500K daylight, approximately 1200 lumens. Low energy, long life.', price: 6500, costPrice: 4200, quantity: 180, minStock: 40, unit: 'unit', category: 'Electrical' },
  { sku: 'ELE-003', name: 'Circuit Breaker 32A', shortDescription: 'Single pole MCB, 32A', description: '32A single pole miniature circuit breaker with DIN rail mounting. Protects against overload and short circuit.', price: 28000, costPrice: 19500, quantity: 55, minStock: 15, unit: 'unit', category: 'Electrical' },

  // Paint
  { sku: 'PNT-001', name: 'Crown Emulsion Paint 20L', shortDescription: 'Interior matt emulsion, 20 litres', description: 'Premium interior matt emulsion for walls and ceilings. Good coverage and washability. 20 litre bucket.', price: 145000, costPrice: 112000, quantity: 22, minStock: 6, unit: 'bucket', category: 'Paint & Finishes', brand: 'Crown Paints', featured: true },
  { sku: 'PNT-002', name: 'Gloss Paint 4L', shortDescription: 'Oil-based gloss enamel, 4 litres', description: 'Hard-wearing oil-based gloss enamel for wood and metal. 4 litre tin.', price: 48000, costPrice: 36000, quantity: 34, minStock: 10, unit: 'tin', category: 'Paint & Finishes', brand: 'Crown Paints' },

  // Safety
  { sku: 'PPE-001', name: 'Safety Helmet', shortDescription: 'Industrial hard hat', description: 'Impact-resistant safety helmet with adjustable harness and chin strap.', price: 18000, costPrice: 12500, quantity: 75, minStock: 20, unit: 'unit', category: 'Safety & PPE' },
  { sku: 'PPE-002', name: 'Safety Boots', shortDescription: 'Steel toe cap work boots', description: 'Leather work boots with steel toe cap, oil-resistant sole and padded ankle support.', price: 65000, costPrice: 48000, quantity: 40, minStock: 12, unit: 'pair', category: 'Safety & PPE' },
  { sku: 'PPE-003', name: 'Reflective Vest', shortDescription: 'High-visibility safety vest', description: 'High-visibility reflective vest for site and road works. One size, adjustable.', price: 9500, costPrice: 6200, quantity: 110, minStock: 30, unit: 'unit', category: 'Safety & PPE' },
];

async function main() {
  console.log('🌱 Seeding hardware catalogue...');

  const categoryByName = new Map<string, string>();
  for (const category of CATEGORIES) {
    const record = await prisma.category.upsert({
      where: { name: category.name },
      update: { description: category.description },
      create: category,
    });
    categoryByName.set(record.name, record.id);
  }

  const brandByName = new Map<string, string>();
  for (const brand of BRANDS) {
    const record = await prisma.brand.upsert({
      where: { name: brand.name },
      update: {},
      create: brand,
    });
    brandByName.set(record.name, record.id);
  }

  for (const supplier of SUPPLIERS) {
    await prisma.supplier.upsert({
      where: { id: supplier.id },
      update: {},
      create: supplier,
    });
  }

  const supplierId = SUPPLIERS[0].id;

  for (const product of PRODUCTS) {
    const categoryId = categoryByName.get(product.category);
    if (!categoryId) throw new Error(`Unknown category: ${product.category}`);

    const data = {
      name: product.name,
      shortDescription: product.shortDescription,
      description: product.description,
      sku: product.sku,
      imageUrl: `/products/${product.sku.toLowerCase()}.jpg`,
      price: product.price,
      costPrice: product.costPrice,
      currency: 'TZS',
      quantity: product.quantity,
      minStock: product.minStock,
      unit: product.unit,
      sellingUnit: product.unit,
      productType: 'PHYSICAL' as const,
      status: 'ACTIVE' as const,
      canBeSold: true,
      featured: product.featured ?? false,
      availableOnline: true,
      availableInStore: true,
      trackInventory: true,
      warehouse: 'Main Store',
      categoryId,
      brandId: product.brand ? brandByName.get(product.brand) ?? null : null,
      supplierId,
    };

    await prisma.product.upsert({
      where: { sku: product.sku },
      update: data,
      create: data,
    });
  }

  // The original demo items were created for the academic prototype. Keep them
  // in inventory but unpublish them from the public storefront.
  await prisma.product.updateMany({
    where: { sku: { in: ['ELEC-001', 'ELEC-002', 'OFF-001', 'OFF-002'] } },
    data: { availableOnline: false },
  });

  const barcodeCount = await assignMissingBarcodes();
  console.log(`🏷️  Barcodes assigned: ${barcodeCount}`);
  console.log(`✅ Hardware catalogue ready: ${PRODUCTS.length} products, ${CATEGORIES.length} categories.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
