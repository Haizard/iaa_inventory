import RoleGuard from '@/components/RoleGuard';
import { usePermissions } from '@/hooks/use-permissions';

interface RequirePermissionProps {
  permission: string;
  message?: string;
  children: React.ReactNode;
}

export default function RequirePermission({ permission, message, children }: RequirePermissionProps) {
  const { can } = usePermissions();

  return (
    <RoleGuard allowed={can(permission)} message={message}>
      {children}
    </RoleGuard>
  );
}
