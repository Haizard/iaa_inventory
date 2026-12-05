import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';
import {
  Gear, FileText, GitBranch, Database, MonitorPlay,
  Download, CheckCircle, BookOpen, Shield, CloudArrowDown,
} from '@phosphor-icons/react';
import RoleGuard from '@/components/RoleGuard';
import { usePermissions } from '@/hooks/use-permissions';
import { cn } from '@/lib/utils';
import {
  generateUseCaseDiagram,
  generateERDiagram,
  generateFlowchart,
  generateDatabaseDesign,
} from '@/lib/diagrams';

interface DocItem {
  id: string;
  title: string;
  description: string;
  icon: React.ElementType;
  color: string;
  glass: string;
  iconBg: string;
  fn: () => void;
}

interface RoleSummary {
  id: string;
  name: string;
  description: string | null;
  permissions: string[];
  isSystem: boolean;
  _count: { users: number };
}

const PERMISSION_LABELS: Record<string, string> = {
  'dashboard.full': 'Full dashboard',
  'products.read': 'View products',
  'products.create': 'Create products',
  'products.edit': 'Edit products',
  'products.delete': 'Delete products',
  'categories.read': 'View categories',
  'categories.create': 'Create categories',
  'categories.edit': 'Edit categories',
  'categories.delete': 'Delete categories',
  'suppliers.read': 'View suppliers',
  'suppliers.create': 'Create suppliers',
  'suppliers.edit': 'Edit suppliers',
  'suppliers.delete': 'Delete suppliers',
  'sales.read': 'View sales',
  'sales.create': 'Record sales',
  'sales.edit': 'Update sales',
  'customers.read': 'View customers',
  'customers.create': 'Create customers',
  'customers.edit': 'Edit customers',
  'customers.delete': 'Delete customers',
  'purchases.read': 'View purchases',
  'purchases.create': 'Create purchases',
  'invoices.read': 'View invoices',
  'invoices.create': 'Create invoices',
  'invoices.edit': 'Edit invoices',
  'invoices.delete': 'Delete invoices',
  'reports.view': 'View reports',
  'users.read': 'View users',
  'users.create': 'Create users',
  'users.edit': 'Edit users',
  'users.delete': 'Delete users',
  'roles.read': 'View roles',
  'roles.create': 'Create roles',
  'roles.edit': 'Edit roles',
  'roles.delete': 'Delete roles',
  'settings.manage': 'Manage settings',
};

