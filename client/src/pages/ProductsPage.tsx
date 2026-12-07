import { useState } from 'react';
import { keepPreviousData, useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  MagnifyingGlass,
  PencilSimple,
  Trash,
  Warning,
  Package,
  Barcode,
  Printer,
  ClockCounterClockwise,
  Warehouse,
  X,
} from '@phosphor-icons/react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Dialog,
  DialogContent,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import api from '@/lib/api';
import { formatCurrency, cn, formatDate } from '@/lib/utils';
import { toast } from '@/hooks/use-toast';
import { usePermissions } from '@/hooks/use-permissions';
import BarcodeLabel from '@/components/BarcodeLabel';
import { productImageUrl } from '@/site/lib/product-images';

/** Catalogue photo for a row, falling back to the shot shipped with the SKU. */
function ProductThumb({
  product,
  size = 'h-12 w-12',
}: {
  product: { name: string; sku: string; imageUrl?: string | null };
  size?: string;
}) {
  const src = productImageUrl(product);
  return src ? (
    <img src={src} alt={product.name} className={`${size} rounded-xl object-cover`} />
  ) : (
    <div className={`${size} rounded-xl bg-white/5 flex items-center justify-center`}>
      <Package className="h-5 w-5 text-white/30" />
    </div>
  );
}

const optionalNumber = z.preprocess(
  (value) => (value === '' || value === null || value === undefined ? undefined : value),
  z.coerce.number().min(0).optional()
);

const schema = z.object({
  name: z.string().min(1, 'Required'),
  sku: z.string().min(1, 'Required'),
  barcode: z.string().optional(),
  shortDescription: z.string().optional(),
  description: z.string().optional(),
  imageUrl: z
    .string()
    .refine(
      (value) => value === '' || /^https?:\/\//i.test(value) || value.startsWith('/'),
      'Use an https:// URL or a path starting with /'
    )
    .optional(),
  productType: z.enum(['PHYSICAL', 'DIGITAL', 'SERVICE', 'BUNDLE', 'VARIABLE']).default('PHYSICAL'),
  price: z.coerce.number().min(0),
  costPrice: z.coerce.number().min(0),
  wholesalePrice: optionalNumber,
  minSellingPrice: optionalNumber,
  taxRate: optionalNumber,
  discountRate: optionalNumber,
  currency: z.string().default('TZS'),
  quantity: z.coerce.number().min(0),
  minStock: z.coerce.number().min(0),
  maxStock: optionalNumber,
  trackInventory: z.boolean().default(true),
  unit: z.string().default('pcs'),
  purchaseUnit: z.string().optional(),
  sellingUnit: z.string().optional(),
  unitConversion: z.string().optional(),
  warehouse: z.string().optional(),
  storageLocation: z.string().optional(),
  expiryDate: z.string().optional(),
  batchNumber: z.string().optional(),
  status: z.enum(['ACTIVE', 'DRAFT', 'ARCHIVED', 'DISCONTINUED']).default('ACTIVE'),
  canBeSold: z.boolean().default(true),
  featured: z.boolean().default(false),
  availableOnline: z.boolean().default(false),
  availableInStore: z.boolean().default(true),
  allowBackorders: z.boolean().default(false),
  brandId: z.string().optional(),
  categoryId: z.string().min(1, 'Required'),
  supplierId: z.string().optional(),
  supplierSku: z.string().optional(),
  supplierLeadTimeDays: optionalNumber,
  shippingWeight: optionalNumber,
  shippingLength: optionalNumber,
  shippingWidth: optionalNumber,
  shippingHeight: optionalNumber,
  shippingClass: z.string().optional(),
});
type FormData = z.infer<typeof schema>;
type FormInput = z.input<typeof schema>;

const productTypes = [
  { value: 'PHYSICAL', label: 'Physical Product' },
  { value: 'DIGITAL', label: 'Digital Product' },
  { value: 'SERVICE', label: 'Service' },
  { value: 'BUNDLE', label: 'Bundle / Package' },
  { value: 'VARIABLE', label: 'Variable Product' },
] as const;

const productStatuses = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'ARCHIVED', label: 'Archived' },
  { value: 'DISCONTINUED', label: 'Discontinued' },
] as const;

const units = ['pcs', 'kg', 'g', 'L', 'ml', 'm', 'cm', 'box', 'carton', 'pack', 'dozen'];

const PAGE_SIZE = 25;

const movementLabels: Record<string, string> = {
  OPENING: 'Opening stock',
  SALE: 'Sale',
  PURCHASE: 'Purchase',
  ADJUSTMENT: 'Adjustment',
  CANCELLATION: 'Cancellation',
  RETURN: 'Return',
};

