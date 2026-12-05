import { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  PencilSimple,
  Trash,
  ShieldCheck,
  LockSimple,
  UsersThree,
  Key,
} from '@phosphor-icons/react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import api from '@/lib/api';
import { toast } from '@/hooks/use-toast';
import { usePermissions } from '@/hooks/use-permissions';
import RoleGuard from '@/components/RoleGuard';

interface Role {
  id: string;
  name: string;
  description: string | null;
  permissions: string[];
  isSystem: boolean;
  _count: { users: number };
}

interface PermissionDef {
  key: string;
  label: string;
  description: string;
}

interface Catalogue {
  groups: { group: string; permissions: PermissionDef[] }[];
  dependencies: Record<string, string[]>;
  all: string[];
}

function RoleEditor({
  role,
  catalogue,
  onClose,
}: {
  role: Role | null;
  catalogue: Catalogue;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [name, setName] = useState(role?.name ?? '');
  const [description, setDescription] = useState(role?.description ?? '');
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(role?.permissions ?? [])
  );

  const dependencies = catalogue.dependencies;

  const lockedKeys = useMemo(() => {
    const locked = new Set<string>();
    for (const [parent, deps] of Object.entries(dependencies)) {
      if (selected.has(parent)) deps.forEach((dep) => locked.add(dep));
    }
    return locked;
  }, [dependencies, selected]);

  const toggle = (key: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(key)) {
        if (lockedKeys.has(key)) return current;
        next.delete(key);
      } else {
        next.add(key);
        let queue = [key];
        while (queue.length) {
          const parent = queue.pop() as string;
          for (const dep of dependencies[parent] ?? []) {
            if (!next.has(dep)) {
              next.add(dep);
              queue.push(dep);
            }
          }
        }
      }
      return next;
    });
  };

  const toggleGroup = (group: PermissionDef[]) => {
    const keys = group.map((permission) => permission.key);
    const allSelected = keys.every((key) => selected.has(key));
    setSelected((current) => {
      const next = new Set(current);
      if (allSelected) {
        keys.forEach((key) => {
          if (!lockedKeys.has(key)) next.delete(key);
        });
      } else {
        keys.forEach((key) => next.add(key));
      }
      return next;
    });
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        name,
        description,
        permissions: [...selected],
      };
      return role ? api.put(`/roles/${role.id}`, payload) : api.post('/roles', payload);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['roles'] });
      qc.invalidateQueries({ queryKey: ['users'] });
      toast({ title: role ? 'Role updated' : 'Role created' });
      onClose();
    },
    onError: (err: any) =>
      toast({
        title: err.response?.data?.message || 'Could not save the role',
        variant: 'destructive',
      }),
  });

  const selectedCount = selected.size;

  return (
    <div className="flex max-h-[85vh] flex-col">
      <div
        className="flex items-start justify-between gap-4 px-6 py-5"
        style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}
      >
        <div>
          <h2 className="text-base font-bold text-white">
            {role ? `Edit ${role.name}` : 'Create a role'}
          </h2>
          <p className="mt-1 text-xs text-white/40">
            Choose exactly what this role can see and do. {selectedCount} permission
            {selectedCount === 1 ? '' : 's'} selected.
          </p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-[11px] font-medium text-white/60">
              Role name *
            </label>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Storekeeper"
              maxLength={40}
              className="input-glass h-9 w-full rounded-xl px-3 text-xs"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-[11px] font-medium text-white/60">
              Description
            </label>
            <input
              value={description ?? ''}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="What is this role for?"
              className="input-glass h-9 w-full rounded-xl px-3 text-xs"
            />
          </div>
        </div>

        <div className="space-y-4">
          {catalogue.groups.map((group) => {
            const allSelected = group.permissions.every((permission) =>
              selected.has(permission.key)
            );
            return (
              <div key={group.group} className="glass rounded-2xl overflow-hidden">
                <div
                  className="flex items-center justify-between gap-3 px-4 py-3"
                  style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}
                >
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/45">
                    {group.group}
                  </p>
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.permissions)}
                    className="text-[11px] font-semibold text-blue-300 hover:text-white"
                  >
                    {allSelected ? 'Clear group' : 'Select group'}
                  </button>
                </div>

                <div className="grid gap-0.5 p-2 sm:grid-cols-2">
                  {group.permissions.map((permission) => {
                    const checked = selected.has(permission.key);
                    const locked = checked && lockedKeys.has(permission.key);
                    return (
                      <label
                        key={permission.key}
                        className={`flex cursor-pointer items-start gap-3 rounded-xl px-3 py-2.5 transition-colors ${
                          checked ? 'bg-blue-500/10' : 'hover:bg-white/5'
                        } ${locked ? 'cursor-not-allowed' : ''}`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={locked}
                          onChange={() => toggle(permission.key)}
                          className="mt-0.5 h-4 w-4 shrink-0 accent-blue-500"
                        />
                        <span className="min-w-0">
                          <span className="flex items-center gap-1.5 text-xs font-semibold text-white/85">
                            {permission.label}
                            {locked && (
                              <span title="Required by another selected permission">
                                <LockSimple size={11} className="text-amber-300/70" />
                              </span>
                            )}
                          </span>
                          <span className="mt-0.5 block text-[11px] leading-snug text-white/35">
                            {permission.description}
                          </span>
                          <span className="mt-0.5 block font-mono text-[9px] text-white/20">
                            {permission.key}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div
        className="flex items-center justify-between gap-3 px-6 py-4"
        style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }}
      >
        <p className="text-[11px] text-white/30">
          Changes apply on the user's next request.
        </p>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 items-center gap-2 rounded-xl border border-white/10 px-4 text-sm font-medium text-white/60 transition-all hover:bg-white/10 hover:text-white"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saveMutation.isPending || name.trim().length < 2}
            onClick={() => saveMutation.mutate()}
            className="btn-glow flex h-9 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-white transition-all disabled:cursor-not-allowed disabled:opacity-40"
          >
            {role ? 'Save changes' : 'Create role'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function RolesPage() {
  const { canViewRoles, canCreateRole, canEditRole, canDeleteRole } = usePermissions();
  const qc = useQueryClient();
  const [editing, setEditing] = useState<Role | 'new' | null>(null);

  const rolesQuery = useQuery({
    queryKey: ['roles'],
    queryFn: () => api.get('/roles').then((response) => response.data as Role[]),
  });

  const catalogueQuery = useQuery({
    queryKey: ['role-permissions'],
    queryFn: () => api.get('/roles/permissions').then((response) => response.data as Catalogue),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/roles/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['roles'] });
      toast({ title: 'Role deleted' });
    },
    onError: (err: any) =>
      toast({
        title: err.response?.data?.message || 'Could not delete the role',
        variant: 'destructive',
      }),
  });

  const roles = rolesQuery.data ?? [];
  const catalogue = catalogueQuery.data;
  const totalPermissions = catalogue?.all.length ?? 0;

  return (
    <RoleGuard allowed={canViewRoles} message="Only roles with role-management access can edit roles.">
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-white">Roles &amp; Permissions</h1>
            <p className="mt-0.5 text-xs text-white/50">
              Build roles from individual permissions — no code changes required.
            </p>
          </div>
          {canCreateRole && (
            <button
              onClick={() => setEditing('new')}
              className="btn-glow flex h-9 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-white transition-all"
            >
              <Plus className="h-4 w-4" /> New Role
            </button>
          )}
        </div>

        <div
          className="flex items-start gap-3 rounded-2xl border p-4 text-xs leading-relaxed"
          style={{
            borderColor: 'rgba(251,191,36,0.25)',
            background: 'rgba(251,191,36,0.07)',
            color: 'rgba(253,230,138,0.85)',
          }}
        >
          <LockSimple className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            The <strong>Administrator</strong> role is locked and always keeps full access, so the
            platform cannot be locked out. Every other role can be edited or deleted; a role that
            is still assigned to users must be reassigned before it can be removed.
          </p>
        </div>

        {rolesQuery.isLoading || !catalogue ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="glass h-44 animate-pulse rounded-2xl opacity-40" />
            ))}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {roles.map((role) => (
              <div key={role.id} className="glass flex flex-col rounded-2xl p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                        role.isSystem
                          ? 'border-rose-400/30 bg-rose-500/15 text-rose-300'
                          : 'border-blue-400/25 bg-blue-500/15 text-blue-300'
                      }`}
                    >
                      <ShieldCheck size={20} weight="bold" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-white">{role.name}</p>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/30">
                        {role.isSystem ? 'System role' : 'Custom role'}
                      </p>
                    </div>
                  </div>
                  {role.isSystem && (
                    <LockSimple size={14} className="mt-1 shrink-0 text-amber-300/70" />
                  )}
                </div>

                <p className="mt-3 line-clamp-2 min-h-[32px] text-xs leading-relaxed text-white/45">
                  {role.description || 'No description'}
                </p>

                <div className="mt-4 flex flex-wrap items-center gap-2 text-[10px] font-semibold">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-white/55">
                    <UsersThree size={12} /> {role._count.users} user
                    {role._count.users === 1 ? '' : 's'}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-white/55">
                    <Key size={12} /> {role.permissions.length}/{totalPermissions}
                  </span>
                </div>

                <div
                  className="mt-4 flex items-center justify-between gap-2 pt-4"
                  style={{ borderTop: '1px solid rgba(255,255,255,0.07)' }}
                >
                  <button
                    type="button"
                    disabled={role.isSystem || !canEditRole}
                    onClick={() => setEditing(role)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-1.5 text-[11px] font-semibold text-white/60 transition-all hover:border-white/25 hover:text-white disabled:cursor-not-allowed disabled:opacity-25"
                  >
                    <PencilSimple size={13} /> Edit
                  </button>
                  <button
                    type="button"
                    disabled={
                      role.isSystem ||
                      role._count.users > 0 ||
                      !canDeleteRole ||
                      deleteMutation.isPending
                    }
                    onClick={() => deleteMutation.mutate(role.id)}
                    title={
                      role.isSystem
                        ? 'The system role cannot be deleted'
                        : role._count.users > 0
                          ? 'Reassign these users before deleting'
                          : !canDeleteRole
                            ? 'Your role cannot delete roles'
                            : 'Delete role'
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-1.5 text-[11px] font-semibold text-white/60 transition-all hover:border-rose-400/40 hover:text-rose-300 disabled:cursor-not-allowed disabled:opacity-25"
                  >
                    <Trash size={13} /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
          <DialogContent className="glass-heavy mx-4 max-w-3xl overflow-hidden rounded-2xl border-white/10 p-0 text-white shadow-2xl">
            {editing && catalogue && (
              <RoleEditor
                key={editing === 'new' ? 'new' : editing.id}
                role={editing === 'new' ? null : editing}
                catalogue={catalogue}
                onClose={() => setEditing(null)}
              />
            )}
          </DialogContent>
        </Dialog>
      </div>
    </RoleGuard>
  );
}