export default function SettingsPage() {
  const { canManageSettings, canViewRoles } = usePermissions();
  const rolesQuery = useQuery({
    queryKey: ['roles'],
    queryFn: () => api.get('/roles').then((response) => response.data as RoleSummary[]),
    enabled: canViewRoles || canManageSettings,
  });
  const roles = rolesQuery.data ?? [];
  const [downloading, setDownloading] = useState<string | null>(null);
  const [done, setDone] = useState<Set<string>>(new Set());

  const handleDownload = async (id: string, fn: () => void) => {
    setDownloading(id);
    try {
      await Promise.resolve(fn());
      setDone(prev => new Set([...prev, id]));
      setTimeout(() => setDone(prev => { const s = new Set(prev); s.delete(id); return s; }), 3000);
    } finally {
      setDownloading(null);
    }
  };

  const docs: DocItem[] = [
    {
      id: 'usecase',
      title: 'Use Case Diagram',
      description: 'Shows all system actors (Admin, Manager, Staff, Customer) and their interactions with every feature of the system.',
      icon: GitBranch,
      color: 'text-blue-400',
      glass: 'glass-blue',
      iconBg: 'bg-blue-500/20',
      fn: generateUseCaseDiagram,
    },
    {
      id: 'erd',
      title: 'Entity Relationship Diagram',
      description: 'Full ER diagram showing all 10 database entities, their attributes, primary keys, foreign keys and cardinality relationships.',
      icon: Database,
      color: 'text-violet-400',
      glass: 'glass-violet',
      iconBg: 'bg-violet-500/20',
      fn: generateERDiagram,
    },
    {
      id: 'flowchart',
      title: 'System Flowchart',
      description: 'End-to-end process flow covering authentication, dashboard navigation, POS sales checkout and reporting workflows.',
      icon: MonitorPlay,
      color: 'text-emerald-400',
      glass: 'glass-emerald',
      iconBg: 'bg-emerald-500/20',
      fn: generateFlowchart,
    },
    {
      id: 'dbdesign',
      title: 'Database Design Document',
      description: 'Complete schema specification: all tables, column types, constraints, indexes, enumerations and foreign key rules.',
      icon: FileText,
      color: 'text-orange-400',
      glass: 'glass-orange',
      iconBg: 'bg-orange-500/20',
      fn: generateDatabaseDesign,
    },
  ];

  const downloadAll = async () => {
    for (const d of docs) {
      await handleDownload(d.id, d.fn);
      await new Promise(r => setTimeout(r, 300));
    }
  };

  return (
    <RoleGuard allowed={canManageSettings} message="Your role does not include settings access.">
      <div className="space-y-6 max-w-4xl">

        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-violet-500/20 rounded-xl p-2.5">
              <Gear className="h-5 w-5 text-violet-400" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">Admin Settings</h1>
                <p className="text-xs text-white/50 mt-0.5">System documentation and project resources</p>
            </div>
          </div>
          <button
            onClick={downloadAll}
            disabled={!!downloading}
            className="btn-glow flex items-center gap-2 px-4 h-9 text-white text-sm font-semibold rounded-xl transition-all disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            Download All Documents
          </button>
        </div>

        {/* Project Info Card */}
        <div className="glass rounded-2xl p-5">
          <div className="flex items-center gap-3 mb-4">
            <BookOpen className="h-5 w-5 text-blue-400" />
            <h2 className="text-sm font-bold text-white/80 uppercase tracking-widest">Project Overview</h2>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            {[
              { label: 'System', value: 'Midrock Inventory Management' },
              { label: 'Division', value: 'Operations & Warehouse' },
              { label: 'Company', value: 'Midrock Hardware Ltd' },
              { label: 'Stack', value: 'React + Node.js + PostgreSQL' },
              { label: 'ORM', value: 'Prisma v5' },
              { label: 'Deployment', value: 'Vercel + PostgreSQL' },
            ].map(item => (
              <div key={item.label} className="glass rounded-xl p-2">
                <p className="text-[9px] font-bold uppercase tracking-widest text-white/30 mb-1">{item.label}</p>
                <p className="text-white/80 font-medium text-sm">{item.value}</p>
              </div>
            ))}
          </div>
        </div>

        {/* System Info */}
        <div className="glass rounded-2xl p-5">
          <div className="flex items-center gap-3 mb-4">
            <CloudArrowDown className="h-5 w-5 text-emerald-400" />
            <h2 className="text-sm font-bold text-white/80 uppercase tracking-widest">System Modules</h2>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-2 gap-2 text-xs">
            {[
              ['Authentication', 'JWT-based login with admin-defined roles and granular permissions'],
              ['POS / Sales', 'Point-of-sale with cart, discounts, payment methods, receipt generation'],
              ['Purchases', 'Purchase order management with supplier tracking and stock updates'],
              ['Inventory', 'Products, categories, brands with stock level monitoring'],
              ['Customers', 'Customer master with sales history linkage'],
              ['Reports', 'Sales, Purchases and Stock reports with CSV & PDF export'],
              ['Users', 'User management with custom roles and permission-based access control'],
              ['Documents', 'Auto-generated system diagrams downloadable as PDF'],
            ].map(([mod, desc]) => (
              <div key={mod} className="flex gap-3 p-2 glass rounded-xl">
                <CheckCircle className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-white/80 text-xs">{mod}</p>
                  <p className="text-white/40 text-xs mt-0.5">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Role Permissions — read straight from the roles table */}
        <div className="glass rounded-2xl p-5">
          <div className="flex items-center gap-3 mb-4">
            <Shield className="h-5 w-5 text-rose-400" />
            <div>
              <h2 className="text-sm font-bold text-white/80 uppercase tracking-widest">Roles &amp; Permissions</h2>
              <p className="text-[11px] text-white/35 mt-0.5">
                {roles.length} role{roles.length === 1 ? '' : 's'} configured. Edit them under Roles in the sidebar.
              </p>
            </div>
          </div>

          {rolesQuery.isLoading ? (
            <div className="h-24 animate-pulse rounded-xl bg-white/5" />
          ) : (
            <div className="space-y-2">
              {roles.map((role) => (
                <div key={role.id} className="glass rounded-xl p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-white/85">{role.name}</span>
                      {role.isSystem && (
                        <span className="text-[9px] font-bold uppercase tracking-widest text-rose-300/80">System</span>
                      )}
                      <span className="text-[10px] text-white/35">{role._count.users} user{role._count.users === 1 ? '' : 's'}</span>
                    </div>
                    <span className="text-[10px] font-semibold text-white/35">{role.permissions.length} permissions</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {role.permissions.length === 0 ? (
                      <span className="text-[10px] text-white/25">No access granted</span>
                    ) : (
                      role.permissions.map((permission) => (
                        <span
                          key={permission}
                          className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[9px] font-medium text-white/50"
                        >
                          {PERMISSION_LABELS[permission] ?? permission}
                        </span>
                      ))
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Documentation Downloads */}
        <div>
          <div className="flex items-center gap-3 mb-4">
            <FileText className="h-5 w-5 text-blue-400" />
            <h2 className="text-sm font-bold text-white/80 uppercase tracking-widest">Project Documentation</h2>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full badge-info">PDF</span>
          </div>
          <div className="grid grid-cols-1 gap-3">
            {docs.map(d => (
              <div key={d.id} className={`glass ${d.glass} rounded-2xl p-4 hover-lift flex flex-col gap-3`}>
                <div className="flex items-start gap-3">
                  <div className={`h-11 w-11 rounded-2xl ${d.iconBg} flex items-center justify-center shrink-0`}>
                    <d.icon className={`h-5 w-5 ${d.color}`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-white text-xs">{d.title}</p>
                    <p className="text-white/40 text-[11px] mt-1 leading-relaxed">{d.description}</p>
                  </div>
                </div>
                <button
                  onClick={() => handleDownload(d.id, d.fn)}
                  disabled={!!downloading}
                  className={cn(
                    'w-full flex items-center justify-center gap-2 h-9 rounded-xl text-sm font-semibold transition-all border',
                    done.has(d.id)
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                      : 'border-white/10 glass text-white/70 hover:text-white hover:bg-white/10'
                  )}
                >
                  {downloading === d.id ? (
                    <><div className="h-4 w-4 rounded-full border-2 border-white/20 border-t-white animate-spin" /> Generating…</>
                  ) : done.has(d.id) ? (
                    <><CheckCircle className="h-4 w-4" /> Downloaded!</>
                  ) : (
                    <><Download className="h-4 w-4" /> Download PDF</>
                  )}
                </button>
              </div>
            ))}
          </div>
        </div>

      </div>
    </RoleGuard>
  );
}
