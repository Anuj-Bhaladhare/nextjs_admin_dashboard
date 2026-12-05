"use client";

import {
  ArrowLeft,
  Building2,
  CalendarDays,
  GitBranch,
  KeyRound,
  Pencil,
  Power,
  Search,
  Share2,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import toast from "react-hot-toast";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Link, useRouter } from "@/i18n/navigation";

import { useRbacMockState } from "../rbac-mock-state-provider";
import { RbacStatusBadge } from "../rbac-status-badge";
import { organizations } from "../../mock-data";
import type {
  EffectivePermissionAssignment,
  RbacPermission,
  RbacStatus,
} from "../../types/rbac";
import {
  RoleFormDialog,
  type RoleFormValues,
} from "./role-form-dialog";

interface RoleDetailsWorkspaceProps {
  roleId: string;
}

interface DisplayPermission {
  permission: RbacPermission;
  source: EffectivePermissionAssignment["source"];
  sourceRoleId?: string;
}

function getToday() {
  return new Date().toISOString().slice(0, 10);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(value));
}

function getOrganizationName(organizationId: string) {
  return (
    organizations.find((organization) => organization.id === organizationId)
      ?.name ?? "Unknown organization"
  );
}

function Panel({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/3 ${className}`}
    >
      {children}
    </section>
  );
}

function EmptyMessage({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div
      className="rounded-lg border border-dashed border-gray-300 px-5 py-8 text-center dark:border-gray-700"
      role="status"
    >
      <p className="font-medium text-gray-700 dark:text-gray-200">{title}</p>
      <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
        {description}
      </p>
    </div>
  );
}

function SummaryCard({
  icon: Icon,
  label,
  value,
}: {
  icon: LucideIcon;
  label: string;
  value: number;
}) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-gray-500 dark:text-gray-400">{label}</p>
        <Icon aria-hidden="true" className="size-4 text-brand-500" />
      </div>
      <p className="mt-3 text-2xl font-semibold text-gray-800 dark:text-white/90">
        {value}
      </p>
    </div>
  );
}

function DetailValue({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div>
      <dt className="text-xs font-medium text-gray-500 dark:text-gray-400">
        {label}
      </dt>
      <dd className="mt-1 text-sm text-gray-800 dark:text-gray-200">
        {children}
      </dd>
    </div>
  );
}

function RelatedRoleLink({ roleId }: { roleId: string }) {
  const { roles } = useRbacMockState();
  const relatedRole = roles.find((role) => role.id === roleId);

  if (!relatedRole) {
    return <span className="text-gray-500 dark:text-gray-400">Unknown role</span>;
  }

  return (
    <Link
      className="font-medium text-brand-500 hover:underline dark:text-brand-400"
      href={`/role-permission-management/roles/${relatedRole.id}`}
    >
      {relatedRole.name}
    </Link>
  );
}

function PermissionSourceBadge({
  source,
}: {
  source: DisplayPermission["source"];
}) {
  const label =
    source === "direct"
      ? "Direct"
      : source === "inherited"
        ? "Inherited"
        : "Granted";
  const color =
    source === "direct" ? "primary" : source === "inherited" ? "warning" : "info";

  return (
    <Badge color={color} size="sm" variant="light">
      {label}
    </Badge>
  );
}

export function RoleDetailsWorkspace({ roleId }: RoleDetailsWorkspaceProps) {
  const router = useRouter();
  const {
    roles: roleRecords,
    setRoles: setRoleRecords,
    modules,
    permissions,
    directRolePermissions,
    setDirectRolePermissions,
    assignedUsers,
    delegations,
    permissionGrants,
    roleInheritances,
  } = useRbacMockState();
  const role = roleRecords.find((record) => record.id === roleId);
  const directPermissionIds = useMemo(
    () =>
      directRolePermissions
        .filter((assignment) => assignment.roleId === roleId)
        .map((assignment) => assignment.permissionId),
    [directRolePermissions, roleId],
  );
  const [draftPermissionIds, setDraftPermissionIds] = useState<string[] | null>(
    null,
  );
  const [permissionSearch, setPermissionSearch] = useState("");
  const [editingPermissions, setEditingPermissions] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [statusDialogOpen, setStatusDialogOpen] = useState(false);

  const roleAssignments = assignedUsers.filter(
    (assignedUser) => assignedUser.roleId === roleId,
  );
  const relatedDelegations = delegations.filter(
    (delegation) =>
      delegation.sourceRoleId === roleId || delegation.targetRoleId === roleId,
  );
  const incomingInheritances = roleInheritances.filter(
    (inheritance) =>
      inheritance.childRoleId === roleId && inheritance.status === "active",
  );
  const outgoingInheritances = roleInheritances.filter(
    (inheritance) =>
      inheritance.parentRoleId === roleId && inheritance.status === "active",
  );
  const directPermissions = permissions.filter((permission) =>
    directPermissionIds.includes(permission.id),
  );
  const effectivePermissions = useMemo<DisplayPermission[]>(() => {
    const directIds = new Set(directPermissionIds);
    const directItems = directPermissionIds.flatMap((permissionId) => {
      const permission = permissions.find(
        (record) => record.id === permissionId,
      );

      return permission
        ? [{ permission, source: "direct" as const }]
        : [];
    });
    const inheritedPermissionSources = new Map<string, string>();
    const visitedRoleIds = new Set<string>([roleId]);

    function collectInheritedPermissions(childId: string) {
      for (const inheritance of roleInheritances) {
        if (
          inheritance.status !== "active" ||
          inheritance.childRoleId !== childId ||
          visitedRoleIds.has(inheritance.parentRoleId)
        ) {
          continue;
        }

        visitedRoleIds.add(inheritance.parentRoleId);
        for (const assignment of directRolePermissions) {
          if (
            assignment.roleId === inheritance.parentRoleId &&
            !directIds.has(assignment.permissionId) &&
            !inheritedPermissionSources.has(assignment.permissionId)
          ) {
            inheritedPermissionSources.set(
              assignment.permissionId,
              inheritance.parentRoleId,
            );
          }
        }
        collectInheritedPermissions(inheritance.parentRoleId);
      }
    }

    collectInheritedPermissions(roleId);

    const inheritedItems = Array.from(inheritedPermissionSources).flatMap(
      ([permissionId, sourceRoleId]) => {
        const permission = permissions.find(
          (record) => record.id === permissionId,
        );

        return permission
          ? [{ permission, source: "inherited" as const, sourceRoleId }]
          : [];
      },
    );
    const includedPermissionIds = new Set([
      ...directIds,
      ...inheritedPermissionSources.keys(),
    ]);
    const grantedItems = permissionGrants.flatMap((grant) => {
      if (
        grant.status !== "active" ||
        grant.target.type !== "role" ||
        grant.target.roleId !== roleId ||
        includedPermissionIds.has(grant.permissionId)
      ) {
        return [];
      }

      const permission = permissions.find(
        (record) => record.id === grant.permissionId,
      );

      if (!permission) {
        return [];
      }

      includedPermissionIds.add(grant.permissionId);
      return [{ permission, source: "grant" as const }];
    });

    return [
      ...directItems,
      ...inheritedItems,
      ...grantedItems,
    ];
  }, [
    directPermissionIds,
    directRolePermissions,
    permissionGrants,
    permissions,
    roleId,
    roleInheritances,
  ]);
  const roleGrants = permissionGrants.filter(
    (grant) => grant.target.type === "role" && grant.target.roleId === roleId,
  );

  const visiblePermissionGroups = modules
    .map((moduleRecord) => {
      const modulePermissions = permissions.filter((permission) => {
        const normalizedSearch = permissionSearch.trim().toLowerCase();
        const matchesModule = permission.moduleId === moduleRecord.id;
        const matchesSearch =
          normalizedSearch.length === 0 ||
          permission.name.toLowerCase().includes(normalizedSearch) ||
          permission.key.toLowerCase().includes(normalizedSearch) ||
          permission.description.toLowerCase().includes(normalizedSearch);

        return matchesModule && matchesSearch;
      });

      return { module: moduleRecord, permissions: modulePermissions };
    })
    .filter((group) => group.permissions.length > 0);

  const effectivePermissionGroups = modules
    .map((moduleRecord) => ({
      module: moduleRecord,
      permissions: effectivePermissions.filter(
        ({ permission }) => permission.moduleId === moduleRecord.id,
      ),
    }))
    .filter((group) => group.permissions.length > 0);

  const formRole = role;

  function saveRole(values: RoleFormValues) {
    if (!role) {
      toast.error("The selected role is no longer available.");
      return;
    }

    setRoleRecords((current) =>
      current.map((record) =>
        record.id === role.id
          ? {
              ...record,
              name: values.name,
              description: values.description,
              updatedAt: getToday(),
            }
          : record,
      ),
    );
    toast.success("Role updated for this session.");
  }

  function togglePermission(permissionId: string, checked: boolean) {
    setDraftPermissionIds((current) => {
      const selectedIds = current ?? directPermissionIds;
      return checked
        ? selectedIds.includes(permissionId)
          ? selectedIds
          : [...selectedIds, permissionId]
        : selectedIds.filter((id) => id !== permissionId);
    });
  }

  function savePermissions() {
    if (draftPermissionIds) {
      setDirectRolePermissions((current) => [
        ...current.filter((assignment) => assignment.roleId !== roleId),
        ...draftPermissionIds.map((permissionId) => ({
          roleId,
          permissionId,
        })),
      ]);
    }
    setDraftPermissionIds(null);
    setEditingPermissions(false);
    toast.success("Permission assignments updated for this session.");
  }

  function cancelPermissionEdit() {
    setDraftPermissionIds(null);
    setEditingPermissions(false);
  }

  function confirmStatusChange() {
    if (!role) {
      toast.error("The selected role is no longer available.");
      setStatusDialogOpen(false);
      return;
    }

    const nextStatus: RbacStatus =
      role.status === "active" ? "inactive" : "active";
    setRoleRecords((current) =>
      current.map((record) =>
        record.id === role.id
          ? { ...record, status: nextStatus, updatedAt: getToday() }
          : record,
      ),
    );
    setStatusDialogOpen(false);
    toast.success(`${role.name} is now ${nextStatus} for this session.`);
  }

  if (!role) {
    return (
      <>
        <header className="mb-6">
          <nav
            aria-label="Breadcrumb"
            className="mb-4 flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400"
          >
            <Link
              className="hover:text-brand-500"
              href="/role-permission-management/roles"
            >
              Roles
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-gray-800 dark:text-white/90">
              Role Details
            </span>
          </nav>
          <h1 className="text-2xl font-semibold text-gray-800 dark:text-white/90">
            Role not found
          </h1>
          <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
            No role with ID <span className="font-mono">{roleId}</span> exists
            in the current mock data.
          </p>
        </header>
        <Panel>
          <EmptyMessage
            description="Check the role link or return to the roles list."
            title="This role is unavailable"
          />
          <Button
            className="mt-4"
            onClick={() =>
              router.push("/role-permission-management/roles")
            }
            variant="outline"
          >
            <ArrowLeft aria-hidden="true" />
            Back to Roles
          </Button>
        </Panel>
      </>
    );
  }

  const directPermissionCount = directPermissions.length;
  const effectivePermissionCount = effectivePermissions.length;

  return (
    <>
      <header className="mb-6">
        <nav
          aria-label="Breadcrumb"
          className="mb-4 flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400"
        >
          <Link
            className="hover:text-brand-500"
            href="/role-permission-management/roles"
          >
            Roles
          </Link>
          <span aria-hidden="true">/</span>
          <span className="text-gray-800 dark:text-white/90">Role Details</span>
        </nav>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold text-gray-800 dark:text-white/90">
              {role.name}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
              <span className="font-mono">{role.key}</span>
              <span aria-hidden="true">·</span>
              <Badge
                color={role.type === "system" ? "primary" : "gray"}
                size="sm"
                variant="light"
              >
                {role.type === "system" ? "System role" : "Custom role"}
              </Badge>
              <RbacStatusBadge status={role.status} />
            </div>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-gray-500 dark:text-gray-400">
              {role.description}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button
              onClick={() =>
                router.push("/role-permission-management/roles")
              }
              variant="outline"
            >
              <ArrowLeft aria-hidden="true" />
              Back to Roles
            </Button>
            <Button onClick={() => setFormOpen(true)} variant="outline">
              <Pencil aria-hidden="true" />
              Edit Role
            </Button>
            <Button
              onClick={() => setStatusDialogOpen(true)}
              variant={role.status === "active" ? "outline" : "default"}
            >
              <Power aria-hidden="true" />
              {role.status === "active" ? "Deactivate" : "Activate"}
            </Button>
          </div>
        </div>
      </header>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          icon={KeyRound}
          label="Direct permissions"
          value={directPermissionCount}
        />
        <SummaryCard
          icon={KeyRound}
          label="Effective permissions"
          value={effectivePermissionCount}
        />
        <SummaryCard
          icon={Users}
          label="Assigned users"
          value={roleAssignments.length}
        />
        <SummaryCard
          icon={Share2}
          label="Delegation rules"
          value={relatedDelegations.length}
        />
      </div>

      <Tabs defaultValue="overview">
        <div className="overflow-x-auto">
          <TabsList className="min-w-max" variant="line">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="permissions">Permissions</TabsTrigger>
            <TabsTrigger value="effective-permissions">
              Effective Permissions
            </TabsTrigger>
            <TabsTrigger value="assigned-users">Assigned Users</TabsTrigger>
            <TabsTrigger value="delegations">Delegations</TabsTrigger>
            <TabsTrigger value="usage-dependencies">
              Usage &amp; Dependencies
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent className="pt-2" value="overview">
          <div className="grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
            <Panel>
              <h2 className="text-base font-semibold text-gray-800 dark:text-white/90">
                Role information
              </h2>
              <dl className="mt-5 grid gap-x-6 gap-y-5 sm:grid-cols-2">
                <DetailValue label="Role name">{role.name}</DetailValue>
                <DetailValue label="Role key">
                  <span className="font-mono">{role.key}</span>
                </DetailValue>
                <DetailValue label="Role type">
                  {role.type === "system" ? "System" : "Custom"}
                </DetailValue>
                <DetailValue label="Organization scope">
                  <span className="inline-flex items-center gap-1.5">
                    <Building2 aria-hidden="true" className="size-4" />
                    {getOrganizationName(role.organizationId)}
                  </span>
                </DetailValue>
                <DetailValue label="Status">
                  <RbacStatusBadge status={role.status} />
                </DetailValue>
                <DetailValue label="Created">
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarDays aria-hidden="true" className="size-4" />
                    {formatDate(role.createdAt)}
                  </span>
                </DetailValue>
                <DetailValue label="Last updated">
                  {formatDate(role.updatedAt)}
                </DetailValue>
                <DetailValue label="Description">
                  {role.description || "No description provided."}
                </DetailValue>
              </dl>
            </Panel>

            <Panel>
              <h2 className="text-base font-semibold text-gray-800 dark:text-white/90">
                Role relationships
              </h2>
              <div className="mt-5 space-y-5 text-sm">
                <div>
                  <p className="mb-2 font-medium text-gray-700 dark:text-gray-200">
                    Inherits from
                  </p>
                  {incomingInheritances.length ? (
                    <ul className="space-y-2">
                      {incomingInheritances.map((inheritance) => (
                        <li key={inheritance.id}>
                          <RelatedRoleLink roleId={inheritance.parentRoleId} />
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-gray-500 dark:text-gray-400">
                      No parent roles.
                    </p>
                  )}
                </div>
                <div>
                  <p className="mb-2 font-medium text-gray-700 dark:text-gray-200">
                    Inherited by
                  </p>
                  {outgoingInheritances.length ? (
                    <ul className="space-y-2">
                      {outgoingInheritances.map((inheritance) => (
                        <li key={inheritance.id}>
                          <RelatedRoleLink roleId={inheritance.childRoleId} />
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-gray-500 dark:text-gray-400">
                      No child roles.
                    </p>
                  )}
                </div>
              </div>
            </Panel>
          </div>
        </TabsContent>

        <TabsContent className="pt-2" value="permissions">
          <Panel>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2 className="text-base font-semibold text-gray-800 dark:text-white/90">
                  Direct permissions
                </h2>
                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                  Permissions assigned directly to this role, grouped by
                  module.
                </p>
              </div>
              {editingPermissions ? (
                <div className="flex gap-2">
                  <Button onClick={cancelPermissionEdit} variant="outline">
                    Cancel
                  </Button>
                  <Button onClick={savePermissions}>Save Permissions</Button>
                </div>
              ) : (
                <Button
                  onClick={() => {
                    setDraftPermissionIds(directPermissionIds);
                    setEditingPermissions(true);
                  }}
                  variant="outline"
                >
                  <Pencil aria-hidden="true" />
                  Edit Permissions
                </Button>
              )}
            </div>

            <div className="relative mt-5 w-full sm:max-w-sm">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-gray-400"
              />
              <Input
                aria-label="Search permissions"
                className="ps-10"
                onChange={(event) => setPermissionSearch(event.target.value)}
                placeholder="Search permissions..."
                value={permissionSearch}
              />
            </div>

            {visiblePermissionGroups.length === 0 ? (
              <div className="mt-5">
                <EmptyMessage
                  description="Try a different search term."
                  title="No permissions match your search"
                />
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                {visiblePermissionGroups.map(({ module, permissions: items }) => (
                  <section
                    className="overflow-hidden rounded-lg border border-gray-200 dark:border-gray-800"
                    key={module.id}
                  >
                    <h3 className="bg-gray-50 px-4 py-3 text-sm font-semibold text-gray-700 dark:bg-gray-900/40 dark:text-gray-200">
                      {module.name}
                    </h3>
                    <ul className="divide-y divide-gray-100 dark:divide-gray-800">
                      {items.map((permission) => {
                        const checked = editingPermissions
                            ? (draftPermissionIds ?? directPermissionIds).includes(
                                permission.id,
                              )
                          : directPermissionIds.includes(permission.id);

                        return (
                          <li
                            className="flex items-start gap-3 px-4 py-3"
                            key={permission.id}
                          >
                            <Checkbox
                              aria-label={`${permission.name} direct permission`}
                              checked={checked}
                              disabled={!editingPermissions}
                              onCheckedChange={(nextChecked) => {
                                if (typeof nextChecked === "boolean") {
                                  togglePermission(
                                    permission.id,
                                    nextChecked,
                                  );
                                }
                              }}
                            />
                            <div className="min-w-0 flex-1">
                              <p className="font-medium text-gray-800 dark:text-white/90">
                                {permission.name}
                              </p>
                              <p className="mt-0.5 font-mono text-xs text-gray-500 dark:text-gray-400">
                                {permission.key}
                              </p>
                              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                                {permission.description}
                              </p>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </Panel>
        </TabsContent>

        <TabsContent className="pt-2" value="effective-permissions">
          <Panel>
            <div>
              <h2 className="text-base font-semibold text-gray-800 dark:text-white/90">
                Effective permissions
              </h2>
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                Includes direct, inherited, and granted permissions from the
                current mock relationships.
              </p>
            </div>
            <div className="mt-5 flex flex-wrap gap-3 text-xs text-gray-500 dark:text-gray-400">
              <PermissionSourceBadge source="direct" />
              <PermissionSourceBadge source="inherited" />
              <PermissionSourceBadge source="grant" />
            </div>
            {effectivePermissionGroups.length === 0 ? (
              <div className="mt-5">
                <EmptyMessage
                  description="This role has no direct, inherited, or granted permissions in the mock data."
                  title="No effective permissions"
                />
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                {effectivePermissionGroups.map(
                  ({ module, permissions: items }) => (
                    <section
                      className="overflow-hidden rounded-lg border border-gray-200 dark:border-gray-800"
                      key={module.id}
                    >
                      <h3 className="bg-gray-50 px-4 py-3 text-sm font-semibold text-gray-700 dark:bg-gray-900/40 dark:text-gray-200">
                        {module.name}
                      </h3>
                      <ul className="divide-y divide-gray-100 dark:divide-gray-800">
                        {items.map(({ permission, source, sourceRoleId }) => (
                          <li
                            className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                            key={`${permission.id}:${source}`}
                          >
                            <div>
                              <p className="font-medium text-gray-800 dark:text-white/90">
                                {permission.name}
                              </p>
                              <p className="mt-0.5 font-mono text-xs text-gray-500 dark:text-gray-400">
                                {permission.key}
                              </p>
                              {source === "inherited" && sourceRoleId ? (
                                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                                  Inherited from{" "}
                                  <RelatedRoleLink roleId={sourceRoleId} />
                                </p>
                              ) : null}
                            </div>
                            <PermissionSourceBadge source={source} />
                          </li>
                        ))}
                      </ul>
                    </section>
                  ),
                )}
              </div>
            )}
          </Panel>
        </TabsContent>

        <TabsContent className="pt-2" value="assigned-users">
          <Panel>
            <div className="mb-5">
              <h2 className="text-base font-semibold text-gray-800 dark:text-white/90">
                Assigned users
              </h2>
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                Users assigned to this role in the centralized mock data.
              </p>
            </div>
            {roleAssignments.length === 0 ? (
              <EmptyMessage
                description="No mock users are assigned to this role."
                title="No assigned users"
              />
            ) : (
              <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-800">
                <Table className="min-w-[680px] text-left text-sm">
                  <TableHeader>
                    <TableRow className="border-b border-gray-200 bg-gray-50 dark:border-gray-800 dark:bg-gray-900/40">
                      {["Name", "Email", "Organization", "Status"].map(
                        (heading) => (
                          <TableCell
                            className="px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400"
                            isHeader
                            key={heading}
                          >
                            {heading}
                          </TableCell>
                        ),
                      )}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {roleAssignments.map((assignedUser) => (
                      <TableRow
                        className="border-b border-gray-100 last:border-b-0 dark:border-gray-800"
                        key={assignedUser.id}
                      >
                        <TableCell className="px-4 py-3 font-medium text-gray-800 dark:text-white/90">
                          {assignedUser.name}
                        </TableCell>
                        <TableCell className="px-4 py-3 text-gray-600 dark:text-gray-300">
                          {assignedUser.email}
                        </TableCell>
                        <TableCell className="px-4 py-3 text-gray-600 dark:text-gray-300">
                          {getOrganizationName(assignedUser.organizationId)}
                        </TableCell>
                        <TableCell className="px-4 py-3">
                          <RbacStatusBadge status={assignedUser.status} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </Panel>
        </TabsContent>

        <TabsContent className="pt-2" value="delegations">
          <Panel>
            <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2 className="text-base font-semibold text-gray-800 dark:text-white/90">
                  Associated delegations
                </h2>
                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                  Delegations where this role is the source or target role.
                </p>
              </div>
              <Button
                onClick={() =>
                  router.push(
                    "/role-permission-management/access-management",
                  )
                }
                variant="outline"
              >
                Manage Delegations
              </Button>
            </div>
            {relatedDelegations.length === 0 ? (
              <EmptyMessage
                description="No delegation rules reference this role."
                title="No associated delegations"
              />
            ) : (
              <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-800">
                <Table className="min-w-[800px] text-left text-sm">
                  <TableHeader>
                    <TableRow className="border-b border-gray-200 bg-gray-50 dark:border-gray-800 dark:bg-gray-900/40">
                      {[
                        "Relationship",
                        "Related Role",
                        "Capabilities",
                        "Scope",
                        "Status",
                      ].map((heading) => (
                        <TableCell
                          className="px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400"
                          isHeader
                          key={heading}
                        >
                          {heading}
                        </TableCell>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {relatedDelegations.map((delegation) => {
                      const isSource = delegation.sourceRoleId === roleId;
                      const relatedRoleId = isSource
                        ? delegation.targetRoleId
                        : delegation.sourceRoleId;
                      const capabilityNames = delegation.permissionIds.flatMap(
                        (permissionId): string[] => {
                          const name = permissions.find(
                            (permission) => permission.id === permissionId,
                          )?.name;

                          return name ? [name] : [];
                        },
                      );

                      return (
                        <TableRow
                          className="border-b border-gray-100 last:border-b-0 dark:border-gray-800"
                          key={delegation.id}
                        >
                          <TableCell className="px-4 py-3 text-gray-700 dark:text-gray-200">
                            {isSource ? "Source role" : "Target role"}
                          </TableCell>
                          <TableCell className="px-4 py-3">
                            <RelatedRoleLink roleId={relatedRoleId} />
                          </TableCell>
                          <TableCell className="px-4 py-3 text-gray-600 dark:text-gray-300">
                            {capabilityNames.length
                              ? capabilityNames.join(", ")
                              : "No capabilities"}
                          </TableCell>
                          <TableCell className="px-4 py-3 text-gray-600 dark:text-gray-300">
                            {getOrganizationName(delegation.organizationId)}
                          </TableCell>
                          <TableCell className="px-4 py-3">
                            <RbacStatusBadge status={delegation.status} />
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </Panel>
        </TabsContent>

        <TabsContent className="pt-2" value="usage-dependencies">
          <div className="grid gap-5 xl:grid-cols-2">
            <Panel>
              <h2 className="text-base font-semibold text-gray-800 dark:text-white/90">
                Usage
              </h2>
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                Current mock references for this role.
              </p>
              <dl className="mt-5 grid gap-4 sm:grid-cols-2">
                <DetailValue label="Assigned users">
                  {roleAssignments.length}
                </DetailValue>
                <DetailValue label="Direct permissions">
                  {directPermissionCount}
                </DetailValue>
                <DetailValue label="Effective permissions">
                  {effectivePermissionCount}
                </DetailValue>
                <DetailValue label="Associated delegations">
                  {relatedDelegations.length}
                </DetailValue>
              </dl>
              <div className="mt-5 border-t border-gray-100 pt-4 dark:border-gray-800">
                <p className="text-sm font-medium text-gray-700 dark:text-gray-200">
                  Permission grants
                </p>
                {roleGrants.length ? (
                  <ul className="mt-2 space-y-2 text-sm">
                    {roleGrants.map((grant) => {
                      const permission = permissions.find(
                        (record) => record.id === grant.permissionId,
                      );

                      return (
                        <li
                          className="flex flex-wrap items-center justify-between gap-2"
                          key={grant.id}
                        >
                          <span className="text-gray-600 dark:text-gray-300">
                            {permission?.name ?? "Unknown permission"}
                          </span>
                          <RbacStatusBadge status={grant.status} />
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
                    No role-targeted permission grants.
                  </p>
                )}
              </div>
            </Panel>

            <Panel>
              <h2 className="text-base font-semibold text-gray-800 dark:text-white/90">
                Dependencies
              </h2>
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                Active parent and child relationships in the mock data.
              </p>
              <div className="mt-5 space-y-5">
                <div>
                  <h3 className="mb-2 flex items-center gap-2 text-sm font-medium text-gray-700 dark:text-gray-200">
                    <GitBranch aria-hidden="true" className="size-4" />
                    Parent roles
                  </h3>
                  {incomingInheritances.length ? (
                    <ul className="space-y-2 text-sm">
                      {incomingInheritances.map((inheritance) => (
                        <li key={inheritance.id}>
                          <RelatedRoleLink roleId={inheritance.parentRoleId} />
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-gray-500 dark:text-gray-400">
                      No parent role dependencies.
                    </p>
                  )}
                </div>
                <div>
                  <h3 className="mb-2 flex items-center gap-2 text-sm font-medium text-gray-700 dark:text-gray-200">
                    <GitBranch
                      aria-hidden="true"
                      className="size-4 rotate-180"
                    />
                    Child roles
                  </h3>
                  {outgoingInheritances.length ? (
                    <ul className="space-y-2 text-sm">
                      {outgoingInheritances.map((inheritance) => (
                        <li key={inheritance.id}>
                          <RelatedRoleLink roleId={inheritance.childRoleId} />
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-gray-500 dark:text-gray-400">
                      No child role dependencies.
                    </p>
                  )}
                </div>
                <Button
                  onClick={() =>
                    router.push(
                      "/role-permission-management/role-inheritance",
                    )
                  }
                  variant="outline"
                >
                  View Role Inheritance
                </Button>
              </div>
            </Panel>
          </div>
        </TabsContent>
      </Tabs>

      <RoleFormDialog
        key={formOpen ? `edit-${role.id}` : "closed"}
        mode="edit"
        onOpenChange={setFormOpen}
        onSave={saveRole}
        open={formOpen}
        role={formRole}
        roles={roleRecords}
      />

      <Dialog
        onOpenChange={setStatusDialogOpen}
        open={statusDialogOpen}
      >
        <DialogContent>
          <DialogHeader className="pe-8">
            <DialogTitle>
              {role.status === "active" ? "Deactivate Role" : "Activate Role"}
            </DialogTitle>
            <DialogDescription>
              {role.status === "active"
                ? `Deactivate ${role.name}? It will be marked inactive in this session.`
                : `Activate ${role.name} for this session?`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              onClick={() => setStatusDialogOpen(false)}
              type="button"
              variant="outline"
            >
              Cancel
            </Button>
            <Button onClick={confirmStatusChange} type="button">
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
