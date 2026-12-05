import api from '@/lib/api';

export type StockStatus = 'in_stock' | 'low_stock' | 'out_of_stock';

export interface PublicProduct {
  id: string;
  name: string;
  shortDescription: string | null;
  description: string | null;
  sku: string;
  barcode: string | null;
  imageUrl: string | null;
  productType: string;
  price: number;
  currency: string;
  unit: string;
  featured: boolean;
  availableOnline: boolean;
  availableInStore: boolean;
  inStock: boolean;
  quantityAvailable: number;
  stockStatus: StockStatus;
  batchNumber: string | null;
  expiryDate: string | null;
  category: { id: string; name: string } | null;
  brand: { id: string; name: string } | null;
  createdAt: string;
}

export interface PublicCategory {
  id: string;
  name: string;
  description: string | null;
  productCount: number;
}

export interface PublicStats {
  products: number;
  categories: number;
  brands: number;
  suppliers: number;
}

export async function getProducts(params?: {
  search?: string;
  categoryId?: string;
  featured?: boolean;
  limit?: number;
}): Promise<PublicProduct[]> {
  const response = await api.get('/public/products', {
    params: {
      ...(params?.search ? { search: params.search } : {}),
      ...(params?.categoryId ? { categoryId: params.categoryId } : {}),
      ...(params?.featured ? { featured: 'true' } : {}),
      ...(params?.limit ? { limit: params.limit } : {}),
    },
  });
  return response.data;
}

export async function getProduct(id: string): Promise<PublicProduct> {
  const response = await api.get(`/public/products/${id}`);
  return response.data;
}

/** Look up a product by its scanned barcode. No login or staff account needed. */
export async function getProductByBarcode(code: string): Promise<PublicProduct> {
  const response = await api.get(`/public/barcode/${encodeURIComponent(code)}`);
  return response.data;
}

export async function getCategories(): Promise<PublicCategory[]> {
  const response = await api.get('/public/categories');
  return response.data;
}

export async function getStats(): Promise<PublicStats> {
  const response = await api.get('/public/stats');
  return response.data;
}

export function formatPrice(value: number, currency = 'TZS'): string {
  const amount = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(value);
  return currency === 'TZS' ? `TSh ${amount}` : `${currency} ${amount}`;
}

export const STOCK_LABEL: Record<StockStatus, string> = {
  in_stock: 'In stock',
  low_stock: 'Low stock',
  out_of_stock: 'Out of stock',
};

export const STOCK_STYLES: Record<StockStatus, string> = {
  in_stock: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
  low_stock: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
  out_of_stock: 'bg-rose-500/15 text-rose-300 border-rose-400/30',
};
