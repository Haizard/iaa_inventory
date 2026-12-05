/**
 * Central permission catalogue.
 *
 * Roles are stored in the database; the possible permissions are defined here
 * so the server always knows what a key means and clients can render a
 * consistent set of checkboxes.
 *
 * Every resource exposes its CRUD operations independently:
 *   <module>.read    — view / read
 *   <module>.create  — create
 *   <module>.edit    — edit / update
 *   <module>.delete  — delete
 */

export interface PermissionDef {
  key: string;
  label: string;
  description: string;
}

export interface PermissionGroup {
  group: string;
  permissions: PermissionDef[];
}

export const PERMISSION_GROUPS: PermissionGroup[] = [
  {
    group: 'Overview',
    permissions: [
      {
        key: 'dashboard.full',
        label: 'Full dashboard',
        description: 'Revenue, purchases, recent activity and the sales chart.',
      },
    ],
  },
  {
    group: 'Products',
    permissions: [
      {
        key: 'products.read',
        label: 'View products',
        description: 'Browse products, prices and stock levels.',
      },
      {
        key: 'products.create',
        label: 'Create products',
        description: 'Add new products to the catalogue.',
      },
      {
        key: 'products.edit',
        label: 'Edit products',
        description: 'Change product details, prices and stock quantities.',
      },
      {
        key: 'products.delete',
        label: 'Delete products',
        description: 'Remove products from the catalogue.',
      },
    ],
  },
  {
    group: 'Categories',
    permissions: [
      {
        key: 'categories.read',
        label: 'View categories',
        description: 'See the category list used across the catalogue.',
      },
      {
        key: 'categories.create',
        label: 'Create categories',
        description: 'Add new product categories.',
      },
      {
        key: 'categories.edit',
        label: 'Edit categories',
        description: 'Rename categories and change their descriptions.',
      },
      {
        key: 'categories.delete',
        label: 'Delete categories',
        description: 'Remove product categories.',
      },
    ],
  },
  {
    group: 'Suppliers',
    permissions: [
      {
        key: 'suppliers.read',
        label: 'View suppliers',
        description: 'See supplier contact and supply records.',
      },
      {
        key: 'suppliers.create',
        label: 'Create suppliers',
        description: 'Add new suppliers.',
      },
      {
        key: 'suppliers.edit',
        label: 'Edit suppliers',
        description: 'Change supplier contact and address details.',
      },
      {
        key: 'suppliers.delete',
        label: 'Delete suppliers',
        description: 'Remove suppliers.',
      },
    ],
  },
  {
    group: 'Sales & customers',
    permissions: [
      {
        key: 'sales.read',
        label: 'View sales',
        description: 'Open the POS and see sales history.',
      },
      {
        key: 'sales.create',
        label: 'Record sales',
        description: 'Process sales and take payment in the POS.',
      },
      {
        key: 'sales.edit',
        label: 'Update sales',
        description: 'Change the status of an existing sale (e.g. cancel it).',
      },
      {
        key: 'customers.read',
        label: 'View customers',
        description: 'See customer records and purchase history.',
      },
      {
        key: 'customers.create',
        label: 'Create customers',
        description: 'Add new customers.',
      },
      {
        key: 'customers.edit',
        label: 'Edit customers',
        description: 'Change customer contact details.',
      },
      {
        key: 'customers.delete',
        label: 'Delete customers',
        description: 'Remove customers.',
      },
    ],
  },
  {
    group: 'Purchasing',
    permissions: [
      {
        key: 'purchases.read',
        label: 'View purchases',
        description: 'See supplier purchases and stock intake history.',
      },
      {
        key: 'purchases.create',
        label: 'Create purchases',
        description: 'Record supplier deliveries and receive stock.',
      },
    ],
  },
  {
    group: 'Invoicing',
    permissions: [
      {
        key: 'invoices.read',
        label: 'View invoices',
        description: 'Open proforma invoices and invoices, and download their PDFs.',
      },
      {
        key: 'invoices.create',
        label: 'Create invoices',
        description: 'Prepare new proforma invoices and invoices for customers.',
      },
      {
        key: 'invoices.edit',
        label: 'Edit invoices',
        description: 'Change documents, update status, mark paid and convert proformas.',
      },
      {
        key: 'invoices.delete',
        label: 'Delete invoices',
        description: 'Delete draft or cancelled documents.',
      },
    ],
  },
  {
    group: 'Insights',
    permissions: [
      {
        key: 'reports.view',
        label: 'View reports',
        description: 'Access sales, purchases and stock reports.',
      },
    ],
  },
  {
    group: 'Users',
    permissions: [
      {
        key: 'users.read',
        label: 'View users',
        description: 'See the list of user accounts and their roles.',
      },
      {
        key: 'users.create',
        label: 'Create users',
        description: 'Create new user accounts.',
      },
      {
        key: 'users.edit',
        label: 'Edit users',
        description: 'Change user details, reset passwords and reassign roles.',
      },
      {
        key: 'users.delete',
        label: 'Delete users',
        description: 'Delete user accounts.',
      },
    ],
  },
  {
    group: 'Roles',
    permissions: [
      {
        key: 'roles.read',
        label: 'View roles',
        description: 'See the roles and the permissions each one grants.',
      },
      {
        key: 'roles.create',
        label: 'Create roles',
        description: 'Add new roles.',
      },
      {
        key: 'roles.edit',
        label: 'Edit roles',
        description: 'Rename roles and change their permission sets.',
      },
      {
        key: 'roles.delete',
        label: 'Delete roles',
        description: 'Remove roles that are no longer needed.',
      },
    ],
  },
  {
    group: 'Settings',
    permissions: [
      {
        key: 'settings.manage',
        label: 'Manage settings',
        description: 'Access system settings, documentation and maintenance tools.',
      },
    ],
  },
];

