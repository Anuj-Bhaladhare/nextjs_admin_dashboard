"use client";

import { Fragment, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import {
  Activity,
  ArrowDownUp,
  ArrowRight,
  BadgeCheck,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  FileKey2,
  GitBranch,
  KeyRound,
  Layers3,
  LockKeyhole,
  Plus,
  Search,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  UsersRound,
  X,
  type LucideIcon,
} from "lucide-react";

type Permission = {
  id: string;
  name: string;
  description: string;
  active: boolean;
};

type PermissionGroup = {
  id: string;
  name: string;
  description: string;
  permissions: Permission[];
};

type Role = {
  id: string;
  name: string;
  description: string;
  members: number;
  active: boolean;
  system: boolean;
  color: string;
  updated: string;
};

type Module = {
  id: string;
  name: string;
  code: string;
  description: string;
  active: boolean;
  parentId?: string;
};

type Delegation = {
  id: string;
  from: string;
  to: string;
  capabilities: string;
  active: boolean;
};

type PermissionGrant = {
  id: string;
  role: string;
  permission: string;
  scope: string;
};

type Inheritance = {
  id: string;
  parent: string;
  child: string;
};

export type RbacPage =
  | "dashboard"
  | "roles"
  | "permissions"
  | "modules"
  | "assignments"
  | "delegations"
  | "insights";
type WorkspaceTab = "dashboard" | "roles" | "governance" | "catalog" | "modules" | "insights";
type RoleTab = "overview" | "permissions" | "members";
type CreateType =
  | "role"
  | "edit-role"
  | "delete-role"
  | "module"
  | "permission"
  | "delegation"
  | "grant"
  | "inheritance";

const initialRoles: Role[] = [
  {
    id: "super-admin",
    name: "Super Admin",
    description: "Full system access and organization-wide control.",
    members: 3,
    active: true,
    system: true,
    color: "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300",
    updated: "Today",
  },
  {
    id: "security-admin",
    name: "Security Admin",
    description: "Manage security operations, users, and access policies.",
    members: 8,
    active: true,
    system: false,
    color: "bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300",
    updated: "Nov 28, 2026",
  },
  {
    id: "site-manager",
    name: "Site Manager",
    description: "Oversee access and operations at assigned facilities.",
    members: 24,
    active: true,
    system: false,
    color: "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
    updated: "Nov 25, 2026",
  },
  {
    id: "security-guard",
    name: "Security Guard",
    description: "Monitor gates, verify credentials, and manage visitors.",
    members: 86,
    active: true,
    system: true,
    color: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
    updated: "Nov 21, 2026",
  },
  {
    id: "receptionist",
    name: "Receptionist",
    description: "Register visitors and coordinate front-desk access.",
    members: 17,
    active: true,
    system: false,
    color: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
    updated: "Nov 18, 2026",
  },
];

const initialGroups: PermissionGroup[] = [
  {
    id: "dashboard",
    name: "Dashboard",
    description: "Overview, insights, and activity.",
    permissions: [
      { id: "dashboard.view", name: "View dashboard", description: "Access dashboard metrics and summaries.", active: true },
      { id: "dashboard.export", name: "Export reports", description: "Download dashboard data and reports.", active: true },
    ],
  },
  {
    id: "employees",
    name: "Employee management",
    description: "Employee records and credentials.",
    permissions: [
      { id: "employees.view", name: "View employees", description: "Browse employee profiles and records.", active: true },
      { id: "employees.create", name: "Create employees", description: "Add new employee records.", active: true },
      { id: "employees.update", name: "Update employees", description: "Edit employee information.", active: true },
      { id: "employees.delete", name: "Delete employees", description: "Remove employee records.", active: true },
    ],
  },
  {
    id: "visitors",
    name: "Visitor management",
    description: "Visitor registration and approvals.",
    permissions: [
      { id: "visitors.view", name: "View visitors", description: "See visitor profiles and visit history.", active: true },
      { id: "visitors.create", name: "Register visitors", description: "Create visitor invitations and check-ins.", active: true },
      { id: "visitors.approve", name: "Approve visits", description: "Approve or reject visitor requests.", active: true },
    ],
  },
  {
    id: "gates",
    name: "Gate control",
    description: "Gate activity, device controls, and access events.",
    permissions: [
      { id: "gates.view", name: "View gates", description: "View gate status and configuration.", active: true },
      { id: "gates.control", name: "Control gates", description: "Unlock or secure connected gates.", active: true },
      { id: "gates.logs", name: "View access logs", description: "Review gate events and access history.", active: true },
    ],
  },
  {
    id: "rbac",
    name: "Roles & permissions",
    description: "Role configuration and access policy.",
    permissions: [
      { id: "roles.view", name: "View roles", description: "Browse roles and permission assignments.", active: true },
      { id: "roles.manage", name: "Manage roles", description: "Create, update, and deactivate roles.", active: true },
      { id: "permissions.assign", name: "Assign permissions", description: "Change permissions assigned to roles.", active: true },
      { id: "delegations.manage", name: "Manage delegations", description: "Create and maintain role delegation rules.", active: true },
    ],
  },
];

const initialAssignments: Record<string, string[]> = {
  "super-admin": initialGroups.flatMap((group) => group.permissions.map((permission) => permission.id)),
  "security-admin": [
    "dashboard.view", "dashboard.export", "employees.view", "employees.create",
    "employees.update", "visitors.view", "visitors.create", "visitors.approve",
    "gates.view", "gates.control", "gates.logs", "roles.view", "roles.manage",
    "permissions.assign",
  ],
  "site-manager": [
    "dashboard.view", "employees.view", "employees.update", "visitors.view",
    "visitors.create", "visitors.approve", "gates.view", "gates.logs",
  ],
  "security-guard": [
    "dashboard.view", "visitors.view", "visitors.create", "gates.view", "gates.logs",
  ],
  receptionist: ["dashboard.view", "visitors.view", "visitors.create", "visitors.approve"],
};

const initialModules: Module[] = [
  {
    id: "application-root",
    name: "Application",
    code: "APP",
    description: "Top-level container for application modules.",
    active: true,
  },
  ...initialGroups.map((group) => ({
    id: group.id,
    name: group.name,
    code: group.id.toUpperCase().replaceAll("-", "_"),
    description: group.description,
    active: true,
    parentId: "application-root",
  })),
];

const initialDelegations: Delegation[] = [
  { id: "delegation-1", from: "Super Admin", to: "Security Admin", capabilities: "Create and manage site roles", active: true },
  { id: "delegation-2", from: "Security Admin", to: "Site Manager", capabilities: "Assign approved operational roles", active: true },
  { id: "delegation-3", from: "Site Manager", to: "Security Guard", capabilities: "Assign gate and visitor access", active: true },
];

const initialGrants: PermissionGrant[] = [
  { id: "grant-1", role: "Site Manager", permission: "gates.control", scope: "North campus" },
  { id: "grant-2", role: "Security Guard", permission: "visitors.approve", scope: "Building A" },
];

const initialInheritance: Inheritance[] = [
  { id: "inheritance-1", parent: "Security Guard", child: "Receptionist" },
  { id: "inheritance-2", parent: "Site Manager", child: "Security Guard" },
];

const roleTabs: { id: RoleTab; label: string; icon: LucideIcon }[] = [
  { id: "overview", label: "Overview", icon: Activity },
  { id: "permissions", label: "Permissions", icon: KeyRound },
  { id: "members", label: "Members", icon: UsersRound },
];

const workspaceTabs: { id: WorkspaceTab; page: RbacPage; path: string; label: string; icon: LucideIcon }[] = [
  { id: "dashboard", page: "dashboard", path: "/role-permission-management", label: "RBAC dashboard", icon: Activity },
  { id: "roles", page: "roles", path: "/role-permission-management/role-management", label: "Role management", icon: ShieldCheck },
  { id: "catalog", page: "permissions", path: "/role-permission-management/permission-management", label: "Permission management", icon: KeyRound },
  { id: "modules", page: "modules", path: "/role-permission-management/module-management", label: "Module management", icon: Layers3 },
  { id: "roles", page: "assignments", path: "/role-permission-management/role-permission-assignment", label: "Role assignments", icon: SlidersHorizontal },
  { id: "governance", page: "delegations", path: "/role-permission-management/delegation-permission-grants", label: "Delegations & grants", icon: GitBranch },
  { id: "insights", page: "insights", path: "/role-permission-management/role-relationships-access-insights", label: "Relationships & insights", icon: Activity },
];

const workspaceTabByPage: Record<RbacPage, WorkspaceTab> = {
  dashboard: "dashboard",
  roles: "roles",
  permissions: "catalog",
  modules: "modules",
  assignments: "roles",
  delegations: "governance",
  insights: "insights",
};

const pageHeadings: Record<RbacPage, { title: string; description: string }> = {
  dashboard: {
    title: "RBAC dashboard",
    description: "Monitor roles, permissions, modules, and access-control health across your organization.",
  },
  roles: {
    title: "Role management",
    description: "Create and maintain role profiles, review assigned users, and understand role usage.",
  },
  permissions: {
    title: "Permission management",
    description: "Manage available permissions by module and review which roles use each capability.",
  },
  modules: {
    title: "Module management",
    description: "Organize application modules, manage their status, and review module-specific permissions.",
  },
  assignments: {
    title: "Role permission assignment",
    description: "Assign direct permissions to roles and review effective access before saving changes.",
  },
  delegations: {
    title: "Delegation & permission grants",
    description: "Configure controlled role delegation and scoped permission grants.",
  },
  insights: {
    title: "Role relationships & access insights",
    description: "Review inheritance paths, permission coverage, and access dependencies.",
  },
};

function StatusBadge({ active, children }: { active: boolean; children?: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${active ? "bg-green-50 text-green-700 dark:bg-green-500/10 dark:text-green-400" : "bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-gray-300"}`}>
      <span className={`size-1.5 rounded-full ${active ? "bg-green-500" : "bg-gray-400"}`} />
      {children ?? (active ? "Active" : "Inactive")}
    </span>
  );
}

function MetricCard({
  label,
  value,
  note,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string | number;
  note: string;
  icon: LucideIcon;
  tone: string;
}) {
  return (
    <article className="rounded-2xl border border-gray-200 bg-white p-4 shadow-theme-xs sm:p-5 dark:border-gray-800 dark:bg-white/3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-gray-500 dark:text-gray-400">{label}</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-gray-900 dark:text-white">{value}</p>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{note}</p>
        </div>
        <span className={`inline-flex size-10 shrink-0 items-center justify-center rounded-xl ${tone}`}>
          <Icon className="size-5" aria-hidden="true" />
        </span>
      </div>
    </article>
  );
}

function SectionHeading({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 border-b border-gray-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5 dark:border-gray-800">
      <div>
        <h2 className="text-sm font-semibold text-gray-900 dark:text-white">{title}</h2>
        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{description}</p>
      </div>
      {action}
    </div>
  );
}

export default function RolePermissionManagement({
  activePage = "dashboard",
}: {
  activePage?: RbacPage;
}) {
  const router = useRouter();
  const [roles, setRoles] = useState(initialRoles);
  const [groups, setGroups] = useState(initialGroups);
  const [modules, setModules] = useState(initialModules);
  const [delegations, setDelegations] = useState(initialDelegations);
  const [grants, setGrants] = useState(initialGrants);
  const [inheritance, setInheritance] = useState(initialInheritance);
  const [rolePermissions, setRolePermissions] = useState(initialAssignments);
  const [savedPermissions, setSavedPermissions] = useState(initialAssignments);
  const workspaceTab = workspaceTabByPage[activePage];
  const [roleTab, setRoleTab] = useState<RoleTab>(
    activePage === "assignments" ? "permissions" : "overview",
  );
  const [selectedRoleId, setSelectedRoleId] = useState("security-admin");
  const [roleSearch, setRoleSearch] = useState("");
  const [catalogSearch, setCatalogSearch] = useState("");
  const [matrixSearch, setMatrixSearch] = useState("");
  const [showEffective, setShowEffective] = useState(false);
  const [createType, setCreateType] = useState<CreateType | null>(null);
  const [notice, setNotice] = useState("");

  const allPermissions = useMemo(
    () => groups.flatMap((group) => group.permissions),
    [groups],
  );
  const selectedRole = roles.find((role) => role.id === selectedRoleId) ?? roles[0];
  const inheritedFromRole = selectedRole
    ? inheritance.find((relationship) => relationship.child === selectedRole.name)?.parent
    : undefined;
  const assignedPermissions = rolePermissions[selectedRole?.id] ?? [];
  const savedForRole = savedPermissions[selectedRole?.id] ?? [];
  const hasUnsavedChanges =
    JSON.stringify([...assignedPermissions].sort()) !==
    JSON.stringify([...savedForRole].sort());
  const roleMembers = useMemo(() => {
    const names: Record<string, string[]> = {
      "super-admin": ["Olivia Rhye", "Lana Steiner", "Demi Wilkinson"],
      "security-admin": ["Phoenix Baker", "Lana Steiner", "Candice Wu", "Drew Cano"],
      "site-manager": ["Olivia Rhye", "Phoenix Baker", "Demi Wilkinson", "Natali Craig"],
      "security-guard": ["Drew Cano", "Candice Wu", "Natali Craig", "Orlando Diggs"],
      receptionist: ["Lana Steiner", "Andi Lane", "Kate Morrison"],
    };
    return names[selectedRole?.id] ?? [];
  }, [selectedRole?.id]);

  const filteredRoles = roles.filter((role) =>
    `${role.name} ${role.description}`.toLowerCase().includes(roleSearch.toLowerCase()),
  );
  const visibleGroups = groups
    .map((group) => ({
      ...group,
      permissions: group.permissions.filter((permission) =>
        `${permission.name} ${permission.id} ${permission.description}`
          .toLowerCase()
          .includes((activePage === "insights" ? matrixSearch : catalogSearch).toLowerCase()),
      ),
    }))
    .filter((group) => group.permissions.length > 0);

  function togglePermission(id: string) {
    if (!selectedRole) return;
    setRolePermissions((current) => {
      const currentIds = current[selectedRole.id] ?? [];
      return {
        ...current,
        [selectedRole.id]: currentIds.includes(id)
          ? currentIds.filter((permissionId) => permissionId !== id)
          : [...currentIds, id],
      };
    });
    setNotice("");
  }

  function saveRolePermissions() {
    if (!selectedRole) return;
    setSavedPermissions((current) => ({
      ...current,
      [selectedRole.id]: [...assignedPermissions],
    }));
    setNotice(`Permission changes for ${selectedRole.name} are saved in this preview.`);
  }

  function resetRolePermissions() {
    if (!selectedRole) return;
    setRolePermissions((current) => ({
      ...current,
      [selectedRole.id]: [...savedForRole],
    }));
    setNotice("");
  }

  function togglePermissionStatus(groupId: string, permissionId: string) {
    setGroups((current) =>
      current.map((group) =>
        group.id === groupId
          ? {
              ...group,
              permissions: group.permissions.map((permission) =>
                permission.id === permissionId
                  ? { ...permission, active: !permission.active }
                  : permission,
              ),
            }
          : group,
      ),
    );
  }

  function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!createType) return;
    const formData = new FormData(event.currentTarget);
    const name = String(formData.get("name") ?? "").trim();
    const description = String(formData.get("description") ?? "").trim();
    const id = `${createType}-${Date.now()}`;

    if (createType === "role") {
      const newRole: Role = {
        id,
        name,
        description,
        members: 0,
        active: true,
        system: false,
        color: "bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300",
        updated: "Just now",
      };
      setRoles((current) => [...current, newRole]);
      setRolePermissions((current) => ({ ...current, [id]: [] }));
      setSavedPermissions((current) => ({ ...current, [id]: [] }));
      setSelectedRoleId(id);
      router.push("/role-permission-management/role-permission-assignment");
      setRoleTab("permissions");
    } else if (createType === "edit-role" && selectedRole) {
      setRoles((current) =>
        current.map((role) =>
          role.id === selectedRole.id
            ? { ...role, name, description, updated: "Just now" }
            : role,
        ),
      );
    } else if (createType === "delete-role" && selectedRole && !selectedRole.system) {
      const remainingRoles = roles.filter((role) => role.id !== selectedRole.id);
      setRoles(remainingRoles);
      setSelectedRoleId(remainingRoles[0]?.id ?? "");
    } else if (createType === "module") {
      const newModule: Module = {
        id,
        name,
        code: String(formData.get("code") ?? "").trim().toUpperCase(),
        description,
        active: true,
        parentId: String(formData.get("parentId") ?? "") || undefined,
      };
      setModules((current) => [...current, newModule]);
      setGroups((current) => [...current, { id, name, description, permissions: [] }]);
    } else if (createType === "permission") {
      const groupId = String(formData.get("moduleId") ?? "");
      const permission: Permission = {
        id: String(formData.get("code") ?? "").trim(),
        name,
        description,
        active: true,
      };
      setGroups((current) =>
        current.map((group) =>
          group.id === groupId
            ? { ...group, permissions: [...group.permissions, permission] }
            : group,
        ),
      );
    } else if (createType === "delegation") {
      setDelegations((current) => [
        ...current,
        {
          id,
          from: String(formData.get("from") ?? ""),
          to: String(formData.get("to") ?? ""),
          capabilities: String(formData.get("capabilities") ?? "").trim(),
          active: true,
        },
      ]);
    } else if (createType === "grant") {
      setGrants((current) => [
        ...current,
        {
          id,
          role: String(formData.get("role") ?? ""),
          permission: String(formData.get("permission") ?? ""),
          scope: String(formData.get("scope") ?? "").trim(),
        },
      ]);
    } else if (createType === "inheritance") {
      setInheritance((current) => [
        ...current,
        {
          id,
          parent: String(formData.get("parent") ?? ""),
          child: String(formData.get("child") ?? ""),
        },
      ]);
    }

    setCreateType(null);
    setNotice("Added to this preview. Connect your API to persist changes.");
  }

  const openCreateDialog = (type: CreateType) => setCreateType(type);
  const closeNotice = () => setNotice("");
  const activePermissions = allPermissions.filter((permission) => permission.active).length;
  const totalMembers = roles.reduce((total, role) => total + role.members, 0);

  const dialogTitle: Record<CreateType, string> = {
    role: "Create role",
    "edit-role": "Edit role",
    "delete-role": "Delete role",
    module: "Create module",
    permission: "Create permission",
    delegation: "Create delegation rule",
    grant: "Grant a permission",
    inheritance: "Add role inheritance",
  };
  const heading = pageHeadings[activePage];
  const primaryAction: { type: CreateType; label: string } | null =
    activePage === "roles" || activePage === "assignments" || activePage === "dashboard"
      ? { type: "role", label: "Create role" }
      : null;

  return (
    <main className="mx-auto max-w-[1600px] space-y-6 text-gray-800 dark:text-white/90">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
            <span>Access control</span>
            <ChevronRight className="size-3.5" aria-hidden="true" />
            <span className="font-medium text-gray-700 dark:text-gray-300">{heading.title}</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-white sm:text-3xl">
            {heading.title}
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-gray-500 dark:text-gray-400">
            {heading.description}
          </p>
        </div>
        {primaryAction && (
          <button
            type="button"
            onClick={() => openCreateDialog(primaryAction.type)}
            className="inline-flex h-10 items-center justify-center gap-2 self-start rounded-lg bg-brand-500 px-4 text-sm font-medium text-white shadow-theme-xs transition hover:bg-brand-600 sm:self-auto"
          >
            <Plus className="size-4" aria-hidden="true" />
            {primaryAction.label}
          </button>
        )}
      </header>

      {activePage === "dashboard" && (
        <section aria-label="Role and permission summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Total roles" value={roles.length} note={`${roles.filter((role) => role.active).length} active roles`} icon={ShieldCheck} tone="bg-brand-50 text-brand-600 dark:bg-brand-500/12 dark:text-brand-300" />
        <MetricCard label="Active permissions" value={activePermissions} note={`Across ${modules.length} modules`} icon={KeyRound} tone="bg-sky-50 text-sky-600 dark:bg-sky-500/12 dark:text-sky-300" />
        <MetricCard label="Assigned members" value={totalMembers} note="Across all active roles" icon={UsersRound} tone="bg-violet-50 text-violet-600 dark:bg-violet-500/12 dark:text-violet-300" />
        <MetricCard label="Governance rules" value={delegations.length + inheritance.length + grants.length} note={`${delegations.length} delegations · ${inheritance.length} inheritance`} icon={GitBranch} tone="bg-amber-50 text-amber-600 dark:bg-amber-500/12 dark:text-amber-300" />
        </section>
      )}

      <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-theme-xs dark:border-gray-800 dark:bg-white/3">
        <div className="overflow-x-auto border-b border-gray-100 px-3 dark:border-gray-800 sm:px-5">
          <div className="flex min-w-max gap-5">
            {workspaceTabs.map(({ page, path, label, icon: Icon }) => (
              <Link
                href={path}
                key={page}
                aria-current={activePage === page ? "page" : undefined}
                className={`inline-flex items-center gap-2 border-b-2 px-1 py-4 text-sm font-medium transition ${
                  activePage === page
                    ? "border-brand-500 text-brand-600 dark:text-brand-300"
                    : "border-transparent text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
                }`}
              >
                <Icon className="size-4" aria-hidden="true" />
                {label}
              </Link>
            ))}
          </div>
        </div>

        {workspaceTab === "dashboard" && (
          <section className="space-y-5 p-4 sm:p-5">
            <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
              <article className="rounded-xl border border-gray-200 p-4 sm:p-5 dark:border-gray-800">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-sm font-semibold text-gray-900 dark:text-white">Access-control overview</h2>
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">Current role and permission coverage across your workspace.</p>
                  </div>
                  <span className="inline-flex size-9 items-center justify-center rounded-xl bg-green-50 text-green-600 dark:bg-green-500/10 dark:text-green-300"><Activity className="size-4" /></span>
                </div>
                <div className="mt-5 grid gap-3 sm:grid-cols-3">
                  {[
                    { label: "Active roles", count: roles.filter((role) => role.active).length, total: roles.length },
                    { label: "Active permissions", count: activePermissions, total: allPermissions.length },
                    { label: "Active modules", count: modules.filter((module) => module.active).length, total: modules.length },
                  ].map((item) => (
                    <div key={item.label} className="rounded-lg bg-gray-50 p-3 dark:bg-white/[0.03]">
                      <p className="text-xs text-gray-500 dark:text-gray-400">{item.label}</p>
                      <p className="mt-2 text-xl font-semibold text-gray-900 dark:text-white">{item.count}<span className="ml-1 text-xs font-normal text-gray-400">/ {item.total}</span></p>
                      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-gray-200 dark:bg-white/10"><div className="h-full rounded-full bg-brand-500" style={{ width: `${item.total ? item.count / item.total * 100 : 0}%` }} /></div>
                    </div>
                  ))}
                </div>
              </article>
              <article className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 sm:p-5 dark:border-amber-500/20 dark:bg-amber-500/5">
                <div className="flex items-center gap-2"><CircleHelp className="size-4 text-amber-700 dark:text-amber-300" /><h2 className="text-sm font-semibold text-amber-900 dark:text-amber-200">Access review</h2></div>
                <p className="mt-2 text-xs leading-5 text-amber-800 dark:text-amber-200">Review inherited and scoped access regularly to catch unexpected permission paths before they affect users.</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link href="/role-permission-management/role-relationships-access-insights" className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-2.5 text-xs font-medium text-amber-800 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-transparent dark:text-amber-200"><Activity className="size-3.5" />Review insights</Link>
                  <Link href="/role-permission-management/delegation-permission-grants" className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-amber-800 hover:bg-amber-100 dark:text-amber-200 dark:hover:bg-amber-500/10">Manage rules <ArrowRight className="size-3.5" /></Link>
                </div>
              </article>
            </div>
            <div className="grid gap-4 xl:grid-cols-2">
              <section className="overflow-hidden rounded-xl border border-gray-200 dark:border-gray-800">
                <SectionHeading title="Role distribution" description="Member assignments across active role profiles." action={<Link href="/role-permission-management/role-management" className="text-xs font-medium text-brand-600 hover:text-brand-700 dark:text-brand-300">View roles <ArrowRight className="ml-1 inline size-3.5" /></Link>} />
                <div className="space-y-3 p-4">
                  {roles.slice(0, 4).map((role) => <div key={role.id}><div className="mb-1.5 flex justify-between text-xs"><span className="text-gray-700 dark:text-gray-300">{role.name}</span><span className="text-gray-500 dark:text-gray-400">{role.members} members</span></div><div className="h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-white/10"><div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.min(100, role.members / Math.max(1, totalMembers) * 100 * 4)}%` }} /></div></div>)}
                </div>
              </section>
              <section className="overflow-hidden rounded-xl border border-gray-200 dark:border-gray-800">
                <SectionHeading title="Quick access" description="Jump to a common access-management task." />
                <div className="grid gap-2 p-4 sm:grid-cols-2">
                  {workspaceTabs.slice(1).map(({ page, path, label, icon: Icon }) => <Link key={page} href={path} className="flex items-center gap-3 rounded-lg border border-gray-100 p-3 transition hover:border-brand-200 hover:bg-brand-50/50 dark:border-gray-800 dark:hover:border-brand-500/30 dark:hover:bg-brand-500/5"><span className="inline-flex size-8 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-300"><Icon className="size-4" /></span><span className="min-w-0 flex-1 truncate text-xs font-medium text-gray-700 dark:text-gray-200">{label}</span><ChevronRight className="size-4 text-gray-400" /></Link>)}
                </div>
              </section>
            </div>
          </section>
        )}

        {workspaceTab === "modules" && (
          <section>
            <SectionHeading
              title="Application module tree"
              description="Manage module metadata and availability. Each module groups related permission capabilities."
              action={<button type="button" onClick={() => openCreateDialog("module")} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-500 px-3 text-xs font-medium text-white hover:bg-brand-600"><Plus className="size-3.5" />Create module</button>}
            />
            <div className="border-b border-gray-100 bg-gray-50/60 px-4 py-3 text-xs text-gray-500 sm:px-5 dark:border-gray-800 dark:bg-white/[0.02] dark:text-gray-400">
              <span className="inline-flex items-center gap-2"><Layers3 className="size-4 text-brand-500" />Application modules</span>
              <span className="ml-2">· {modules.length} modules · {modules.filter((module) => module.active).length} active</span>
            </div>
            <div className="space-y-3 p-4 sm:p-5">
              {modules.map((module) => {
                const group = groups.find((item) => item.id === module.id);
                const permissionCount = group?.permissions.length ?? 0;
                return (
                  <article key={module.id} className={`overflow-hidden rounded-xl border border-gray-200 dark:border-gray-800 ${module.parentId ? "sm:ml-5 sm:border-l-2 sm:border-l-brand-100 dark:sm:border-l-brand-500/30" : ""}`}>
                    <div className="flex items-start gap-3 p-4">
                      <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-300"><Layers3 className="size-5" /></span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-semibold text-gray-900 dark:text-white">{module.name}</h3><StatusBadge active={module.active} /></div>
                        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{module.description}</p>
                        <p className="mt-2 font-mono text-[10px] text-gray-400">{module.code}</p>
                        <p className="mt-1 text-[10px] text-gray-500 dark:text-gray-400">{module.parentId ? `Child of ${modules.find((parent) => parent.id === module.parentId)?.name ?? "module"}` : "Top-level module"}</p>
                      </div>
                      <button type="button" onClick={() => setModules((current) => current.map((item) => item.id === module.id ? { ...item, active: !item.active } : item))} className="shrink-0 rounded-lg border border-gray-200 px-2.5 py-1.5 text-[11px] font-medium text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-white/5">{module.active ? "Deactivate" : "Activate"}</button>
                    </div>
                    <div className="flex items-center justify-between border-t border-gray-100 bg-gray-50/50 px-4 py-3 text-xs dark:border-gray-800 dark:bg-white/[0.02]">
                      <span className="text-gray-500 dark:text-gray-400">{permissionCount} permission{permissionCount === 1 ? "" : "s"} · level {module.parentId ? 2 : 1}</span>
                      <Link href="/role-permission-management/permission-management" className="inline-flex items-center gap-1 font-medium text-brand-600 hover:text-brand-700 dark:text-brand-300">Manage permissions <ArrowRight className="size-3.5" /></Link>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {workspaceTab === "roles" && (
          <div className="grid min-h-[660px] xl:grid-cols-[280px_minmax(0,1fr)]">
            <aside className="border-b border-gray-100 xl:border-r xl:border-b-0 dark:border-gray-800">
              <div className="flex items-center justify-between px-4 pb-3 pt-5">
                <div>
                  <h2 className="text-sm font-semibold text-gray-900 dark:text-white">Roles</h2>
                  <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">{roles.length} role profiles</p>
                </div>
                <button
                  type="button"
                  aria-label="Create role"
                  onClick={() => openCreateDialog("role")}
                  className="inline-flex size-8 items-center justify-center rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-white/5"
                >
                  <Plus className="size-4" aria-hidden="true" />
                </button>
              </div>
              <label className="relative mx-4 mb-3 block">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-gray-400" aria-hidden="true" />
                <input
                  value={roleSearch}
                  onChange={(event) => setRoleSearch(event.target.value)}
                  placeholder="Search roles..."
                  aria-label="Search roles"
                  className="h-10 w-full rounded-lg border border-gray-200 bg-white pl-9 pr-3 text-sm text-gray-800 outline-none placeholder:text-gray-400 focus:border-brand-300 focus:ring-2 focus:ring-brand-500/10 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
                />
              </label>
              <div className="space-y-1 px-2 pb-4">
                {filteredRoles.map((role) => (
                  <button
                    type="button"
                    key={role.id}
                    onClick={() => {
                      setSelectedRoleId(role.id);
                      setNotice("");
                    }}
                    className={`w-full rounded-xl p-3 text-left transition ${
                      selectedRole?.id === role.id
                        ? "bg-brand-50 ring-1 ring-brand-100 dark:bg-brand-500/10 dark:ring-brand-500/20"
                        : "hover:bg-gray-50 dark:hover:bg-white/5"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <span className={`inline-flex size-9 shrink-0 items-center justify-center rounded-xl ${role.color}`}>
                        <Shield className="size-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-semibold text-gray-800 dark:text-gray-100">{role.name}</span>
                          {selectedRole?.id === role.id && <ChevronRight className="size-4 shrink-0 text-brand-500" aria-hidden="true" />}
                        </span>
                        <span className="mt-1 block truncate text-xs text-gray-500 dark:text-gray-400">{role.members} members · {role.system ? "System" : "Custom"}</span>
                      </span>
                    </div>
                  </button>
                ))}
                {filteredRoles.length === 0 && (
                  <p className="px-3 py-8 text-center text-sm text-gray-500 dark:text-gray-400">No matching roles.</p>
                )}
              </div>
              <div className="mx-4 mb-4 rounded-xl border border-brand-100 bg-brand-50/70 p-3 dark:border-brand-500/20 dark:bg-brand-500/5">
                <div className="flex items-start gap-2">
                  <CircleHelp className="mt-0.5 size-4 shrink-0 text-brand-600 dark:text-brand-300" aria-hidden="true" />
                  <p className="text-xs leading-5 text-gray-600 dark:text-gray-300">
                    System roles are protected. Create a custom role to tailor access for your team.
                  </p>
                </div>
              </div>
            </aside>

            {selectedRole ? (
              <section className="min-w-0">
                <div className="flex flex-col gap-4 border-b border-gray-100 p-4 sm:flex-row sm:items-start sm:justify-between sm:p-5 dark:border-gray-800">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className={`inline-flex size-12 shrink-0 items-center justify-center rounded-2xl ${selectedRole.color}`}>
                      <ShieldCheck className="size-6" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-semibold text-gray-900 dark:text-white">{selectedRole.name}</h2>
                        <StatusBadge active={selectedRole.active} />
                        {selectedRole.system && <span className="rounded-full bg-gray-100 px-2.5 py-1 text-[11px] font-medium text-gray-600 dark:bg-white/10 dark:text-gray-300">System role</span>}
                      </div>
                      <p className="mt-1 max-w-2xl text-sm text-gray-500 dark:text-gray-400">{selectedRole.description}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500 dark:text-gray-400">
                        <span className="inline-flex items-center gap-1.5"><UsersRound className="size-3.5" aria-hidden="true" />{selectedRole.members} members</span>
                        <span>Updated {selectedRole.updated}</span>
                        <span>{assignedPermissions.length} direct permissions</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 self-start">
                    {!selectedRole.system && (
                      <>
                        <button type="button" onClick={() => openCreateDialog("edit-role")} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-gray-200 px-3 text-xs font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-white/5"><SlidersHorizontal className="size-3.5" />Edit</button>
                        <button type="button" onClick={() => openCreateDialog("delete-role")} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-red-200 px-3 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-500/20 dark:text-red-300 dark:hover:bg-red-500/10"><Trash2 className="size-3.5" />Delete</button>
                      </>
                    )}
                    <button
                      type="button"
                      disabled={selectedRole.system}
                      onClick={() => setRoles((current) => current.map((role) => role.id === selectedRole.id ? { ...role, active: !role.active } : role))}
                      className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-gray-200 px-3 text-xs font-medium text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-white/5"
                    >
                      <SlidersHorizontal className="size-3.5" aria-hidden="true" />
                      {selectedRole.active ? "Deactivate role" : "Activate role"}
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto border-b border-gray-100 px-4 dark:border-gray-800 sm:px-5">
                  <div className="flex min-w-max gap-5">
                    {roleTabs.map(({ id, label, icon: Icon }) => (
                      <button
                        type="button"
                        key={id}
                        onClick={() => setRoleTab(id)}
                        className={`inline-flex items-center gap-2 border-b-2 px-1 py-3 text-xs font-medium transition ${
                          roleTab === id
                            ? "border-brand-500 text-brand-600 dark:text-brand-300"
                            : "border-transparent text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
                        }`}
                      >
                        <Icon className="size-3.5" aria-hidden="true" />
                        {label}
                        {id === "permissions" && <span className="rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] dark:bg-white/10">{assignedPermissions.length}</span>}
                        {id === "members" && <span className="rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] dark:bg-white/10">{selectedRole.members}</span>}
                      </button>
                    ))}
                  </div>
                </div>

                {roleTab === "permissions" && (
                  <div>
                    <div className="flex flex-col gap-3 border-b border-gray-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5 dark:border-gray-800">
                      <div>
                        <h3 className="text-sm font-semibold text-gray-900 dark:text-white">Permission assignments</h3>
                        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">Choose the actions this role can perform across each module.</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex h-9 items-center gap-2 rounded-lg border border-gray-200 px-3 text-xs text-gray-600 dark:border-gray-700 dark:text-gray-300">
                          <input
                            type="checkbox"
                            checked={showEffective}
                            onChange={(event) => setShowEffective(event.target.checked)}
                            className="size-3.5 rounded border-gray-300 text-brand-500 focus:ring-brand-500"
                          />
                          Effective access
                        </label>
                        <button
                          type="button"
                          onClick={resetRolePermissions}
                          disabled={!hasUnsavedChanges}
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-gray-200 px-3 text-xs font-medium text-gray-600 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-white/5"
                        >
                          <ArrowDownUp className="size-3.5" aria-hidden="true" />
                          Reset
                        </button>
                        <button
                          type="button"
                          onClick={saveRolePermissions}
                          disabled={!hasUnsavedChanges}
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-500 px-3 text-xs font-medium text-white transition hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Check className="size-3.5" aria-hidden="true" />
                          Save changes
                        </button>
                      </div>
                    </div>
                    {notice && workspaceTab === "roles" && (
                      <div role="status" className="mx-4 mt-4 flex items-center justify-between gap-3 rounded-lg bg-green-50 px-3 py-2 text-xs text-green-700 sm:mx-5 dark:bg-green-500/10 dark:text-green-300">
                        {notice}
                        <button type="button" onClick={closeNotice} aria-label="Dismiss message"><X className="size-4" /></button>
                      </div>
                    )}
                    {showEffective && inheritedFromRole && (
                      <div className="mx-4 mt-4 flex items-start gap-2 rounded-lg border border-sky-100 bg-sky-50/70 p-3 text-xs text-sky-800 sm:mx-5 dark:border-sky-500/20 dark:bg-sky-500/5 dark:text-sky-200">
                        <GitBranch className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                        Effective access includes inherited permissions from {inheritedFromRole}. Inherited permissions are read-only here.
                      </div>
                    )}
                    <div className="space-y-4 p-4 sm:p-5">
                      {groups.map((group) => {
                        const inheritedRole = inheritedFromRole
                          ? roles.find((role) => role.name === inheritedFromRole)
                          : undefined;
                        const inheritedIds = showEffective && inheritedRole
                          ? rolePermissions[inheritedRole.id] ?? []
                          : [];
                        const directCount = group.permissions.filter((permission) => assignedPermissions.includes(permission.id)).length;
                        return (
                          <section key={group.id} className="overflow-hidden rounded-xl border border-gray-200 dark:border-gray-800">
                            <div className="flex items-center justify-between gap-3 bg-gray-50/80 px-4 py-3 dark:bg-white/[0.025]">
                              <div className="flex min-w-0 items-center gap-2.5">
                                <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-white text-brand-600 shadow-theme-xs dark:bg-white/5 dark:text-brand-300">
                                  <Layers3 className="size-4" aria-hidden="true" />
                                </span>
                                <div className="min-w-0">
                                  <h4 className="truncate text-xs font-semibold text-gray-800 dark:text-gray-100">{group.name}</h4>
                                  <p className="mt-0.5 truncate text-[11px] text-gray-500 dark:text-gray-400">{group.description}</p>
                                </div>
                              </div>
                              <span className="shrink-0 rounded-full bg-white px-2 py-1 text-[10px] font-medium text-gray-500 dark:bg-white/5 dark:text-gray-400">
                                {directCount}/{group.permissions.length} enabled
                              </span>
                            </div>
                            <div className="divide-y divide-gray-100 dark:divide-gray-800">
                              {group.permissions.map((permission) => {
                                const isDirect = assignedPermissions.includes(permission.id);
                                const isInherited = inheritedIds.includes(permission.id) && !isDirect;
                                const isChecked = isDirect || isInherited;
                                return (
                                  <label key={permission.id} className={`flex items-center gap-3 px-4 py-3 transition ${permission.active ? "hover:bg-gray-50/70 dark:hover:bg-white/[0.02]" : "opacity-55"}`}>
                                    <input
                                      type="checkbox"
                                      checked={isChecked}
                                      disabled={!permission.active || isInherited}
                                      onChange={() => togglePermission(permission.id)}
                                      className="size-4 shrink-0 rounded border-gray-300 text-brand-500 focus:ring-brand-500 disabled:cursor-not-allowed"
                                    />
                                    <span className="min-w-0 flex-1">
                                      <span className="flex flex-wrap items-center gap-2">
                                        <span className="text-xs font-medium text-gray-800 dark:text-gray-100">{permission.name}</span>
                                        {isInherited && <span className="rounded-full bg-sky-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-700 dark:bg-sky-500/10 dark:text-sky-300">Inherited</span>}
                                        {!permission.active && <span className="rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] text-gray-500 dark:bg-white/10 dark:text-gray-400">Inactive</span>}
                                      </span>
                                      <span className="mt-0.5 block truncate text-[11px] text-gray-500 dark:text-gray-400">{permission.description}</span>
                                    </span>
                                    <code className="hidden shrink-0 text-[10px] text-gray-400 md:block">{permission.id}</code>
                                  </label>
                                );
                              })}
                            </div>
                          </section>
                        );
                      })}
                    </div>
                    <div className="flex flex-col gap-2 border-t border-gray-100 bg-gray-50/60 px-4 py-3 text-xs text-gray-500 sm:flex-row sm:items-center sm:justify-between sm:px-5 dark:border-gray-800 dark:bg-white/[0.02] dark:text-gray-400">
                      <span className="inline-flex items-center gap-1.5"><LockKeyhole className="size-3.5" aria-hidden="true" />Changes are shown locally and are not yet persisted.</span>
                      <span>{assignedPermissions.length} of {allPermissions.length} direct permissions selected</span>
                    </div>
                  </div>
                )}

                {roleTab === "overview" && (
                  <div className="space-y-5 p-4 sm:p-5">
                    <div className="grid gap-3 sm:grid-cols-3">
                      <MetricCard label="Direct permissions" value={assignedPermissions.length} note="Assigned to this role" icon={KeyRound} tone="bg-brand-50 text-brand-600 dark:bg-brand-500/12 dark:text-brand-300" />
                      <MetricCard label="Assigned members" value={selectedRole.members} note="Users with this role" icon={UsersRound} tone="bg-violet-50 text-violet-600 dark:bg-violet-500/12 dark:text-violet-300" />
                      <MetricCard label="Access status" value={selectedRole.active ? "Active" : "Inactive"} note={selectedRole.system ? "Protected system role" : "Custom role"} icon={BadgeCheck} tone="bg-green-50 text-green-600 dark:bg-green-500/12 dark:text-green-300" />
                    </div>
                    <section className="rounded-xl border border-gray-200 p-4 dark:border-gray-800">
                      <h3 className="text-sm font-semibold text-gray-900 dark:text-white">Role details</h3>
                      <dl className="mt-4 grid gap-4 sm:grid-cols-2">
                        <div><dt className="text-xs text-gray-500 dark:text-gray-400">Role type</dt><dd className="mt-1 text-sm font-medium">{selectedRole.system ? "System" : "Custom"}</dd></div>
                        <div><dt className="text-xs text-gray-500 dark:text-gray-400">Last updated</dt><dd className="mt-1 text-sm font-medium">{selectedRole.updated}</dd></div>
                        <div><dt className="text-xs text-gray-500 dark:text-gray-400">Inherited from</dt><dd className="mt-1 text-sm font-medium">{inheritedFromRole ?? "No parent role"}</dd></div>
                        <div><dt className="text-xs text-gray-500 dark:text-gray-400">Delegation rules</dt><dd className="mt-1 text-sm font-medium">{delegations.filter((rule) => rule.from === selectedRole.name || rule.to === selectedRole.name).length} related rules</dd></div>
                      </dl>
                    </section>
                    <section className="rounded-xl border border-gray-200 p-4 dark:border-gray-800">
                      <div className="flex items-center justify-between gap-3">
                        <div><h3 className="text-sm font-semibold text-gray-900 dark:text-white">Permission distribution</h3><p className="mt-1 text-xs text-gray-500 dark:text-gray-400">Direct access grouped by module</p></div>
                        <button type="button" onClick={() => setRoleTab("permissions")} className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700 dark:text-brand-300">Manage permissions <ArrowRight className="size-3.5" /></button>
                      </div>
                      <div className="mt-4 space-y-3">
                        {groups.map((group) => {
                          const count = group.permissions.filter((permission) => assignedPermissions.includes(permission.id)).length;
                          const percent = group.permissions.length ? (count / group.permissions.length) * 100 : 0;
                          return <div key={group.id}><div className="mb-1.5 flex justify-between text-xs"><span className="text-gray-700 dark:text-gray-300">{group.name}</span><span className="text-gray-500 dark:text-gray-400">{count}/{group.permissions.length}</span></div><div className="h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-white/10"><div className="h-full rounded-full bg-brand-500" style={{ width: `${percent}%` }} /></div></div>;
                        })}
                      </div>
                    </section>
                    <div className="flex items-start gap-2 rounded-xl border border-amber-100 bg-amber-50/70 p-3 text-xs leading-5 text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/5 dark:text-amber-200">
                      <Activity className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                      Permission changes may affect {selectedRole.members} assigned members. Review access impact before applying changes.
                    </div>
                  </div>
                )}

                {roleTab === "members" && (
                  <div>
                    <SectionHeading
                      title="Assigned members"
                      description={`${selectedRole.members} people currently have the ${selectedRole.name} role.`}
                      action={<button type="button" className="inline-flex h-9 items-center gap-2 rounded-lg border border-gray-200 px-3 text-xs font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-white/5"><UsersRound className="size-3.5" />Manage assignments</button>}
                    />
                    <div className="divide-y divide-gray-100 dark:divide-gray-800">
                      {roleMembers.map((name, index) => (
                        <div key={name} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                          <span className={`inline-flex size-9 items-center justify-center rounded-full text-xs font-semibold ${["bg-brand-50 text-brand-700", "bg-sky-50 text-sky-700", "bg-violet-50 text-violet-700", "bg-amber-50 text-amber-700"][index % 4]} dark:bg-white/10 dark:text-gray-200`}>
                            {name.split(" ").map((part) => part[0]).join("")}
                          </span>
                          <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-gray-800 dark:text-gray-100">{name}</p><p className="mt-0.5 truncate text-xs text-gray-500 dark:text-gray-400">{name.toLowerCase().replace(" ", ".")}@northstar.example</p></div>
                          <span className="hidden text-xs text-gray-500 sm:block">Member</span>
                          <button type="button" aria-label={`More actions for ${name}`} className="inline-flex size-8 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-white/10"><ChevronDown className="size-4" /></button>
                        </div>
                      ))}
                    </div>
                    <div className="border-t border-gray-100 px-4 py-3 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">Showing {roleMembers.length} example members from {selectedRole.members} assigned users.</div>
                  </div>
                )}
              </section>
            ) : (
              <div className="flex min-h-[400px] items-center justify-center p-8 text-sm text-gray-500">Create a role to get started.</div>
            )}
          </div>
        )}

        {workspaceTab === "insights" && (
          <section>
            <div className="grid gap-3 border-b border-gray-100 p-4 sm:grid-cols-3 sm:p-5 dark:border-gray-800">
              <MetricCard label="Roles with inheritance" value={new Set(inheritance.map((relationship) => relationship.child)).size} note="Roles receiving inherited access" icon={GitBranch} tone="bg-sky-50 text-sky-600 dark:bg-sky-500/12 dark:text-sky-300" />
              <MetricCard label="Delegation dependencies" value={delegations.length} note="Role-to-role relationships" icon={UsersRound} tone="bg-violet-50 text-violet-600 dark:bg-violet-500/12 dark:text-violet-300" />
              <MetricCard label="Scoped grants" value={grants.length} note="Permission exceptions to review" icon={FileKey2} tone="bg-amber-50 text-amber-600 dark:bg-amber-500/12 dark:text-amber-300" />
            </div>
            <div className="border-b border-gray-100 p-4 sm:p-5 dark:border-gray-800">
              <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
                <div><h2 className="text-sm font-semibold text-gray-900 dark:text-white">Inheritance relationships</h2><p className="mt-1 text-xs text-gray-500 dark:text-gray-400">Parent role permissions flow to the role that inherits.</p></div>
                <button type="button" onClick={() => openCreateDialog("inheritance")} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-gray-200 px-2.5 text-xs font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-white/5"><Plus className="size-3.5" />Add relationship</button>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {inheritance.map((relationship) => <div key={relationship.id} className="flex items-center gap-3 rounded-lg border border-gray-100 bg-gray-50/60 p-3 dark:border-gray-800 dark:bg-white/[0.02]"><span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-300"><GitBranch className="size-4" /></span><p className="min-w-0 flex-1 text-xs"><span className="font-semibold">{relationship.parent}</span><span className="mx-1.5 text-gray-400">inherits into</span><span className="font-semibold">{relationship.child}</span></p><button type="button" aria-label={`Remove inheritance from ${relationship.parent} to ${relationship.child}`} onClick={() => setInheritance((current) => current.filter((entry) => entry.id !== relationship.id))} className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10"><Trash2 className="size-3.5" /></button></div>)}
                {inheritance.length === 0 && <p className="text-xs text-gray-500">No inheritance relationships configured.</p>}
              </div>
            </div>
            <div className="border-b border-gray-100 bg-amber-50/50 px-4 py-3 text-xs leading-5 text-amber-800 sm:px-5 dark:border-gray-800 dark:bg-amber-500/5 dark:text-amber-200">
              Access impact review: {totalMembers} assigned members may be affected by changes to these roles. Confirm inherited paths and scoped exceptions before applying updates.
            </div>
            <SectionHeading
              title="Role-permission matrix"
              description="Compare direct or effective access across roles. Use this matrix to identify broad grants and permission gaps."
              action={
                <label className="relative block w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-gray-400" aria-hidden="true" />
                  <input value={matrixSearch} onChange={(event) => setMatrixSearch(event.target.value)} placeholder="Find a permission..." aria-label="Search matrix permissions" className="h-9 w-full rounded-lg border border-gray-200 bg-white pl-9 pr-3 text-xs outline-none placeholder:text-gray-400 focus:border-brand-300 dark:border-gray-700 dark:bg-gray-900" />
                </label>
              }
            />
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-4 py-3 sm:px-5 dark:border-gray-800">
              <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400"><span className="size-2 rounded-full bg-brand-500" />Assigned <span className="ml-2 size-2 rounded-full border border-gray-300 dark:border-gray-600" />Not assigned</div>
              <label className="inline-flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300"><input type="checkbox" checked={showEffective} onChange={(event) => setShowEffective(event.target.checked)} className="size-3.5 rounded border-gray-300 text-brand-500 focus:ring-brand-500" />Show effective access</label>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] border-collapse text-left">
                <thead className="bg-gray-50/80 text-[11px] uppercase tracking-wide text-gray-500 dark:bg-white/[0.025] dark:text-gray-400">
                  <tr><th className="sticky left-0 z-10 w-[260px] bg-gray-50/95 px-4 py-3 font-semibold dark:bg-gray-900">Permission</th>{roles.map((role) => <th key={role.id} className="min-w-[125px] px-3 py-3 text-center font-semibold">{role.name}</th>)}</tr>
                </thead>
                <tbody>
                  {visibleGroups.map((group) => (
                    <Fragment key={group.id}>
                      <tr key={`${group.id}-group`} className="border-y border-gray-100 bg-gray-50/40 dark:border-gray-800 dark:bg-white/[0.015]"><th colSpan={roles.length + 1} className="px-4 py-2 text-xs font-semibold text-gray-700 dark:text-gray-300">{group.name}</th></tr>
                      {group.permissions.map((permission) => (
                        <tr key={permission.id} className="border-b border-gray-100 dark:border-gray-800">
                          <th className="sticky left-0 bg-white px-4 py-3 font-normal dark:bg-gray-900"><span className="block text-xs font-medium text-gray-800 dark:text-gray-100">{permission.name}</span><code className="mt-1 block text-[10px] text-gray-400">{permission.id}</code></th>
                          {roles.map((role) => {
                            const isAssigned = (rolePermissions[role.id] ?? []).includes(permission.id);
                            const inheritedRoleName = inheritance.find((relationship) => relationship.child === role.name)?.parent;
                            const inherited = showEffective && inheritedRoleName
                              ? (rolePermissions[roles.find((candidate) => candidate.name === inheritedRoleName)?.id ?? ""] ?? []).includes(permission.id)
                              : false;
                            return <td key={role.id} className="px-3 py-3 text-center"><span title={isAssigned ? "Directly assigned" : inherited ? "Inherited" : "Not assigned"} className={`mx-auto inline-flex size-6 items-center justify-center rounded-full ${isAssigned ? "bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300" : inherited ? "bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300" : "text-gray-300 dark:text-gray-700"}`}>{isAssigned || inherited ? <Check className="size-3.5" aria-hidden="true" /> : <span className="size-1.5 rounded-full bg-current" />}</span></td>;
                          })}
                        </tr>
                      ))}
                    </Fragment>
                  ))}
                </tbody>
              </table>
              {visibleGroups.length === 0 && <p className="p-10 text-center text-sm text-gray-500 dark:text-gray-400">No permissions match your search.</p>}
            </div>
            <div className="border-t border-gray-100 px-4 py-3 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">Matrix is a read-only comparison. Edit role grants on the Role permission assignment page.</div>
          </section>
        )}

        {workspaceTab === "governance" && (
          <section className="space-y-5 p-4 sm:p-5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div><h2 className="text-base font-semibold text-gray-900 dark:text-white">Access governance</h2><p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Control role delegation, permission grants, and inherited access paths.</p></div>
              <button type="button" onClick={() => openCreateDialog("delegation")} className="inline-flex h-9 items-center justify-center gap-2 self-start rounded-lg bg-brand-500 px-3 text-xs font-medium text-white hover:bg-brand-600"><Plus className="size-3.5" />Add rule</button>
            </div>
            <div className="grid gap-4 xl:grid-cols-2">
              <section className="overflow-hidden rounded-xl border border-gray-200 dark:border-gray-800">
                <SectionHeading title="Role delegation" description="Define which roles can assign or manage other roles." action={<button type="button" onClick={() => openCreateDialog("delegation")} aria-label="Add delegation" className="inline-flex size-8 items-center justify-center rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-white/5"><Plus className="size-4" /></button>} />
                <div className="divide-y divide-gray-100 dark:divide-gray-800">
                  {delegations.map((rule) => <div key={rule.id} className="flex items-start gap-3 p-4"><span className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-300"><GitBranch className="size-4" /></span><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2 text-xs font-semibold"><span>{rule.from}</span><ArrowRight className="size-3.5 text-gray-400" /><span>{rule.to}</span><StatusBadge active={rule.active} /></div><p className="mt-1.5 text-xs text-gray-500 dark:text-gray-400">{rule.capabilities}</p></div><button type="button" aria-label={`Remove delegation from ${rule.from} to ${rule.to}`} onClick={() => setDelegations((current) => current.filter((entry) => entry.id !== rule.id))} className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10"><Trash2 className="size-4" /></button></div>)}
                  {delegations.length === 0 && <p className="p-6 text-center text-xs text-gray-500">No delegation rules yet.</p>}
                </div>
              </section>

              <section className="overflow-hidden rounded-xl border border-gray-200 dark:border-gray-800">
                <SectionHeading title="Permission grants" description="Scoped exceptions that extend a role's normal access." action={<button type="button" onClick={() => openCreateDialog("grant")} aria-label="Add permission grant" className="inline-flex size-8 items-center justify-center rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-white/5"><Plus className="size-4" /></button>} />
                <div className="divide-y divide-gray-100 dark:divide-gray-800">
                  {grants.map((grant) => <div key={grant.id} className="flex items-start gap-3 p-4"><span className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-300"><FileKey2 className="size-4" /></span><div className="min-w-0 flex-1"><p className="text-xs font-semibold text-gray-800 dark:text-gray-100">{grant.role}</p><p className="mt-1 break-all font-mono text-[11px] text-gray-500 dark:text-gray-400">{grant.permission}</p><p className="mt-1 text-[11px] text-gray-500 dark:text-gray-400">Scope: {grant.scope || "Organization-wide"}</p></div><button type="button" aria-label={`Remove ${grant.permission} grant`} onClick={() => setGrants((current) => current.filter((entry) => entry.id !== grant.id))} className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10"><Trash2 className="size-4" /></button></div>)}
                  {grants.length === 0 && <p className="p-6 text-center text-xs text-gray-500">No permission grants yet.</p>}
                </div>
                <div className="border-t border-gray-100 bg-amber-50/60 px-4 py-3 text-[11px] leading-5 text-amber-800 dark:border-gray-800 dark:bg-amber-500/5 dark:text-amber-200">Scoped grants should be reviewed regularly. Confirm the scope before authorizing an exception.</div>
              </section>

              {activePage !== "delegations" && <section className="overflow-hidden rounded-xl border border-gray-200 xl:col-span-2 dark:border-gray-800">
                <SectionHeading title="Role inheritance" description="Inherited permissions are included in effective access and shown as read-only in role assignments." action={<button type="button" onClick={() => openCreateDialog("inheritance")} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-gray-200 px-2.5 text-xs font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-white/5"><Plus className="size-3.5" />Add relationship</button>} />
                <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
                  {inheritance.map((relationship) => <div key={relationship.id} className="flex items-center gap-3 rounded-xl border border-gray-100 bg-gray-50/60 p-3 dark:border-gray-800 dark:bg-white/[0.02]"><span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-300"><GitBranch className="size-4" /></span><div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold">{relationship.parent}</p><p className="mt-1 flex items-center gap-1 text-[11px] text-gray-500 dark:text-gray-400">Inherited by <ArrowRight className="size-3" /> {relationship.child}</p></div><button type="button" aria-label={`Remove inheritance from ${relationship.parent} to ${relationship.child}`} onClick={() => setInheritance((current) => current.filter((entry) => entry.id !== relationship.id))} className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10"><Trash2 className="size-4" /></button></div>)}
                  {inheritance.length === 0 && <p className="p-4 text-xs text-gray-500">No inheritance relationships configured.</p>}
                </div>
                <div className="flex items-start gap-2 border-t border-gray-100 px-4 py-3 text-[11px] leading-5 text-gray-500 dark:border-gray-800 dark:text-gray-400"><CircleHelp className="mt-0.5 size-3.5 shrink-0" />Review inheritance paths for unintended privilege escalation and circular role relationships.</div>
              </section>}
            </div>
          </section>
        )}

        {workspaceTab === "catalog" && (
          <section>
            <SectionHeading
              title="Permission catalog"
              description="Browse permissions by module and manage the available access controls."
              action={
                <div className="flex flex-col gap-2 sm:flex-row">
                  <label className="relative block w-full sm:w-56">
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-gray-400" aria-hidden="true" />
                    <input value={catalogSearch} onChange={(event) => setCatalogSearch(event.target.value)} placeholder="Search permissions..." aria-label="Search catalog" className="h-9 w-full rounded-lg border border-gray-200 bg-white pl-9 pr-3 text-xs outline-none placeholder:text-gray-400 focus:border-brand-300 dark:border-gray-700 dark:bg-gray-900" />
                  </label>
                  <button type="button" onClick={() => openCreateDialog("permission")} className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-brand-500 px-3 text-xs font-medium text-white hover:bg-brand-600"><Plus className="size-3.5" />New permission</button>
                </div>
              }
            />
            {notice && workspaceTab === "catalog" && <div role="status" className="mx-4 mt-4 flex items-center justify-between gap-3 rounded-lg bg-green-50 px-3 py-2 text-xs text-green-700 sm:mx-5 dark:bg-green-500/10 dark:text-green-300">{notice}<button type="button" onClick={closeNotice} aria-label="Dismiss message"><X className="size-4" /></button></div>}
            <div className="grid gap-4 p-4 sm:p-5 xl:grid-cols-2">
              {groups.map((group) => {
                const moduleItem = modules.find((item) => item.id === group.id);
                return (
                  <article key={group.id} className="overflow-hidden rounded-xl border border-gray-200 dark:border-gray-800">
                    <div className="flex items-start gap-3 border-b border-gray-100 p-4 dark:border-gray-800">
                      <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-300"><Layers3 className="size-5" /></span>
                      <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-semibold text-gray-900 dark:text-white">{group.name}</h3>{moduleItem && <StatusBadge active={moduleItem.active} />}</div><p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{group.description}</p><p className="mt-1.5 font-mono text-[10px] text-gray-400">{moduleItem?.code ?? group.id}</p></div>
                      {moduleItem && <button type="button" onClick={() => setModules((current) => current.map((item) => item.id === moduleItem.id ? { ...item, active: !item.active } : item))} className="shrink-0 text-[11px] font-medium text-brand-600 hover:text-brand-700 dark:text-brand-300">{moduleItem.active ? "Deactivate" : "Activate"}</button>}
                    </div>
                    <div className="divide-y divide-gray-100 dark:divide-gray-800">
                      {group.permissions.filter((permission) => `${permission.name} ${permission.id} ${permission.description}`.toLowerCase().includes(catalogSearch.toLowerCase())).map((permission) => {
                        const roleCount = roles.filter((role) => (rolePermissions[role.id] ?? []).includes(permission.id)).length;
                        return (
                        <div key={permission.id} className="flex items-center gap-3 px-4 py-3">
                          <span className={`inline-flex size-7 shrink-0 items-center justify-center rounded-lg ${permission.active ? "bg-green-50 text-green-600 dark:bg-green-500/10 dark:text-green-300" : "bg-gray-100 text-gray-400 dark:bg-white/5"}`}>{permission.active ? <Check className="size-3.5" /> : <X className="size-3.5" />}</span>
                          <div className="min-w-0 flex-1"><p className="truncate text-xs font-medium text-gray-800 dark:text-gray-100">{permission.name}</p><p className="mt-0.5 truncate text-[11px] text-gray-500 dark:text-gray-400">{permission.description}</p><code className="mt-1 block truncate text-[10px] text-gray-400">{permission.id}</code><p className="mt-1 text-[10px] text-gray-500 dark:text-gray-400">Used by {roleCount} role{roleCount === 1 ? "" : "s"}</p></div>
                          <button type="button" onClick={() => togglePermissionStatus(group.id, permission.id)} className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold ${permission.active ? "bg-green-50 text-green-700 dark:bg-green-500/10 dark:text-green-300" : "bg-gray-100 text-gray-500 dark:bg-white/10 dark:text-gray-400"}`}>{permission.active ? "Active" : "Inactive"}</button>
                        </div>
                      )})}
                      {group.permissions.filter((permission) => `${permission.name} ${permission.id} ${permission.description}`.toLowerCase().includes(catalogSearch.toLowerCase())).length === 0 && <p className="p-4 text-center text-xs text-gray-500">No matching permissions in this module.</p>}
                    </div>
                    <div className="border-t border-gray-100 px-4 py-2.5 text-[11px] text-gray-500 dark:border-gray-800 dark:text-gray-400">{group.permissions.length} permission{group.permissions.length === 1 ? "" : "s"} · {group.permissions.filter((permission) => permission.active).length} active</div>
                  </article>
                );
              })}
            </div>
          </section>
        )}
      </section>

      {createType && (
        <div className="fixed inset-0 z-[100000] flex items-center justify-center overflow-y-auto bg-gray-950/50 p-4 backdrop-blur-[2px]" onMouseDown={(event) => { if (event.target === event.currentTarget) setCreateType(null); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="create-dialog-title" className="my-auto w-full max-w-lg overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-theme-xl dark:border-gray-700 dark:bg-gray-900">
            <div className="flex items-start justify-between gap-4 border-b border-gray-100 px-5 py-4 dark:border-gray-800">
              <div><h2 id="create-dialog-title" className="text-base font-semibold text-gray-900 dark:text-white">{dialogTitle[createType]}</h2><p className="mt-1 text-xs text-gray-500 dark:text-gray-400">This preview stores changes in local page state only.</p></div>
              <button type="button" aria-label="Close dialog" onClick={() => setCreateType(null)} className="inline-flex size-8 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-white/10"><X className="size-4" /></button>
            </div>
            <form key={createType} onSubmit={handleCreate} className="space-y-4 p-5">
              {(createType === "role" || createType === "edit-role" || createType === "module" || createType === "permission") && (
                <label className="block"><span className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">{createType === "role" || createType === "edit-role" ? "Role name" : createType === "module" ? "Module name" : "Permission name"}</span><input name="name" required maxLength={70} defaultValue={createType === "edit-role" ? selectedRole?.name : ""} placeholder={createType === "role" || createType === "edit-role" ? "e.g. Building Supervisor" : createType === "module" ? "e.g. Asset management" : "e.g. View assets"} className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm outline-none placeholder:text-gray-400 focus:border-brand-300 focus:ring-2 focus:ring-brand-500/10 dark:border-gray-700 dark:bg-gray-950 dark:text-white" /></label>
              )}
              {(createType === "module" || createType === "permission") && (
                <label className="block"><span className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">{createType === "module" ? "Module code" : "Permission key"}</span><input name="code" required maxLength={90} pattern={createType === "permission" ? "[a-zA-Z0-9._-]+" : "[a-zA-Z0-9_-]+"} placeholder={createType === "module" ? "ASSET_MANAGEMENT" : "assets.view"} className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 font-mono text-sm outline-none placeholder:text-gray-400 focus:border-brand-300 focus:ring-2 focus:ring-brand-500/10 dark:border-gray-700 dark:bg-gray-950 dark:text-white" /></label>
              )}
              {createType === "module" && (
                <label className="block"><span className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">Parent module</span><select name="parentId" className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-950 dark:text-white"><option value="">Top-level module</option>{modules.filter((module) => !module.parentId).map((module) => <option key={module.id} value={module.id}>{module.name}</option>)}</select></label>
              )}
              {createType === "permission" && (
                <label className="block"><span className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">Module</span><select name="moduleId" required className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm outline-none focus:border-brand-300 dark:border-gray-700 dark:bg-gray-950 dark:text-white">{modules.map((module) => <option key={module.id} value={module.id}>{module.name}</option>)}</select></label>
              )}
              {createType === "delegation" && (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block"><span className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">Delegating role</span><select name="from" required className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-950 dark:text-white">{roles.map((role) => <option key={role.id}>{role.name}</option>)}</select></label>
                    <label className="block"><span className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">Target role</span><select name="to" required className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-950 dark:text-white">{roles.map((role) => <option key={role.id}>{role.name}</option>)}</select></label>
                  </div>
                  <label className="block"><span className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">Delegated capabilities</span><input name="capabilities" required placeholder="e.g. Assign approved operational roles" className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm outline-none placeholder:text-gray-400 focus:border-brand-300 dark:border-gray-700 dark:bg-gray-950 dark:text-white" /></label>
                </>
              )}
              {createType === "grant" && (
                <>
                  <label className="block"><span className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">Role</span><select name="role" required className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-950 dark:text-white">{roles.map((role) => <option key={role.id}>{role.name}</option>)}</select></label>
                  <label className="block"><span className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">Permission</span><select name="permission" required className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-950 dark:text-white">{allPermissions.map((permission) => <option key={permission.id} value={permission.id}>{permission.name} · {permission.id}</option>)}</select></label>
                  <label className="block"><span className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">Scope</span><input name="scope" placeholder="Leave blank for organization-wide" className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm outline-none placeholder:text-gray-400 focus:border-brand-300 dark:border-gray-700 dark:bg-gray-950 dark:text-white" /></label>
                </>
              )}
              {createType === "inheritance" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block"><span className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">Parent role</span><select name="parent" required className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-950 dark:text-white">{roles.map((role) => <option key={role.id}>{role.name}</option>)}</select></label>
                  <label className="block"><span className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">Role that inherits</span><select name="child" required className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-950 dark:text-white">{roles.map((role) => <option key={role.id}>{role.name}</option>)}</select></label>
                </div>
              )}
              {(createType === "role" || createType === "edit-role" || createType === "module" || createType === "permission") && (
                <label className="block"><span className="mb-1.5 block text-xs font-medium text-gray-700 dark:text-gray-300">Description</span><textarea name="description" rows={3} maxLength={180} defaultValue={createType === "edit-role" ? selectedRole?.description : ""} placeholder="Describe the purpose and scope..." className="w-full resize-none rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm outline-none placeholder:text-gray-400 focus:border-brand-300 focus:ring-2 focus:ring-brand-500/10 dark:border-gray-700 dark:bg-gray-950 dark:text-white" /></label>
              )}
              {createType === "delete-role" && (
                <div className="rounded-xl border border-red-100 bg-red-50 p-4 text-sm text-red-800 dark:border-red-500/20 dark:bg-red-500/5 dark:text-red-200">
                  Delete <span className="font-semibold">{selectedRole?.name}</span>? This removes the role from this preview. Assigned users and permissions are not changed elsewhere.
                </div>
              )}
              <div className="flex flex-col-reverse gap-2 border-t border-gray-100 pt-4 sm:flex-row sm:justify-end dark:border-gray-800">
                <button type="button" onClick={() => setCreateType(null)} className="h-10 rounded-lg border border-gray-200 px-4 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-white/5">Cancel</button>
                <button type="submit" className={`inline-flex h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium text-white ${createType === "delete-role" ? "bg-red-600 hover:bg-red-700" : "bg-brand-500 hover:bg-brand-600"}`}><Plus className="size-4" />{createType === "edit-role" ? "Save changes" : createType === "delete-role" ? "Delete role" : "Create"}</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}
