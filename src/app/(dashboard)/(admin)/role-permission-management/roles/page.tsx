"use client";

import {
  Eye,
  Grid2X2,
  Pencil,
  Power,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useMemo, useState } from "react";
import toast from "react-hot-toast";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useRouter } from "@/i18n/navigation";

import { RbacPageHeader } from "../components/rbac-page-header";
import { useRbacMockState } from "../components/rbac-mock-state-provider";
import { RbacStatusBadge } from "../components/rbac-status-badge";
import { PermissionMatrixDialog } from "../components/roles/permission-matrix-dialog";
import {
  RoleFormDialog,
  type RoleFormValues,
} from "../components/roles/role-form-dialog";
import { organizations } from "../mock-data";
import type {
  RbacRole,
  RbacStatus,
  RoleType,
} from "../types/rbac";

type RoleTypeFilter = RoleType | "all";
type StatusFilter = RbacStatus | "all";
type OrganizationFilter = string | "all";
type FormDialogState =
  | { mode: "create" }
  | { mode: "edit"; roleId: string }
  | null;
type PendingAction =
  | { type: "status"; roleId: string }
  | { type: "delete"; roleId: string }
  | null;

function getToday() {
  return new Date().toISOString().slice(0, 10);
}

function formatUpdatedDate(date: string) {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(date));
}