export const ALL_PERMISSIONS: string[] = PERMISSION_GROUPS.flatMap((group) =>
  group.permissions.map((permission) => permission.key)
);

const PERMISSION_SET = new Set(ALL_PERMISSIONS);

/**
 * Operations imply the reads their screens need, so an admin cannot
 * accidentally build a role that can submit a form it cannot populate.
 * Read permissions are otherwise independent.
 */
export const PERMISSION_DEPENDENCIES: Record<string, string[]> = {
  'products.read': ['categories.read'],
  'products.create': ['products.read', 'categories.read', 'suppliers.read'],
  'products.edit': ['products.read', 'categories.read', 'suppliers.read'],
  'products.delete': ['products.read'],

  'categories.create': ['categories.read'],
  'categories.edit': ['categories.read'],
  'categories.delete': ['categories.read'],

  'suppliers.create': ['suppliers.read'],
  'suppliers.edit': ['suppliers.read'],
  'suppliers.delete': ['suppliers.read'],

  'sales.read': ['products.read', 'categories.read', 'customers.read'],
  'sales.create': ['sales.read'],
  'sales.edit': ['sales.read'],

  'customers.create': ['customers.read'],
  'customers.edit': ['customers.read'],
  'customers.delete': ['customers.read'],

  'purchases.create': ['purchases.read', 'products.read', 'suppliers.read'],

  'invoices.read': ['customers.read', 'products.read'],
  'invoices.create': ['invoices.read'],
  'invoices.edit': ['invoices.read'],
  'invoices.delete': ['invoices.read'],

  'users.create': ['users.read', 'roles.read'],
  'users.edit': ['users.read', 'roles.read'],
  'users.delete': ['users.read'],

  'roles.create': ['roles.read'],
  'roles.edit': ['roles.read'],
  'roles.delete': ['roles.read'],
};

/** Capabilities that let a user administer roles. */
export const ROLE_MANAGEMENT_PERMISSIONS = [
  'roles.create',
  'roles.edit',
  'roles.delete',
];

export function isPermissionKey(value: string): boolean {
  return PERMISSION_SET.has(value);
}

/** Filter unknown keys and pull in every dependency, in catalogue order. */
export function normalizePermissions(input: string[]): string[] {
  const selected = new Set<string>();

  for (const key of input) {
    if (PERMISSION_SET.has(key)) selected.add(key);
  }

  // Dependencies can themselves have dependencies, so iterate to a fixed point.
  let changed = true;
  while (changed) {
    changed = false;
    for (const key of [...selected]) {
      for (const dependency of PERMISSION_DEPENDENCIES[key] ?? []) {
        if (!selected.has(dependency)) {
          selected.add(dependency);
          changed = true;
        }
      }
    }
  }

  return ALL_PERMISSIONS.filter((key) => selected.has(key));
}

export function hasPermission(permissions: string[] | undefined, key: string): boolean {
  return Boolean(permissions?.includes(key));
}

export function canManageRoles(permissions: string[] | undefined): boolean {
  return ROLE_MANAGEMENT_PERMISSIONS.some((key) => permissions?.includes(key));
}

export const DEFAULT_ROLE_SEEDS = {
  administrator: {
    name: 'Administrator',
    description: 'Full access to every part of the system.',
    isSystem: true,
    permissions: ALL_PERMISSIONS,
  },
  manager: {
    name: 'Manager',
    description: 'Runs day-to-day inventory, sales, purchasing and reporting.',
    isSystem: false,
    permissions: normalizePermissions([
      'dashboard.full',
      'products.create',
      'products.edit',
      'products.delete',
      'categories.create',
      'categories.edit',
      'categories.delete',
      'suppliers.create',
      'suppliers.edit',
      'suppliers.delete',
      'customers.create',
      'customers.edit',
      'customers.delete',
      'sales.create',
      'sales.edit',
      'purchases.create',
      'invoices.create',
      'invoices.edit',
      'invoices.delete',
      'reports.view',
    ]),
  },
  staff: {
    name: 'Staff',
    description: 'Counter sales with read-only access to inventory records.',
    isSystem: false,
    permissions: normalizePermissions([
      'products.read',
      'categories.read',
      'suppliers.read',
      'customers.read',
      'sales.create',
      'invoices.create',
    ]),
  },
} as const;
