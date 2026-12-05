-- Split grouped write permissions into independent CRUD capabilities.
--
-- Old model: <module>.read + <module>.write (write covered create/edit/delete)
-- New model: <module>.read / <module>.create / <module>.edit / <module>.delete
--
-- Existing roles keep the same effective access: a role that could write a
-- module now receives all three write operations for it.

UPDATE "roles" AS r
SET "permissions" = sub."permissions"
FROM (
    SELECT
        role."id",
        ARRAY(
            SELECT DISTINCT mapped
            FROM unnest(role."permissions") AS original
            CROSS JOIN LATERAL (
                SELECT unnest(
                    CASE original
                        WHEN 'products.write' THEN
                            ARRAY['products.create', 'products.edit', 'products.delete']
                        WHEN 'categories.write' THEN
                            ARRAY['categories.create', 'categories.edit', 'categories.delete']
                        WHEN 'suppliers.write' THEN
                            ARRAY['suppliers.create', 'suppliers.edit', 'suppliers.delete']
                        WHEN 'customers.write' THEN
                            ARRAY['customers.create', 'customers.edit', 'customers.delete']
                        WHEN 'sales.write' THEN
                            ARRAY['sales.create', 'sales.edit']
                        WHEN 'purchases.write' THEN
                            ARRAY['purchases.create']
                        WHEN 'users.manage' THEN
                            ARRAY['users.read', 'users.create', 'users.edit', 'users.delete']
                        WHEN 'roles.manage' THEN
                            ARRAY['roles.read', 'roles.create', 'roles.edit', 'roles.delete']
                        ELSE ARRAY[original]
                    END
                ) AS mapped
            ) AS expansion
        ) AS "permissions"
    FROM "roles" AS role
) AS sub
WHERE r."id" = sub."id";

-- The locked system role always keeps every capability.
UPDATE "roles"
SET "permissions" = ARRAY[
    'dashboard.full',
    'products.read', 'products.create', 'products.edit', 'products.delete',
    'categories.read', 'categories.create', 'categories.edit', 'categories.delete',
    'suppliers.read', 'suppliers.create', 'suppliers.edit', 'suppliers.delete',
    'sales.read', 'sales.create', 'sales.edit',
    'customers.read', 'customers.create', 'customers.edit', 'customers.delete',
    'purchases.read', 'purchases.create',
    'reports.view',
    'users.read', 'users.create', 'users.edit', 'users.delete',
    'roles.read', 'roles.create', 'roles.edit', 'roles.delete',
    'settings.manage'
]::TEXT[]
WHERE "isSystem" = true;
