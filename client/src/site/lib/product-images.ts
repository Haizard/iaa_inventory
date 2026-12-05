import type { PublicProduct } from './store';

/**
 * Product photography shipped in `client/public/products`, one studio shot per
 * catalogue SKU. Used when a product has no `imageUrl` of its own.
 */
export const PRODUCT_IMAGES: Record<string, string> = {
  'BLD-001': '/products/bld-001.jpg',
  'BLD-002': '/products/bld-002.jpg',
  'BLD-003': '/products/bld-003.jpg',
  'BLD-004': '/products/bld-004.jpg',
  'BLD-005': '/products/bld-005.jpg',
  'TOL-001': '/products/tol-001.jpg',
  'TOL-002': '/products/tol-002.jpg',
  'TOL-003': '/products/tol-003.jpg',
  'TOL-004': '/products/tol-004.jpg',
  'PLB-001': '/products/plb-001.jpg',
  'PLB-002': '/products/plb-002.jpg',
  'PLB-003': '/products/plb-003.jpg',
  'ELE-001': '/products/ele-001.jpg',
  'ELE-002': '/products/ele-002.jpg',
  'ELE-003': '/products/ele-003.jpg',
  'PNT-001': '/products/pnt-001.jpg',
  'PNT-002': '/products/pnt-002.jpg',
  'PPE-001': '/products/ppe-001.jpg',
  'PPE-002': '/products/ppe-002.jpg',
  'PPE-003': '/products/ppe-003.jpg',
};

export function productImageUrl(product: Pick<PublicProduct, 'sku' | 'imageUrl'>): string | null {
  if (product.imageUrl) return product.imageUrl;
  return PRODUCT_IMAGES[product.sku.toUpperCase()] ?? null;
}
