import { describe, expect, it } from 'vitest';
import {
  ALL_PERMISSIONS,
  DEFAULT_ROLE_SEEDS,
  hasPermission,
  isPermissionKey,
  normalizePermissions,
} from './permissions';

describe('normalizePermissions', () => {
  it('pulls in the reads an operation depends on', () => {
    const permissions = normalizePermissions(['products.create']);
    expect(permissions).toContain('products.create');
    expect(permissions).toContain('products.read');
    expect(permissions).toContain('categories.read');
    expect(permissions).toContain('suppliers.read');
  });

  it('resolves transitive dependencies', () => {
    const permissions = normalizePermissions(['invoices.create']);
    expect(permissions).toEqual(
      expect.arrayContaining(['invoices.read', 'customers.read', 'products.read', 'categories.read'])
    );
  });

  it('drops unknown keys and repeats', () => {
    expect(normalizePermissions(['products.read', 'products.read', 'not.a.real.permission'])).toEqual([
      'products.read',
      'categories.read',
    ]);
  });
});

describe('permission catalogue', () => {
  it('recognises only catalogued keys', () => {
    expect(isPermissionKey('sales.read')).toBe(true);
    expect(isPermissionKey('sales.write')).toBe(false);
  });

  it('gives the administrator every permission', () => {
    expect(DEFAULT_ROLE_SEEDS.administrator.permissions).toHaveLength(ALL_PERMISSIONS.length);
  });

  it('keeps role-voiding out of the staff role', () => {
    expect(hasPermission([...DEFAULT_ROLE_SEEDS.staff.permissions], 'sales.edit')).toBe(false);
    expect(hasPermission([...DEFAULT_ROLE_SEEDS.manager.permissions], 'sales.edit')).toBe(true);
  });
});
