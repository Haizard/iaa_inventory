-- Dynamic roles & permissions
-- Replaces the fixed Role enum with a roles table that administrators manage.

-- CreateTable
CREATE TABLE "roles" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "permissions" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "roles_name_key" ON "roles"("name");

-- Seed the three roles that existed before the migration, with the same
-- effective access they had under the enum.
INSERT INTO "roles" ("id", "name", "description", "permissions", "isSystem", "updatedAt") VALUES
(
    gen_random_uuid()::text,
    'Administrator',
    'Full access to every part of the system.',
    ARRAY[
        'dashboard.full',
        'products.read', 'products.write',
        'categories.read', 'categories.write',
        'suppliers.read', 'suppliers.write',
        'sales.read', 'sales.write',
        'customers.read', 'customers.write',
        'purchases.read', 'purchases.write',
        'reports.view',
        'users.manage', 'roles.manage', 'settings.manage'
    ]::TEXT[],
    true,
    CURRENT_TIMESTAMP
),
(
    gen_random_uuid()::text,
    'Manager',
    'Runs day-to-day inventory, sales, purchasing and reporting.',
    ARRAY[
        'dashboard.full',
        'products.read', 'products.write',
        'categories.read', 'categories.write',
        'suppliers.read', 'suppliers.write',
        'sales.read', 'sales.write',
        'customers.read', 'customers.write',
        'purchases.read', 'purchases.write',
        'reports.view'
    ]::TEXT[],
    false,
    CURRENT_TIMESTAMP
),
(
    gen_random_uuid()::text,
    'Staff',
    'Counter sales with read-only access to inventory records.',
    ARRAY[
        'products.read',
        'categories.read',
        'suppliers.read',
        'customers.read',
        'sales.read', 'sales.write'
    ]::TEXT[],
    false,
    CURRENT_TIMESTAMP
);

-- Attach users to the matching role
ALTER TABLE "users" ADD COLUMN "roleId" TEXT;

UPDATE "users" SET "roleId" = CASE "role"
    WHEN 'ADMIN'   THEN (SELECT "id" FROM "roles" WHERE "name" = 'Administrator')
    WHEN 'MANAGER' THEN (SELECT "id" FROM "roles" WHERE "name" = 'Manager')
    ELSE               (SELECT "id" FROM "roles" WHERE "name" = 'Staff')
END;

ALTER TABLE "users" ALTER COLUMN "roleId" SET NOT NULL;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_roleId_fkey"
    FOREIGN KEY ("roleId") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Drop the old enum column and type
ALTER TABLE "users" DROP COLUMN "role";
DROP TYPE "Role";