export default function ProductsPage() {
  const qc = useQueryClient();
  const perms = usePermissions();
  const [search, setSearch] = useState('');
  const [lowStock, setLowStock] = useState(false);
  const [page, setPage] = useState(1);
  const [shelf, setShelf] = useState('');
  const [shelfSearch, setShelfSearch] = useState('');
  const [unassigned, setUnassigned] = useState(false);
  const [shelfPanelOpen, setShelfPanelOpen] = useState(false);
  const [historyProduct, setHistoryProduct] = useState<any>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [editProduct, setEditProduct] = useState<any>(null);
  const [labelProduct, setLabelProduct] = useState<any>(null);
  const [copies, setCopies] = useState(1);

  const { data: productPage, isLoading } = useQuery({
    queryKey: ['products', search, lowStock, page, shelf, shelfSearch, unassigned],
    queryFn: () =>
      api
        .get('/products', {
          params: {
            search: search || undefined,
            lowStock: lowStock || undefined,
            shelf: shelf || undefined,
            shelfSearch: shelfSearch || undefined,
            unassigned: unassigned || undefined,
            page,
            pageSize: PAGE_SIZE,
          },
        })
        .then(
          (r) =>
            r.data as {
              items: any[];
              total: number;
              page: number;
              pageSize: number;
              totalPages: number;
            }
        ),
    placeholderData: keepPreviousData,
  });

  const products = productPage?.items ?? [];
  const totalProducts = productPage?.total ?? 0;
  const totalPages = productPage?.totalPages ?? 1;

  const historyEnabled = Boolean(historyProduct?.id);
  const {
    data: movements = [],
    isLoading: movementsLoading,
    isError: movementsError,
  } = useQuery({
    queryKey: ['product-movements', historyProduct?.id],
    queryFn: () => api.get(`/products/${historyProduct.id}/movements`).then((r) => r.data),
    enabled: historyEnabled,
    retry: false,
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: () => api.get('/categories').then((r) => r.data),
  });

  const { data: brands = [] } = useQuery({
    queryKey: ['brands'],
    queryFn: () => api.get('/brands').then((r) => r.data),
  });

  const { data: shelfData, isLoading: shelvesLoading } = useQuery({
    queryKey: ['product-shelves'],
    queryFn: () => api.get('/products/shelves').then((r) => r.data),
    enabled: shelfPanelOpen || Boolean(shelf) || unassigned,
  });

  type ShelfEntry = {
    location: string;
    productCount: number;
    totalUnits: number;
    lowStockCount: number;
    outOfStockCount: number;
  };
  const allShelves: ShelfEntry[] = shelfData?.shelves ?? [];
  const shelfTotal: number = shelfData?.totalShelves ?? 0;
  const shelfUnassigned: number = shelfData?.unassigned?.productCount ?? 0;
  const visibleShelves = shelfSearch.trim()
    ? allShelves.filter((entry) =>
        entry.location.toLowerCase().includes(shelfSearch.trim().toLowerCase())
      )
    : allShelves;

  const { data: suppliers = [] } = useQuery({
    queryKey: ['suppliers'],
    queryFn: () => api.get('/suppliers').then((r) => r.data),
    enabled: perms.canCreateProduct || perms.canEditProduct,
  });

  const uploadImage = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (file.size > 8 * 1024 * 1024) {
      toast({ title: 'Image must be 8 MB or smaller', variant: 'destructive' });
      return;
    }

    setUploadingImage(true);
    try {
      const response = await api.post('/products/image', file, {
        headers: { 'Content-Type': file.type },
      });
      setValue('imageUrl', response.data.url, { shouldDirty: true, shouldValidate: true });
      toast({ title: 'Image uploaded' });
    } catch (err: any) {
      toast({
        title: err.response?.data?.message || 'Upload failed',
        variant: 'destructive',
      });
    } finally {
      setUploadingImage(false);
    }
  };

  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm<FormInput, any, FormData>({
    resolver: zodResolver(schema) as any,
  });

  const createMutation = useMutation({
    mutationFn: (data: FormData) => api.post('/products', data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['products'] });
      setDialogOpen(false);
      reset();
      toast({ title: 'Product added successfully' });
    },
    onError: (err: any) => toast({ title: err.response?.data?.message || 'Error', variant: 'destructive' }),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: FormData }) => api.put(`/products/${id}`, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['products'] });
      setDialogOpen(false);
      setEditProduct(null);
      reset();
      toast({ title: 'Product updated' });
    },
    onError: (err: any) => toast({ title: err.response?.data?.message || 'Error', variant: 'destructive' }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/products/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['products'] });
      toast({ title: 'Product deleted' });
    },
    onError: (err: any) => toast({ title: err.response?.data?.message || 'Error', variant: 'destructive' }),
  });

  const generateCodeMutation = useMutation({
    mutationFn: () => api.post('/products/barcodes/generate'),
    onSuccess: (res) => {
      setValue('barcode', res.data.barcode, { shouldDirty: true });
      toast({ title: 'Barcode generated', description: res.data.barcode });
    },
    onError: () => toast({ title: 'Unable to generate barcode', variant: 'destructive' }),
  });

  const generateMissingMutation = useMutation({
    mutationFn: () => api.post('/products/barcodes/generate-missing'),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['products'] });
      toast({
        title: 'Barcodes generated',
        description: res.data.updated ? `${res.data.updated} product(s) updated` : 'All products already have a barcode',
      });
    },
    onError: () => toast({ title: 'Unable to generate barcodes', variant: 'destructive' }),
  });

  const openEdit = (product: any) => {
    setEditProduct(product);
    reset({
      name: product.name,
      sku: product.sku,
      barcode: product.barcode || '',
      shortDescription: product.shortDescription || '',
      description: product.description || '',
      imageUrl: product.imageUrl || '',
      productType: product.productType || 'PHYSICAL',
      price: product.price,
      costPrice: product.costPrice,
      wholesalePrice: product.wholesalePrice ?? undefined,
      minSellingPrice: product.minSellingPrice ?? undefined,
      taxRate: product.taxRate ?? undefined,
      discountRate: product.discountRate ?? undefined,
      currency: product.currency || 'TZS',
      quantity: product.quantity,
      minStock: product.minStock,
      maxStock: product.maxStock ?? undefined,
      trackInventory: product.trackInventory ?? true,
      unit: product.unit,
      purchaseUnit: product.purchaseUnit || '',
      sellingUnit: product.sellingUnit || '',
      unitConversion: product.unitConversion || '',
      warehouse: product.warehouse || '',
      storageLocation: product.storageLocation || '',
      expiryDate: product.expiryDate ? product.expiryDate.slice(0, 10) : '',
      batchNumber: product.batchNumber || '',
      status: product.status || 'ACTIVE',
      canBeSold: product.canBeSold ?? true,
      featured: product.featured ?? false,
      availableOnline: product.availableOnline ?? false,
      availableInStore: product.availableInStore ?? true,
      allowBackorders: product.allowBackorders ?? false,
      brandId: product.brandId || '',
      categoryId: product.categoryId,
      supplierId: product.supplierId || '',
      supplierSku: product.supplierSku || '',
      supplierLeadTimeDays: product.supplierLeadTimeDays ?? undefined,
      shippingWeight: product.shippingWeight ?? undefined,
      shippingLength: product.shippingLength ?? undefined,
      shippingWidth: product.shippingWidth ?? undefined,
      shippingHeight: product.shippingHeight ?? undefined,
      shippingClass: product.shippingClass || '',
    });
    setDialogOpen(true);
  };

  const openCreate = () => {
    setEditProduct(null);
    reset({
      name: '',
      sku: '',
      barcode: '',
      shortDescription: '',
      description: '',
      imageUrl: '',
      productType: 'PHYSICAL',
      price: 0,
      costPrice: 0,
      currency: 'TZS',
      quantity: 0,
      minStock: 10,
      trackInventory: true,
      unit: 'pcs',
      purchaseUnit: 'pcs',
      sellingUnit: 'pcs',
      status: 'ACTIVE',
      canBeSold: true,
      featured: false,
      availableOnline: false,
      availableInStore: true,
      allowBackorders: false,
      categoryId: '',
      brandId: '',
      supplierId: '',
    });
    setDialogOpen(true);
  };

  const onSubmit = (data: FormData) => {
    if (editProduct) {
      updateMutation.mutate({ id: editProduct.id, data });
    } else {
      createMutation.mutate(data);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Products</h1>
          <p className="text-sm text-white/50 mt-0.5">Manage your product inventory</p>
        </div>
        <div className="flex items-center gap-2">
          {perms.canEditProduct && (
            <button
              onClick={() => generateMissingMutation.mutate()}
              disabled={generateMissingMutation.isPending}
              className="flex items-center gap-2 px-4 h-9 rounded-xl text-sm font-semibold border border-white/10 text-white/60 hover:text-white hover:bg-white/8 transition-all disabled:opacity-50"
            >
              <Barcode size={18} weight="bold" />
              {generateMissingMutation.isPending ? 'Generating…' : 'Generate missing barcodes'}
            </button>
          )}
          {perms.canCreateProduct && (
            <button
              onClick={openCreate}
              className="btn-glow flex items-center gap-2 px-4 h-9 text-white text-sm font-semibold rounded-xl transition-all"
            >
              <Plus size={20} weight="bold" /> Add Product
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="glass rounded-2xl p-4 flex gap-3 flex-wrap">
        <div className="relative flex-1 min-w-60">
          <MagnifyingGlass size={18} weight="bold" className="absolute left-3 top-1/2 -translate-y-1/2 text-white/30" />
          <input
            placeholder="Search products..."
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            className="input-glass h-9 w-full rounded-xl pl-9 pr-3 text-sm"
          />
        </div>
        <button
          onClick={() => {
            setPage(1);
            setLowStock(!lowStock);
          }}
          className={cn(
            'flex items-center gap-2 px-4 h-9 rounded-xl text-sm font-semibold border transition-all',
            lowStock
              ? 'bg-amber-500/20 border-amber-500/30 text-amber-300'
              : 'border-white/10 text-white/50 hover:bg-white/8 hover:text-white/80'
          )}
        >
            <Warning className="h-4 w-4" />
          Low Stock
        </button>
        <button
          onClick={() => setShelfPanelOpen((open) => !open)}
          className={cn(
            'flex items-center gap-2 px-4 h-9 rounded-xl text-sm font-semibold border transition-all',
            shelf || unassigned
              ? 'bg-blue-500/20 border-blue-500/30 text-blue-300'
              : 'border-white/10 text-white/50 hover:bg-white/8 hover:text-white/80'
          )}
        >
          <Warehouse className="h-4 w-4" />
          {shelf ? `Shelf ${shelf}` : unassigned ? 'No shelf' : 'Shelves'}
          {shelfTotal > 0 && !shelf && !unassigned && (
            <span className="rounded-full bg-white/10 px-1.5 text-[10px]">{shelfTotal}</span>
          )}
        </button>
      </div>

      {/* Shelf map — what is stored where */}
      {shelfPanelOpen && (
        <div className="glass rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-60">
              <MagnifyingGlass
                size={18}
                weight="bold"
                className="absolute left-3 top-1/2 -translate-y-1/2 text-white/30"
              />
              <input
                placeholder="Find a shelf, e.g. A1 or B-02"
                value={shelfSearch}
                onChange={(e) => setShelfSearch(e.target.value)}
                className="input-glass h-9 w-full rounded-xl pl-9 pr-3 text-sm"
              />
            </div>
            {(shelf || unassigned || shelfSearch) && (
              <button
                onClick={() => {
                  setShelf('');
                  setUnassigned(false);
                  setShelfSearch('');
                  setPage(1);
                }}
                className="flex items-center gap-2 px-4 h-9 rounded-xl text-sm font-semibold border border-white/10 text-white/50 hover:bg-white/8 hover:text-white/80 transition-all"
              >
                <X className="h-4 w-4" /> Clear
              </button>
            )}
          </div>

          {shelvesLoading ? (
            <p className="text-xs text-white/40 py-2">Loading shelf map…</p>
          ) : (
            <>
              <div className="flex flex-wrap gap-2 max-h-64 overflow-y-auto pr-1">
                {visibleShelves.length === 0 && (
                  <p className="text-xs text-white/40 py-2">
                    {shelfSearch
                      ? `No shelf matches “${shelfSearch}”.`
                      : 'No shelves recorded yet. Set a shelf when adding or receiving stock.'}
                  </p>
                )}
                {visibleShelves.map((entry) => (
                  <button
                    key={entry.location}
                    onClick={() => {
                      setPage(1);
                      setUnassigned(false);
                      setShelf(shelf === entry.location ? '' : entry.location);
                    }}
                    className={cn(
                      'rounded-xl border px-3 py-2 text-left transition-all min-w-[9rem]',
                      shelf === entry.location
                        ? 'border-blue-500/40 bg-blue-500/15'
                        : 'border-white/10 bg-white/4 hover:border-white/20 hover:bg-white/8'
                    )}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm font-semibold text-white flex items-center gap-1.5">
                        <Warehouse className="h-3.5 w-3.5 text-blue-300" />
                        {entry.location}
                      </span>
                      <span className="text-[10px] text-white/40">{entry.productCount} items</span>
                    </div>
                    <p className="mt-1 text-[10px] text-white/40">
                      {entry.totalUnits} units
                      {entry.lowStockCount > 0 && (
                        <span className="text-amber-300"> · {entry.lowStockCount} low</span>
                      )}
                      {entry.outOfStockCount > 0 && (
                        <span className="text-red-300"> · {entry.outOfStockCount} out</span>
                      )}
                    </p>
                  </button>
                ))}
                {shelfUnassigned > 0 && (
                  <button
                    onClick={() => {
                      setPage(1);
                      setShelf('');
                      setUnassigned(!unassigned);
                    }}
                    className={cn(
                      'rounded-xl border px-3 py-2 text-left transition-all min-w-[9rem]',
                      unassigned
                        ? 'border-amber-500/40 bg-amber-500/15'
                        : 'border-white/10 bg-white/4 hover:border-white/20 hover:bg-white/8'
                    )}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm font-semibold text-white">No shelf</span>
                      <span className="text-[10px] text-white/40">{shelfUnassigned} items</span>
                    </div>
                    <p className="mt-1 text-[10px] text-amber-300/70">Needs a location</p>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* Table */}
      <div className="glass rounded-2xl overflow-hidden">
        <div className="px-6 py-4" style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
          <h2 className="text-sm font-semibold text-white/80">Products ({totalProducts})</h2>
        </div>
        {isLoading ? (
          <div className="flex justify-center py-16">
            <div className="h-8 w-8 rounded-full border-2 border-blue-500/30 border-t-blue-400 animate-spin" />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="border-b" style={{ borderColor: 'rgba(255,255,255,0.08)', background: 'rgba(255,255,255,0.04)' }}>
                <TableHead className="text-[10px] font-bold uppercase tracking-widest text-white/30 py-3 px-6">Image</TableHead>
                <TableHead className="text-[10px] font-bold uppercase tracking-widest text-white/30 py-3 px-6">Name</TableHead>
                <TableHead className="text-[10px] font-bold uppercase tracking-widest text-white/30 py-3 px-6">SKU</TableHead>
                <TableHead className="text-[10px] font-bold uppercase tracking-widest text-white/30 py-3 px-6">Barcode</TableHead>
                <TableHead className="text-[10px] font-bold uppercase tracking-widest text-white/30 py-3 px-6">Category</TableHead>
                <TableHead className="text-[10px] font-bold uppercase tracking-widest text-white/30 py-3 px-6">Brand</TableHead>
                <TableHead className="text-[10px] font-bold uppercase tracking-widest text-white/30 py-3 px-6">Shelf</TableHead>
                <TableHead className="text-[10px] font-bold uppercase tracking-widest text-white/30 py-3 px-6">Stock</TableHead>
                <TableHead className="text-[10px] font-bold uppercase tracking-widest text-white/30 py-3 px-6">Cost Price</TableHead>
                <TableHead className="text-[10px] font-bold uppercase tracking-widest text-white/30 py-3 px-6">Sell Price</TableHead>
                <TableHead className="text-[10px] font-bold uppercase tracking-widest text-white/30 py-3 px-6">Status</TableHead>
                <TableHead className="text-[10px] font-bold uppercase tracking-widest text-white/30 py-3 px-6 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {products.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={12}>
                    <div className="flex flex-col items-center justify-center py-16 text-white/25">
                      <Package size={48} weight="bold" className="mb-3 opacity-40" />
                      <p className="text-sm">No products found</p>
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                products.map((product: any) => (
                  <TableRow key={product.id} className="glass-row border-b transition-colors" style={{ borderColor: 'rgba(255,255,255,0.05)' }}>
                    <TableCell className="py-3 px-6 text-white/70 text-sm">
                      <ProductThumb product={product} />
                    </TableCell>
                    <TableCell className="py-3 px-6 text-white/70 text-sm">
                      <span className="font-semibold text-white/90">{product.name}</span>
                    </TableCell>
                    <TableCell className="py-3 px-6 text-white/70 text-sm">{product.sku}</TableCell>
                    <TableCell className="py-3 px-6 text-sm">
                      {product.barcode ? (
                        <span className="font-mono text-[11px] text-blue-200/80">{product.barcode}</span>
                      ) : (
                        <span className="text-white/20">—</span>
                      )}
                    </TableCell>
                    <TableCell className="py-3 px-6 text-white/70 text-sm">{product.category?.name}</TableCell>
                    <TableCell className="py-3 px-6 text-white/70 text-sm">{product.brand?.name || <span className="text-white/20">—</span>}</TableCell>
                    <TableCell className="py-3 px-6 text-sm">
                      {product.storageLocation ? (
                        <button
                          onClick={() => {
                            setPage(1);
                            setUnassigned(false);
                            setShelf(product.storageLocation);
                            setShelfPanelOpen(true);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[11px] font-semibold text-blue-200 hover:border-blue-500/40 hover:bg-blue-500/15 transition-all"
                          title={`Show everything on ${product.storageLocation}`}
                        >
                          <Warehouse className="h-3 w-3" />
                          {product.storageLocation}
                        </button>
                      ) : (
                        <span className="text-[11px] text-amber-300/60">not set</span>
                      )}
                    </TableCell>
                    <TableCell className="py-3 px-6 text-white/70 text-sm">
                      {product.quantity} <span className="text-white/30 text-xs">{product.unit}</span>
                    </TableCell>
                    <TableCell className="py-3 px-6 text-white/70 text-sm">{formatCurrency(product.costPrice)}</TableCell>
                    <TableCell className="py-3 px-6 text-white/70 text-sm">{formatCurrency(product.price)}</TableCell>
                    <TableCell className="py-3 px-6 text-white/70 text-sm">
                      {product.quantity === 0 ? (
                        <span className="badge-danger text-[10px] font-bold px-2.5 py-1 rounded-full">Out of Stock</span>
                      ) : product.status !== 'ACTIVE' ? (
                        <span className="badge-neutral text-[10px] font-bold px-2.5 py-1 rounded-full">{product.status}</span>
                      ) : product.quantity <= product.minStock ? (
                        <span className="badge-warning text-[10px] font-bold px-2.5 py-1 rounded-full">Low Stock</span>
                      ) : (
                        <span className="badge-success text-[10px] font-bold px-2.5 py-1 rounded-full">In Stock</span>
                      )}
                    </TableCell>
                    <TableCell className="py-3 px-6 text-white/70 text-sm text-right">
                      <div className="flex justify-end gap-1.5">
                        <button
                          onClick={() => setHistoryProduct(product)}
                          title="Stock history"
                          className="h-8 w-8 rounded-xl flex items-center justify-center text-white/30 hover:text-emerald-400 hover:bg-emerald-500/10 border border-white/8 transition-all"
                        >
                          <ClockCounterClockwise className="h-3.5 w-3.5" />
                        </button>
                        {product.barcode && (
                          <button
                            onClick={() => { setLabelProduct(product); setCopies(1); }}
                            title="Print barcode label"
                            className="h-8 w-8 rounded-xl flex items-center justify-center text-white/30 hover:text-blue-400 hover:bg-blue-500/10 border border-white/8 transition-all"
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {perms.canEditProduct && (
                          <button
                            onClick={() => openEdit(product)}
                            className="h-8 w-8 rounded-xl flex items-center justify-center text-white/30 hover:text-blue-400 hover:bg-blue-500/10 border border-white/8 transition-all"
                          >
                            <PencilSimple className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {perms.canDeleteProduct && (
                          <button
                            onClick={() => deleteMutation.mutate(product.id)}
                            className="h-8 w-8 rounded-xl flex items-center justify-center text-white/30 hover:text-rose-400 hover:bg-rose-500/10 border border-white/8 transition-all"
                          >
                            <Trash className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {!perms.canEditProduct && !perms.canDeleteProduct && (
                          <span className="text-xs text-white/30">View only</span>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        )}

        {/* Pagination */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 px-6 py-3"
          style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }}
        >
          <p className="text-xs text-white/40">
            Page {page} of {totalPages} · {totalProducts} product{totalProducts === 1 ? '' : 's'}
          </p>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={page <= 1 || isLoading}
              className="h-8 px-3 rounded-xl text-xs font-semibold border border-white/10 text-white/60 hover:text-white hover:bg-white/8 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Previous
            </button>
            <button
              onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
              disabled={page >= totalPages || isLoading}
              className="h-8 px-3 rounded-xl text-xs font-semibold border border-white/10 text-white/60 hover:text-white hover:bg-white/8 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="glass-heavy rounded-2xl border-white/10 shadow-2xl p-0 overflow-hidden text-white max-w-5xl mx-4">
          <div className="px-6 py-5" style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
            <h2 className="text-lg font-bold text-white">
              {editProduct ? 'Edit Product' : 'Add Product'}
            </h2>
          </div>
          <form onSubmit={handleSubmit(onSubmit)}>
            <div className="px-6 py-5 space-y-6 max-h-[68vh] overflow-y-auto">
              <section className="space-y-3">
                <p className="text-[10px] font-bold uppercase tracking-widest text-white/30">General</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="md:col-span-2">
                    <label className="text-xs font-medium text-white/60 mb-1.5 block">Product Name *</label>
                    <input {...register('name')} placeholder="Product name" className="input-glass h-10 w-full rounded-xl px-3 text-sm" />
                    {errors.name && <p className="text-xs text-rose-400 mt-1">{errors.name.message}</p>}
                  </div>
                  <div>
                    <label className="text-xs font-medium text-white/60 mb-1.5 block">SKU *</label>
                    <input {...register('sku')} placeholder="PROD-001" className="input-glass h-10 w-full rounded-xl px-3 text-sm" />
                    {errors.sku && <p className="text-xs text-rose-400 mt-1">{errors.sku.message}</p>}
                  </div>
                  <div>
                    <label className="text-xs font-medium text-white/60 mb-1.5 block">Barcode</label>
                    <div className="flex gap-1.5">
                      <input {...register('barcode')} placeholder="Auto-generated if blank" className="input-glass h-10 min-w-0 flex-1 rounded-xl px-3 text-sm" />
                      <button
                        type="button"
                        onClick={() => generateCodeMutation.mutate()}
                        disabled={generateCodeMutation.isPending}
                        title="Generate a unique barcode"
                        className="h-10 w-10 shrink-0 rounded-xl flex items-center justify-center text-blue-300 border border-blue-400/25 bg-blue-500/10 hover:bg-blue-500/20 transition-all disabled:opacity-50"
                      >
                        <Barcode className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-white/60 mb-1.5 block">Product Type</label>
                    <Select value={watch('productType')} onValueChange={(v) => setValue('productType', v as FormData['productType'])}>
                      <SelectTrigger className="input-glass h-10 rounded-xl border-0 text-white/80"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {productTypes.map((type) => <SelectItem key={type.value} value={type.value}>{type.label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-white/60 mb-1.5 block">Category *</label>
                    <Select value={watch('categoryId') || undefined} onValueChange={(v) => setValue('categoryId', v, { shouldValidate: true })}>
                      <SelectTrigger className="input-glass h-10 rounded-xl border-0 text-white/80"><SelectValue placeholder="Select category" /></SelectTrigger>
                      <SelectContent>
                        {categories.map((c: any) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    {errors.categoryId && <p className="text-xs text-rose-400 mt-1">{errors.categoryId.message}</p>}
                  </div>
                  <div>
                    <label className="text-xs font-medium text-white/60 mb-1.5 block">Brand</label>
                    <Select value={watch('brandId') || 'none'} onValueChange={(v) => setValue('brandId', v === 'none' ? '' : v)}>
                      <SelectTrigger className="input-glass h-10 rounded-xl border-0 text-white/80"><SelectValue placeholder="Select brand" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">No brand</SelectItem>
                        {brands.map((b: any) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="md:col-span-2">
                    <label className="text-xs font-medium text-white/60 mb-1.5 block">Short Description</label>
                    <input {...register('shortDescription')} placeholder="Short shelf or online summary" className="input-glass h-10 w-full rounded-xl px-3 text-sm" />
                  </div>
                  <div className="md:col-span-4">
                    <label className="text-xs font-medium text-white/60 mb-1.5 block">Description</label>
                    <textarea {...register('description')} rows={3} placeholder="Detailed product notes" className="input-glass w-full rounded-xl px-3 py-2 text-sm resize-none" />
                  </div>
                </div>
              </section>

              <section className="space-y-3">
                <p className="text-[10px] font-bold uppercase tracking-widest text-white/30">Pricing</p>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div>
                    <label className="text-xs font-medium text-white/60 mb-1.5 block">Cost Price *</label>
                    <input type="number" step="0.01" {...register('costPrice')} className="input-glass h-10 w-full rounded-xl px-3 text-sm" />
                    {errors.costPrice && <p className="text-xs text-rose-400 mt-1">{errors.costPrice.message}</p>}
                  </div>
                  <div>
                    <label className="text-xs font-medium text-white/60 mb-1.5 block">Selling Price *</label>
                    <input type="number" step="0.01" {...register('price')} className="input-glass h-10 w-full rounded-xl px-3 text-sm" />
                    {errors.price && <p className="text-xs text-rose-400 mt-1">{errors.price.message}</p>}
                  </div>
                  <div>
                    <label className="text-xs font-medium text-white/60 mb-1.5 block">Wholesale Price</label>
                    <input type="number" step="0.01" {...register('wholesalePrice')} className="input-glass h-10 w-full rounded-xl px-3 text-sm" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-white/60 mb-1.5 block">Minimum Sell Price</label>
                    <input type="number" step="0.01" {...register('minSellingPrice')} className="input-glass h-10 w-full rounded-xl px-3 text-sm" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-white/60 mb-1.5 block">Tax %</label>
                    <input type="number" step="0.01" {...register('taxRate')} className="input-glass h-10 w-full rounded-xl px-3 text-sm" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-white/60 mb-1.5 block">Discount %</label>
                    <input type="number" step="0.01" {...register('discountRate')} className="input-glass h-10 w-full rounded-xl px-3 text-sm" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-white/60 mb-1.5 block">Currency</label>
                    <input {...register('currency')} className="input-glass h-10 w-full rounded-xl px-3 text-sm" />
                  </div>
                </div>
              </section>

              <section className="space-y-3">
                <p className="text-[10px] font-bold uppercase tracking-widest text-white/30">Inventory & Units</p>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <label className="flex items-center gap-2 h-10 text-sm text-white/70">
                    <input type="checkbox" {...register('trackInventory')} className="h-4 w-4 accent-blue-500" />
                    Track inventory
                  </label>
                  <div>
                    <label className="text-xs font-medium text-white/60 mb-1.5 block">Opening Stock</label>
                    <input type="number" {...register('quantity')} className="input-glass h-10 w-full rounded-xl px-3 text-sm" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-white/60 mb-1.5 block">Reorder Level</label>
                    <input type="number" {...register('minStock')} className="input-glass h-10 w-full rounded-xl px-3 text-sm" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-white/60 mb-1.5 block">Maximum Stock</label>
                    <input type="number" {...register('maxStock')} className="input-glass h-10 w-full rounded-xl px-3 text-sm" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-white/60 mb-1.5 block">Base Unit</label>
                    <Select value={watch('unit') || 'pcs'} onValueChange={(v) => setValue('unit', v)}>
                      <SelectTrigger className="input-glass h-10 rounded-xl border-0 text-white/80"><SelectValue /></SelectTrigger>
                      <SelectContent>{units.map((unit) => <SelectItem key={unit} value={unit}>{unit}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-white/60 mb-1.5 block">Purchase Unit</label>
                    <input {...register('purchaseUnit')} placeholder="carton, box..." className="input-glass h-10 w-full rounded-xl px-3 text-sm" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-white/60 mb-1.5 block">Selling Unit</label>
                    <input {...register('sellingUnit')} placeholder="pcs, bottle..." className="input-glass h-10 w-full rounded-xl px-3 text-sm" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-white/60 mb-1.5 block">Unit Conversion</label>
                    <input {...register('unitConversion')} placeholder="1 carton = 24 pcs" className="input-glass h-10 w-full rounded-xl px-3 text-sm" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-white/60 mb-1.5 block">Warehouse</label>
                    <input {...register('warehouse')} placeholder="Main Store" className="input-glass h-10 w-full rounded-xl px-3 text-sm" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-white/60 mb-1.5 block">Storage Location</label>
                    <input {...register('storageLocation')} placeholder="Shelf A1" className="input-glass h-10 w-full rounded-xl px-3 text-sm" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-white/60 mb-1.5 block">Batch Number</label>
                    <input {...register('batchNumber')} className="input-glass h-10 w-full rounded-xl px-3 text-sm" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-white/60 mb-1.5 block">Expiry Date</label>
                    <input type="date" {...register('expiryDate')} className="input-glass h-10 w-full rounded-xl px-3 text-sm" />
                  </div>
                </div>
              </section>

              <section className="space-y-3">
                <p className="text-[10px] font-bold uppercase tracking-widest text-white/30">Supplier & Shipping</p>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div>
                    <label className="text-xs font-medium text-white/60 mb-1.5 block">Supplier</label>
                    <Select value={watch('supplierId') || 'none'} onValueChange={(v) => setValue('supplierId', v === 'none' ? '' : v)}>
                      <SelectTrigger className="input-glass h-10 rounded-xl border-0 text-white/80"><SelectValue placeholder="Select supplier" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">No supplier</SelectItem>
                        {suppliers.map((s: any) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-white/60 mb-1.5 block">Supplier SKU</label>
                    <input {...register('supplierSku')} className="input-glass h-10 w-full rounded-xl px-3 text-sm" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-white/60 mb-1.5 block">Lead Time (days)</label>
                    <input type="number" {...register('supplierLeadTimeDays')} className="input-glass h-10 w-full rounded-xl px-3 text-sm" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-white/60 mb-1.5 block">Shipping Class</label>
                    <input {...register('shippingClass')} placeholder="Standard" className="input-glass h-10 w-full rounded-xl px-3 text-sm" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-white/60 mb-1.5 block">Weight</label>
                    <input type="number" step="0.01" {...register('shippingWeight')} className="input-glass h-10 w-full rounded-xl px-3 text-sm" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-white/60 mb-1.5 block">Length</label>
                    <input type="number" step="0.01" {...register('shippingLength')} className="input-glass h-10 w-full rounded-xl px-3 text-sm" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-white/60 mb-1.5 block">Width</label>
                    <input type="number" step="0.01" {...register('shippingWidth')} className="input-glass h-10 w-full rounded-xl px-3 text-sm" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-white/60 mb-1.5 block">Height</label>
                    <input type="number" step="0.01" {...register('shippingHeight')} className="input-glass h-10 w-full rounded-xl px-3 text-sm" />
                  </div>
                </div>
              </section>

              <section className="space-y-3">
                <p className="text-[10px] font-bold uppercase tracking-widest text-white/30">Media & Status</p>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div className="md:col-span-2">
                    <label className="text-xs font-medium text-white/60 mb-1.5 block">Product Image</label>
                    <div className="flex items-center gap-2">
                      <input
                        {...register('imageUrl')}
                        placeholder="https://... or upload a photo"
                        className="input-glass h-10 w-full rounded-xl px-3 text-sm"
                      />
                      <label
                        className={`flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-white/10 px-3 text-xs font-semibold transition-all hover:bg-white/10 ${uploadingImage ? 'pointer-events-none opacity-50' : 'text-white/70'}`}
                      >
                        {uploadingImage ? 'Uploading…' : 'Upload'}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          className="hidden"
                          onChange={uploadImage}
                        />
                      </label>
                    </div>
                    {errors.imageUrl && <p className="text-xs text-rose-400 mt-1">{errors.imageUrl.message}</p>}
                    <p className="mt-1 text-[10px] text-white/30">
                      Uploads need Supabase Storage; a hosted https:// URL works without it.
                    </p>
                    {productImageUrl({ sku: watch('sku') || '', imageUrl: watch('imageUrl') }) && (
                      <img
                        src={productImageUrl({ sku: watch('sku') || '', imageUrl: watch('imageUrl') }) as string}
                        alt="Product preview"
                        className="mt-2 h-20 w-20 rounded-xl border border-white/10 object-cover"
                      />
                    )}
                  </div>
                  <div>
                    <label className="text-xs font-medium text-white/60 mb-1.5 block">Status</label>
                    <Select value={watch('status')} onValueChange={(v) => setValue('status', v as FormData['status'])}>
                      <SelectTrigger className="input-glass h-10 rounded-xl border-0 text-white/80"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {productStatuses.map((status) => <SelectItem key={status.value} value={status.value}>{status.label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-sm text-white/70">
                    <label className="flex items-center gap-2"><input type="checkbox" {...register('canBeSold')} className="h-4 w-4 accent-blue-500" /> Sell</label>
                    <label className="flex items-center gap-2"><input type="checkbox" {...register('featured')} className="h-4 w-4 accent-blue-500" /> Featured</label>
                    <label className="flex items-center gap-2"><input type="checkbox" {...register('availableOnline')} className="h-4 w-4 accent-blue-500" /> Online</label>
                    <label className="flex items-center gap-2"><input type="checkbox" {...register('availableInStore')} className="h-4 w-4 accent-blue-500" /> In store</label>
                    <label className="flex items-center gap-2 col-span-2"><input type="checkbox" {...register('allowBackorders')} className="h-4 w-4 accent-blue-500" /> Allow backorders</label>
                  </div>
                </div>
              </section>
            </div>
            <div className="px-6 py-4 flex justify-end gap-3" style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }}>
              <button
                type="button"
                onClick={() => setDialogOpen(false)}
                className="flex items-center gap-2 px-4 h-9 rounded-xl text-sm font-medium text-white/60 hover:text-white hover:bg-white/10 border border-white/10 transition-all"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={createMutation.isPending || updateMutation.isPending}
                className="btn-glow flex items-center gap-2 px-4 h-9 text-white text-sm font-semibold rounded-xl transition-all disabled:opacity-50"
              >
                {editProduct ? 'Save Changes' : 'Add Product'}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Stock history dialog */}
      <Dialog open={Boolean(historyProduct)} onOpenChange={(open) => !open && setHistoryProduct(null)}>
        <DialogContent className="glass-heavy rounded-2xl border-white/10 shadow-2xl p-0 overflow-hidden text-white max-w-2xl mx-4">
          <div className="px-6 py-5" style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
            <h2 className="text-lg font-bold text-white">Stock history</h2>
            <p className="text-xs text-white/45 mt-0.5">
              {historyProduct?.name} · {historyProduct?.sku}
            </p>
          </div>
          <div className="px-6 py-4 max-h-[60vh] overflow-y-auto">
            {movementsLoading ? (
              <div className="flex justify-center py-10">
                <div className="h-6 w-6 rounded-full border-2 border-blue-500/30 border-t-blue-400 animate-spin" />
              </div>
            ) : movementsError ? (
              <p className="py-8 text-center text-sm text-white/40">
                Stock history is not available yet. The database migration has to be applied first.
              </p>
            ) : movements.length === 0 ? (
              <p className="py-8 text-center text-sm text-white/40">No stock movements recorded yet.</p>
            ) : (
              <ul className="space-y-2">
                {(movements as any[]).map((movement) => (
                  <li
                    key={movement.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-white/8 bg-white/4 px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white/85">
                        {movementLabels[movement.type] ?? movement.type}
                        {movement.reason ? (
                          <span className="ml-2 text-xs font-normal text-white/40">{movement.reason}</span>
                        ) : null}
                      </p>
                      <p className="text-[11px] text-white/35 mt-0.5">
                        {formatDate(movement.createdAt)}
                        {movement.reference ? ` · ${movement.reference}` : ''}
                        {movement.user?.name ? ` · ${movement.user.name}` : ''}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'shrink-0 text-sm font-bold tabular-nums',
                        movement.quantity > 0 ? 'text-emerald-400' : 'text-rose-400'
                      )}
                    >
                      {movement.quantity > 0 ? '+' : ''}
                      {movement.quantity}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Barcode label print dialog */}
      <Dialog open={Boolean(labelProduct)} onOpenChange={(open) => !open && setLabelProduct(null)}>
        <DialogContent className="glass-heavy rounded-2xl border-white/10 shadow-2xl p-0 overflow-hidden text-white max-w-xl mx-4">
          <div className="flex items-center justify-between px-6 py-5" style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
            <div>
              <h2 className="text-lg font-bold text-white">Product barcode label</h2>
              <p className="text-xs text-white/45 mt-0.5">Print and attach to the product or shelf</p>
            </div>
          </div>
          {labelProduct && (
            <div className="px-6 py-5">
              <div className="max-h-[50vh] overflow-y-auto">
                <BarcodeLabel
                  product={{
                    name: labelProduct.name,
                    sku: labelProduct.sku,
                    barcode: labelProduct.barcode,
                    price: labelProduct.price,
                  }}
                  copies={copies}
                />
              </div>
              <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
                <label className="flex items-center gap-2 text-xs text-white/50">
                  Copies
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={copies}
                    onChange={(e) => setCopies(Math.min(50, Math.max(1, Number(e.target.value) || 1)))}
                    className="h-9 w-16 rounded-xl border border-white/10 bg-white/5 px-2 text-sm text-white"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setLabelProduct(null)}
                  className="h-9 px-4 rounded-xl text-sm font-medium text-white/60 hover:text-white hover:bg-white/10 border border-white/10"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="btn-glow flex items-center gap-2 h-9 px-4 rounded-xl text-sm font-semibold text-white"
                >
                  <Printer className="h-4 w-4" /> Print labels
                </button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
