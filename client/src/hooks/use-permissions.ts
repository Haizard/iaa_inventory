import { useAuthStore } from '@/store/auth.store';

export interface Permissions {
  /** Role name, e.g. "Administrator", "Manager", "Staff" or a custom role. */
  role: string;
  roleId: string;
  isSystemRole: boolean;
  permissions: string[];
  can: (permission: string) => boolean;

  // Navigation / page visibility
  canViewProducts: boolean;
  canViewCategories: boolean;
  canViewSuppliers: boolean;
  canViewSales: boolean;
  canViewCustomers: boolean;
  canViewPurchases: boolean;
  canViewReports: boolean;
  canViewInvoices: boolean;
  canViewUsers: boolean;
  canViewRoles: boolean;
  canManageSettings: boolean;

  // Products
  canCreateProduct: boolean;
  canEditProduct: boolean;
  canDeleteProduct: boolean;

  // Categories
  canCreateCategory: boolean;
  canEditCategory: boolean;
  canDeleteCategory: boolean;

  // Suppliers
  canCreateSupplier: boolean;
  canEditSupplier: boolean;
  canDeleteSupplier: boolean;

  // Sales
  canCreateSale: boolean;
  canEditSale: boolean;

  // Customers
  canCreateCustomer: boolean;
  canEditCustomer: boolean;
  canDeleteCustomer: boolean;

  // Purchases
  canCreatePurchase: boolean;

  // Invoices
  canCreateInvoice: boolean;
  canEditInvoice: boolean;
  canDeleteInvoice: boolean;

  // Users
  canCreateUser: boolean;
  canEditUser: boolean;
  canDeleteUser: boolean;

  // Roles
  canCreateRole: boolean;
  canEditRole: boolean;
  canDeleteRole: boolean;

  // Dashboard detail level
  dashboardLevel: 'full' | 'limited';
}

export function usePermissions(): Permissions {
  const user = useAuthStore((state) => state.user);

  // Defensive: persisted sessions created before dynamic roles may still hold
  // `role` as a plain string. They get refreshed from /auth/me on navigation.
  const rawRole = user?.role as unknown;
  const roleName =
    typeof rawRole === 'string'
      ? rawRole
      : typeof rawRole === 'object' && rawRole !== null && 'name' in rawRole
        ? String((rawRole as { name?: unknown }).name ?? 'Staff')
        : 'Staff';
  const roleId =
    typeof rawRole === 'object' && rawRole !== null && 'id' in rawRole
      ? String((rawRole as { id?: unknown }).id ?? '')
      : '';
  const isSystemRole =
    typeof rawRole === 'object' && rawRole !== null && 'isSystem' in rawRole
      ? Boolean((rawRole as { isSystem?: unknown }).isSystem)
      : false;

  const permissions =
    typeof rawRole === 'object' &&
    rawRole !== null &&
    'permissions' in rawRole &&
    Array.isArray((rawRole as { permissions?: unknown }).permissions)
      ? ((rawRole as { permissions: string[] }).permissions)
      : [];

  const can = (permission: string) => permissions.includes(permission);

  return {
    role: roleName,
    roleId,
    isSystemRole,
    permissions,
    can,

    canViewProducts: can('products.read'),
    canViewCategories: can('categories.read'),
    canViewSuppliers: can('suppliers.read'),
    canViewSales: can('sales.read'),
    canViewCustomers: can('customers.read'),
    canViewPurchases: can('purchases.read'),
    canViewReports: can('reports.view'),
    canViewInvoices: can('invoices.read'),
    canViewUsers: can('users.read'),
    canViewRoles: can('roles.read'),
    canManageSettings: can('settings.manage'),

    canCreateProduct: can('products.create'),
    canEditProduct: can('products.edit'),
    canDeleteProduct: can('products.delete'),

    canCreateCategory: can('categories.create'),
    canEditCategory: can('categories.edit'),
    canDeleteCategory: can('categories.delete'),

    canCreateSupplier: can('suppliers.create'),
    canEditSupplier: can('suppliers.edit'),
    canDeleteSupplier: can('suppliers.delete'),

    canCreateSale: can('sales.create'),
    canEditSale: can('sales.edit'),

    canCreateCustomer: can('customers.create'),
    canEditCustomer: can('customers.edit'),
    canDeleteCustomer: can('customers.delete'),

    canCreatePurchase: can('purchases.create'),

    canCreateInvoice: can('invoices.create'),
    canEditInvoice: can('invoices.edit'),
    canDeleteInvoice: can('invoices.delete'),

    canCreateUser: can('users.create'),
    canEditUser: can('users.edit'),
    canDeleteUser: can('users.delete'),

    canCreateRole: can('roles.create'),
    canEditRole: can('roles.edit'),
    canDeleteRole: can('roles.delete'),

    dashboardLevel: can('dashboard.full') ? 'full' : 'limited',
  };
}
