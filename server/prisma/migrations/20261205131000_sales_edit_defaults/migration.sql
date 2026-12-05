-- The old `sales.write` capability covered both recording and voiding sales.
-- Recording stays with the Staff role, but voiding/updating a sale is an
-- elevated action: keep it only on Manager (Administrator keeps everything).
-- Custom roles created under the old model are treated as counter-sales roles
-- and keep record access only.

UPDATE "roles"
SET "permissions" = array_remove("permissions", 'sales.edit')
WHERE "isSystem" = false
  AND "name" <> 'Manager';

UPDATE "roles"
SET "permissions" = array_append("permissions", 'sales.edit')
WHERE "name" = 'Manager'
  AND NOT ('sales.edit' = ANY("permissions"));