export default function RolesPage() {
  const router = useRouter();
  const {
    roles: roleRecords,
    setRoles: setRoleRecords,
    directRolePermissions: rolePermissions,
    setDirectRolePermissions: setRolePermissions,
    modules,
    permissions,
    assignedUsers,
    setAssignedUsers,
    setRoleInheritances,
    setDelegations,
    setPermissionGrants,
  } = useRbacMockState();
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<RoleTypeFilter>("all");
  const [organizationFilter, setOrganizationFilter] =
    useState<OrganizationFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [formDialog, setFormDialog] = useState<FormDialogState>(null);
  const [matrixOpen, setMatrixOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);

  const filteredRoles = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    return roleRecords.filter((role) => {
      const matchesSearch =
        normalizedSearch.length === 0 ||
        role.name.toLowerCase().includes(normalizedSearch) ||
        role.key.toLowerCase().includes(normalizedSearch);
      const matchesType = typeFilter === "all" || role.type === typeFilter;
      const matchesOrganization =
        organizationFilter === "all" ||
        role.organizationId === organizationFilter;
      const matchesStatus =
        statusFilter === "all" || role.status === statusFilter;

      return (
        matchesSearch && matchesType && matchesOrganization && matchesStatus
      );
    });
  }, [
    organizationFilter,
    roleRecords,
    search,
    statusFilter,
    typeFilter,
  ]);

  const permissionCounts = useMemo(() => {
    const counts = new Map<string, number>();

    for (const assignment of rolePermissions) {
      counts.set(
        assignment.roleId,
        (counts.get(assignment.roleId) ?? 0) + 1,
      );
    }

    return counts;
  }, [rolePermissions]);

  const formRole =
    formDialog?.mode === "edit"
      ? roleRecords.find((role) => role.id === formDialog.roleId)
      : undefined;
  const pendingRole =
    pendingAction === null
      ? undefined
      : roleRecords.find((role) => role.id === pendingAction.roleId);

  function openCreateDialog() {
    setFormDialog({ mode: "create" });
  }

  function openEditDialog(roleId: string) {
    setFormDialog({ mode: "edit", roleId });
  }

  function saveRole(values: RoleFormValues) {
    if (formDialog?.mode === "edit") {
      const role = roleRecords.find(
        (record) => record.id === formDialog.roleId,
      );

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
      return;
    }

    if (formDialog?.mode !== "create") {
      return;
    }

    const today = getToday();
    const newRole: RbacRole = {
      id: `role-custom-${crypto.randomUUID()}`,
      name: values.name,
      key: values.key,
      description: values.description,
      type: "custom",
      organizationId: values.organizationId,
      status: "active",
      createdAt: today,
      updatedAt: today,
    };

    setRoleRecords((current) => [...current, newRole]);
    toast.success("Custom role created for this session.");
  }

  function confirmPendingAction() {
    if (!pendingAction || !pendingRole) {
      return;
    }

    if (pendingAction.type === "status") {
      const nextStatus: RbacStatus =
        pendingRole.status === "active" ? "inactive" : "active";

      setRoleRecords((current) =>
        current.map((role) =>
          role.id === pendingRole.id
            ? { ...role, status: nextStatus, updatedAt: getToday() }
            : role,
        ),
      );
      toast.success(
        `${pendingRole.name} is now ${nextStatus} for this session.`,
      );
    } else if (pendingRole.type === "custom") {
      const assignedUserIds = new Set(
        assignedUsers
          .filter((user) => user.roleId === pendingRole.id)
          .map((user) => user.id),
      );
      setRoleRecords((current) =>
        current.filter((role) => role.id !== pendingRole.id),
      );
      setRolePermissions((current) =>
        current.filter((assignment) => assignment.roleId !== pendingRole.id),
      );
      setAssignedUsers((current) =>
        current.filter((user) => user.roleId !== pendingRole.id),
      );
      setRoleInheritances((current) =>
        current.filter(
          (relationship) =>
            relationship.parentRoleId !== pendingRole.id &&
            relationship.childRoleId !== pendingRole.id,
        ),
      );
      setDelegations((current) =>
        current.filter(
          (delegation) =>
            delegation.sourceRoleId !== pendingRole.id &&
            delegation.targetRoleId !== pendingRole.id,
        ),
      );
      setPermissionGrants((current) =>
        current.filter(
          (grant) =>
            !(
              grant.target.type === "role" &&
              grant.target.roleId === pendingRole.id
            ) &&
            !(
              grant.target.type === "user" &&
              assignedUserIds.has(grant.target.userId)
            ),
        ),
      );
      toast.success("Custom role and related mock records removed.");
    } else {
      toast.error("System roles cannot be deleted.");
    }

    setPendingAction(null);
  }

  function clearFilters() {
    setSearch("");
    setTypeFilter("all");
    setOrganizationFilter("all");
    setStatusFilter("all");
  }

  return (
    <>
      <RbacPageHeader
        title="Roles"
        description="Roles group permissions for users across the application."
        actions={
          <>
            <Button onClick={() => setMatrixOpen(true)} variant="outline">
              <Grid2X2 aria-hidden="true" />
              Permission Matrix
            </Button>
            <Button onClick={openCreateDialog}>
              <Plus aria-hidden="true" />
              Create Role
            </Button>
          </>
        }
      />

      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/3">
        <div className="flex flex-col gap-4 border-b border-gray-200 p-4 dark:border-gray-800 sm:p-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative w-full lg:max-w-xs">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-gray-400"
              />
              <Input
                aria-label="Search roles by name or key"
                className="ps-10"
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search roles..."
                value={search}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3 lg:w-auto lg:min-w-[38rem]">
              <Select
                onValueChange={(value) => {
                  if (
                    value === "all" ||
                    value === "system" ||
                    value === "custom"
                  ) {
                    setTypeFilter(value);
                  }
                }}
                value={typeFilter}
              >
                <SelectTrigger aria-label="Filter roles by type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All role types</SelectItem>
                  <SelectItem value="system">System</SelectItem>
                  <SelectItem value="custom">Custom</SelectItem>
                </SelectContent>
              </Select>

              <Select
                onValueChange={(value) => {
                  if (typeof value === "string") {
                    setOrganizationFilter(value);
                  }
                }}
                value={organizationFilter}
              >
                <SelectTrigger aria-label="Filter roles by organization">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All organizations</SelectItem>
                  {organizations.map((organization) => (
                    <SelectItem
                      key={organization.id}
                      value={organization.id}
                    >
                      {organization.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                onValueChange={(value) => {
                  if (
                    value === "all" ||
                    value === "active" ||
                    value === "inactive"
                  ) {
                    setStatusFilter(value);
                  }
                }}
                value={statusFilter}
              >
                <SelectTrigger aria-label="Filter roles by status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <p
            aria-live="polite"
            className="text-sm text-gray-500 dark:text-gray-400"
          >
            Showing {filteredRoles.length} of {roleRecords.length} roles
          </p>
        </div>

        {roleRecords.length === 0 ? (
          <div className="p-10 text-center" role="status">
            <h2 className="font-medium text-gray-800 dark:text-white/90">
              No roles yet
            </h2>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              Create a custom role to get started.
            </p>
            <Button className="mt-4" onClick={openCreateDialog} size="sm">
              <Plus aria-hidden="true" />
              Create Role
            </Button>
          </div>
        ) : filteredRoles.length === 0 ? (
          <div className="p-10 text-center" role="status">
            <h2 className="font-medium text-gray-800 dark:text-white/90">
              No matching roles
            </h2>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              Try different search terms or filters.
            </p>
            <Button
              className="mt-4"
              onClick={clearFilters}
              size="sm"
              variant="outline"
            >
              Clear filters
            </Button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table className="min-w-[1050px] text-left text-sm">
              <TableHeader>
                <TableRow className="border-b border-gray-200 bg-gray-50 dark:border-gray-800 dark:bg-gray-900/40">
                  {[
                    "Role",
                    "Role Type",
                    "Organization",
                    "Permissions",
                    "Status",
                    "Updated",
                    "Actions",
                  ].map((heading) => (
                    <TableCell
                      className="px-5 py-3.5 text-xs font-medium text-gray-500 uppercase dark:text-gray-400"
                      isHeader
                      key={heading}
                    >
                      {heading}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRoles.map((role) => {
                  const organizationName =
                    organizations.find(
                      (organization) =>
                        organization.id === role.organizationId,
                    )?.name ?? "Unknown organization";

                  return (
                    <TableRow
                      className="border-b border-gray-100 last:border-b-0 dark:border-gray-800"
                      key={role.id}
                    >
                      <TableCell className="px-5 py-4">
                        <span className="block font-medium text-gray-800 dark:text-white/90">
                          {role.name}
                        </span>
                        <span className="mt-1 block font-mono text-xs text-gray-500 dark:text-gray-400">
                          {role.key}
                        </span>
                      </TableCell>
                      <TableCell className="px-5 py-4">
                        <Badge
                          color={role.type === "system" ? "primary" : "gray"}
                          size="sm"
                          variant="light"
                        >
                          {role.type === "system" ? "System" : "Custom"}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-5 py-4 text-gray-600 dark:text-gray-300">
                        {organizationName}
                      </TableCell>
                      <TableCell className="px-5 py-4 text-gray-600 dark:text-gray-300">
                        {permissionCounts.get(role.id) ?? 0}
                      </TableCell>
                      <TableCell className="px-5 py-4">
                        <RbacStatusBadge status={role.status} />
                      </TableCell>
                      <TableCell className="px-5 py-4 whitespace-nowrap text-gray-600 dark:text-gray-300">
                        {formatUpdatedDate(role.updatedAt)}
                      </TableCell>
                      <TableCell className="px-5 py-4">
                        <div className="flex items-center gap-1">
                          <Button
                            aria-label={`View ${role.name} details`}
                            onClick={() =>
                              router.push(
                                `/role-permission-management/roles/${role.id}`,
                              )
                            }
                            size="icon-sm"
                            title="View Details"
                            variant="ghost"
                          >
                            <Eye aria-hidden="true" className="size-4" />
                          </Button>
                          <Button
                            aria-label={`Edit ${role.name}`}
                            onClick={() => openEditDialog(role.id)}
                            size="icon-sm"
                            title="Edit Role"
                            variant="ghost"
                          >
                            <Pencil aria-hidden="true" className="size-4" />
                          </Button>
                          <Button
                            aria-label={`${role.status === "active" ? "Deactivate" : "Activate"} ${role.name}`}
                            onClick={() =>
                              setPendingAction({
                                type: "status",
                                roleId: role.id,
                              })
                            }
                            size="icon-sm"
                            title={
                              role.status === "active"
                                ? "Deactivate Role"
                                : "Activate Role"
                            }
                            variant="ghost"
                          >
                            <Power aria-hidden="true" className="size-4" />
                          </Button>
                          {role.type === "custom" ? (
                            <Button
                              aria-label={`Delete ${role.name}`}
                              onClick={() =>
                                setPendingAction({
                                  type: "delete",
                                  roleId: role.id,
                                })
                              }
                              size="icon-sm"
                              title="Delete Custom Role"
                              variant="ghost"
                            >
                              <Trash2
                                aria-hidden="true"
                                className="size-4 text-red-500"
                              />
                            </Button>
                          ) : null}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </section>

      <RoleFormDialog
        key={
          formDialog?.mode === "edit"
            ? `edit-${formDialog.roleId}`
            : formDialog?.mode ?? "closed"
        }
        mode={formDialog?.mode ?? "create"}
        onOpenChange={(open) => {
          if (!open) {
            setFormDialog(null);
          }
        }}
        onSave={saveRole}
        open={formDialog !== null}
        role={formRole}
        roles={roleRecords}
      />

      <PermissionMatrixDialog
        assignments={rolePermissions}
        modules={modules}
        onOpenChange={setMatrixOpen}
        open={matrixOpen}
        permissions={permissions}
        roles={roleRecords}
      />

      <Dialog
        onOpenChange={(open) => {
          if (!open) {
            setPendingAction(null);
          }
        }}
        open={pendingAction !== null}
      >
        <DialogContent>
          <DialogHeader className="pe-8">
            <DialogTitle>
              {pendingAction?.type === "delete"
                ? "Delete Custom Role"
                : pendingRole?.status === "active"
                  ? "Deactivate Role"
                  : "Activate Role"}
            </DialogTitle>
            <DialogDescription>
              {pendingAction?.type === "delete"
                ? `Delete ${pendingRole?.name ?? "this role"} from the current mock view? This action cannot be undone in this session.`
                : pendingRole?.status === "active"
                  ? `Deactivate ${pendingRole.name}? It will be marked inactive in this session.`
                  : `Activate ${pendingRole?.name ?? "this role"} for this session?`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              onClick={() => setPendingAction(null)}
              type="button"
              variant="outline"
            >
              Cancel
            </Button>
            <Button
              onClick={confirmPendingAction}
              type="button"
              variant={
                pendingAction?.type === "delete" ? "destructive" : "default"
              }
            >
              {pendingAction?.type === "delete" ? "Delete Role" : "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
