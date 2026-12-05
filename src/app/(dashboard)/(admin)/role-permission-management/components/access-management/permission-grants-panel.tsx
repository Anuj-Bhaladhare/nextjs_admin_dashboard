"use client";

import { Eye, Plus, Search, Trash2 } from "lucide-react";
import { useCallback, useMemo, useState, type ReactNode } from "react";
import toast from "react-hot-toast";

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

import { RbacStatusBadge } from "../rbac-status-badge";
import { useRbacMockState } from "../rbac-mock-state-provider";
import {
  PermissionGrantFormDialog,
  type PermissionGrantFormValues,
} from "./permission-grant-form-dialog";
import { organizations } from "../../mock-data";
import type {
  PermissionGrant,
  PermissionGrantTarget,
  RbacStatus,
} from "../../types/rbac";

type StatusFilter = RbacStatus | "all";
type TargetFilter = PermissionGrantTarget["type"] | "all";

export function PermissionGrantsPanel() {
  const {
    permissionGrants,
    setPermissionGrants,
    permissions,
    roles,
    assignedUsers,
  } = useRbacMockState();

  const getPermissionName = useCallback(
    (permissionId: string) =>
      permissions.find((permission) => permission.id === permissionId)?.name ??
      "Unknown permission",
    [permissions],
  );

  const getPermissionKey = useCallback(
    (permissionId: string) =>
      permissions.find((permission) => permission.id === permissionId)?.key,
    [permissions],
  );

  function getOrganizationName(organizationId: string) {
    return (
      organizations.find((organization) => organization.id === organizationId)
        ?.name ?? "Unknown organization"
    );
  }

  const getTargetName = useCallback(
    (target: PermissionGrantTarget) =>
      target.type === "role"
        ? (roles.find((role) => role.id === target.roleId)?.name ??
          "Unknown role")
        : (assignedUsers.find((user) => user.id === target.userId)?.name ??
          "Unknown user"),
    [assignedUsers, roles],
  );
  const [search, setSearch] = useState("");
  const [targetFilter, setTargetFilter] = useState<TargetFilter>("all");
  const [organizationFilter, setOrganizationFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [viewGrant, setViewGrant] = useState<PermissionGrant | null>(null);
  const [pendingRemoval, setPendingRemoval] = useState<PermissionGrant | null>(
    null,
  );

  const filteredGrants = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    return permissionGrants.filter((grant) => {
      const searchableText = [
        getPermissionName(grant.permissionId),
        getPermissionKey(grant.permissionId) ?? "",
        getTargetName(grant.target),
        getOrganizationName(grant.organizationId),
      ]
        .join(" ")
        .toLowerCase();
      const matchesSearch =
        normalizedSearch.length === 0 ||
        searchableText.includes(normalizedSearch);
      const matchesTarget =
        targetFilter === "all" || grant.target.type === targetFilter;
      const matchesOrganization =
        organizationFilter === "all" ||
        grant.organizationId === organizationFilter;
      const matchesStatus =
        statusFilter === "all" || grant.status === statusFilter;

      return (
        matchesSearch && matchesTarget && matchesOrganization && matchesStatus
      );
    });
  }, [
    organizationFilter,
    permissionGrants,
    getPermissionKey,
    getPermissionName,
    getTargetName,
    search,
    statusFilter,
    targetFilter,
  ]);

  function createGrant(values: PermissionGrantFormValues) {
    const grant: PermissionGrant = {
      id: `grant-${crypto.randomUUID()}`,
      ...values,
      status: "active",
    };
    setPermissionGrants((current) => [...current, grant]);
    toast.success("Permission grant created for this session.");
  }

  function removeGrant() {
    if (!pendingRemoval) {
      return;
    }

    const exists = permissionGrants.some(
      (grant) => grant.id === pendingRemoval.id,
    );
    if (!exists) {
      toast.error("The selected permission grant is no longer available.");
      setPendingRemoval(null);
      return;
    }

    setPermissionGrants((current) =>
      current.filter((grant) => grant.id !== pendingRemoval.id),
    );
    toast.success("Permission grant removed for this session.");
    setPendingRemoval(null);
  }

  function clearFilters() {
    setSearch("");
    setTargetFilter("all");
    setOrganizationFilter("all");
    setStatusFilter("all");
  }

  return (
    <>
      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/3">
        <div className="flex flex-col gap-4 border-b border-gray-200 p-4 dark:border-gray-800 sm:p-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative w-full lg:max-w-sm">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-gray-400"
              />
              <Input
                aria-label="Search permission grants"
                className="ps-10"
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search permissions, targets, or scope..."
                value={search}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-3 lg:w-auto lg:min-w-[38rem]">
              <Select
                onValueChange={(value) => {
                  if (value === "all" || value === "role" || value === "user") {
                    setTargetFilter(value);
                  }
                }}
                value={targetFilter}
              >
                <SelectTrigger aria-label="Filter permission grants by target">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All targets</SelectItem>
                  <SelectItem value="role">Roles</SelectItem>
                  <SelectItem value="user">Users</SelectItem>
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
                <SelectTrigger aria-label="Filter permission grants by organization">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All organizations</SelectItem>
                  {organizations.map((organization) => (
                    <SelectItem key={organization.id} value={organization.id}>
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
                <SelectTrigger aria-label="Filter permission grants by status">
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
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p
              aria-live="polite"
              className="text-sm text-gray-500 dark:text-gray-400"
            >
              Showing {filteredGrants.length} of {permissionGrants.length}{" "}
              permission grants
            </p>
            <Button onClick={() => setCreateDialogOpen(true)}>
              <Plus aria-hidden="true" />
              Create Permission Grant
            </Button>
          </div>
        </div>

        {permissionGrants.length === 0 ? (
          <EmptyState
            title="No permission grants yet"
            description="Create a grant to add one mock permission to a role or user."
            action={
              <Button onClick={() => setCreateDialogOpen(true)}>
                <Plus aria-hidden="true" />
                Create Permission Grant
              </Button>
            }
          />
        ) : filteredGrants.length === 0 ? (
          <EmptyState
            title="No matching permission grants"
            description="Try different search terms or filters."
            action={
              <Button onClick={clearFilters} variant="outline">
                Clear filters
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <Table className="min-w-[900px] text-left text-sm">
              <TableHeader>
                <TableRow className="border-b border-gray-200 bg-gray-50 dark:border-gray-800 dark:bg-gray-900/40">
                  {[
                    "Permission",
                    "Target",
                    "Organization / Scope",
                    "Status",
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
                {filteredGrants.map((grant) => (
                  <TableRow
                    className="border-b border-gray-100 last:border-b-0 dark:border-gray-800"
                    key={grant.id}
                  >
                    <TableCell className="px-5 py-4">
                      <span className="block font-medium text-gray-800 dark:text-white/90">
                        {getPermissionName(grant.permissionId)}
                      </span>
                      <span className="mt-1 block font-mono text-xs text-gray-500 dark:text-gray-400">
                        {getPermissionKey(grant.permissionId) ??
                          "Unknown permission key"}
                      </span>
                    </TableCell>
                    <TableCell className="px-5 py-4">
                      <span className="block text-gray-700 dark:text-gray-200">
                        {getTargetName(grant.target)}
                      </span>
                      <span className="mt-1 block text-xs text-gray-500 dark:text-gray-400">
                        {grant.target.type === "role" ? "Role" : "User"}
                      </span>
                    </TableCell>
                    <TableCell className="px-5 py-4 text-gray-600 dark:text-gray-300">
                      {getOrganizationName(grant.organizationId)}
                    </TableCell>
                    <TableCell className="px-5 py-4">
                      <RbacStatusBadge status={grant.status} />
                    </TableCell>
                    <TableCell className="px-5 py-4">
                      <div className="flex items-center gap-1">
                        <Button
                          aria-label={`View ${getPermissionName(grant.permissionId)} grant details`}
                          onClick={() => setViewGrant(grant)}
                          size="icon-sm"
                          title="View Grant"
                          variant="ghost"
                        >
                          <Eye aria-hidden="true" className="size-4" />
                        </Button>
                        <Button
                          aria-label={`Remove ${getPermissionName(grant.permissionId)} grant`}
                          onClick={() => setPendingRemoval(grant)}
                          size="icon-sm"
                          title="Remove Grant"
                          variant="ghost"
                        >
                          <Trash2
                            aria-hidden="true"
                            className="size-4 text-red-500"
                          />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </section>

      <PermissionGrantFormDialog
        onOpenChange={setCreateDialogOpen}
        onSave={createGrant}
        open={createDialogOpen}
      />

      <Dialog
        onOpenChange={(open) => {
          if (!open) {
            setViewGrant(null);
          }
        }}
        open={viewGrant !== null}
      >
        <DialogContent>
          <DialogHeader className="pe-8">
            <DialogTitle>Permission Grant Details</DialogTitle>
            <DialogDescription>
              Review the selected permission grant and its target.
            </DialogDescription>
          </DialogHeader>
          {viewGrant ? (
            <dl className="grid gap-4 sm:grid-cols-2">
              <DetailValue label="Permission">
                {getPermissionName(viewGrant.permissionId)}
              </DetailValue>
              <DetailValue label="Permission key">
                {getPermissionKey(viewGrant.permissionId) ?? "Not available"}
              </DetailValue>
              <DetailValue label="Target type">
                {viewGrant.target.type === "role" ? "Role" : "User"}
              </DetailValue>
              <DetailValue label="Target">
                {getTargetName(viewGrant.target)}
              </DetailValue>
              <DetailValue label="Organization / scope">
                {getOrganizationName(viewGrant.organizationId)}
              </DetailValue>
              <DetailValue label="Status">
                <RbacStatusBadge status={viewGrant.status} />
              </DetailValue>
              <DetailValue label="Validity period">
                Not specified in mock data
              </DetailValue>
            </dl>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog
        onOpenChange={(open) => {
          if (!open) {
            setPendingRemoval(null);
          }
        }}
        open={pendingRemoval !== null}
      >
        <DialogContent>
          <DialogHeader className="pe-8">
            <DialogTitle>Remove Permission Grant</DialogTitle>
            <DialogDescription>
              Remove the grant for{" "}
              {pendingRemoval
                ? `${getPermissionName(pendingRemoval.permissionId)} on ${getTargetName(pendingRemoval.target)}`
                : "the current mock view"}
              ? This action cannot be undone in this session.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              onClick={() => setPendingRemoval(null)}
              type="button"
              variant="outline"
            >
              Cancel
            </Button>
            <Button
              onClick={removeGrant}
              type="button"
              variant="destructive"
            >
              Remove Grant
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action: ReactNode;
}) {
  return (
    <div className="p-10 text-center" role="status">
      <h2 className="font-medium text-gray-800 dark:text-white/90">{title}</h2>
      <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
        {description}
      </p>
      <div className="mt-4">{action}</div>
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
