"use client";

import { Eye, Pencil, Plus, Search, Trash2 } from "lucide-react";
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
import { organizations } from "../../mock-data";
import type { Delegation, RbacStatus } from "../../types/rbac";
import {
  DelegationFormDialog,
  type DelegationFormValues,
} from "./delegation-form-dialog";

type StatusFilter = RbacStatus | "all";
type FormDialogState =
  | { mode: "create" }
  | { mode: "edit"; delegationId: string }
  | null;

export function DelegationsPanel() {
  const {
    delegations,
    setDelegations,
    roles,
    permissions,
  } = useRbacMockState();

  const getRoleName = useCallback(
    (roleId: string) =>
      roles.find((role) => role.id === roleId)?.name ?? "Unknown role",
    [roles],
  );

  function getOrganizationName(organizationId: string) {
    return (
      organizations.find((organization) => organization.id === organizationId)
        ?.name ?? "Unknown organization"
    );
  }

  const getPermissionNames = useCallback(
    (permissionIds: string[]) =>
      permissionIds.map(
        (permissionId) =>
          permissions.find((permission) => permission.id === permissionId)
            ?.name ?? "Unknown permission",
      ),
    [permissions],
  );

  const [search, setSearch] = useState("");
  const [organizationFilter, setOrganizationFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [formDialog, setFormDialog] = useState<FormDialogState>(null);
  const [viewDelegation, setViewDelegation] = useState<Delegation | null>(null);
  const [pendingRemoval, setPendingRemoval] = useState<Delegation | null>(null);

  const filteredDelegations = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    return delegations.filter((delegation) => {
      const searchableText = [
        getRoleName(delegation.sourceRoleId),
        getRoleName(delegation.targetRoleId),
        getOrganizationName(delegation.organizationId),
        ...getPermissionNames(delegation.permissionIds),
      ]
        .join(" ")
        .toLowerCase();
      const matchesSearch =
        normalizedSearch.length === 0 ||
        searchableText.includes(normalizedSearch);
      const matchesOrganization =
        organizationFilter === "all" ||
        delegation.organizationId === organizationFilter;
      const matchesStatus =
        statusFilter === "all" || delegation.status === statusFilter;

      return matchesSearch && matchesOrganization && matchesStatus;
    });
  }, [
    delegations,
    getPermissionNames,
    getRoleName,
    organizationFilter,
    search,
    statusFilter,
  ]);

  const editingDelegation =
    formDialog?.mode === "edit"
      ? delegations.find(
          (delegation) => delegation.id === formDialog.delegationId,
        )
      : undefined;

  function saveDelegation(values: DelegationFormValues) {
    if (formDialog?.mode === "edit") {
      const existing = delegations.find(
        (delegation) => delegation.id === formDialog.delegationId,
      );
      if (!existing) {
        toast.error("The selected delegation is no longer available.");
        return;
      }

      setDelegations((current) =>
        current.map((delegation) =>
          delegation.id === existing.id
            ? { ...delegation, ...values }
            : delegation,
        ),
      );
      toast.success("Delegation updated for this session.");
      return;
    }

    if (formDialog?.mode !== "create") {
      return;
    }

    const delegation: Delegation = {
      id: `delegation-${crypto.randomUUID()}`,
      ...values,
      status: "active",
    };
    setDelegations((current) => [...current, delegation]);
    toast.success("Delegation created for this session.");
  }

  function removeDelegation() {
    if (!pendingRemoval) {
      return;
    }

    const exists = delegations.some(
      (delegation) => delegation.id === pendingRemoval.id,
    );
    if (!exists) {
      toast.error("The selected delegation is no longer available.");
      setPendingRemoval(null);
      return;
    }

    setDelegations((current) =>
      current.filter((delegation) => delegation.id !== pendingRemoval.id),
    );
    toast.success("Delegation removed for this session.");
    setPendingRemoval(null);
  }

  function clearFilters() {
    setSearch("");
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
                aria-label="Search delegations"
                className="ps-10"
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search roles, scope, or capabilities..."
                value={search}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:w-auto lg:min-w-[26rem]">
              <Select
                onValueChange={(value) => {
                  if (typeof value === "string") {
                    setOrganizationFilter(value);
                  }
                }}
                value={organizationFilter}
              >
                <SelectTrigger aria-label="Filter delegations by organization">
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
                <SelectTrigger aria-label="Filter delegations by status">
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
              Showing {filteredDelegations.length} of {delegations.length}{" "}
              delegations
            </p>
            <Button onClick={() => setFormDialog({ mode: "create" })}>
              <Plus aria-hidden="true" />
              Create Delegation
            </Button>
          </div>
        </div>

        {delegations.length === 0 ? (
          <EmptyState
            title="No delegations yet"
            description="Create a delegation to let one role act with selected capabilities from another role."
            action={
              <Button onClick={() => setFormDialog({ mode: "create" })}>
                <Plus aria-hidden="true" />
                Create Delegation
              </Button>
            }
          />
        ) : filteredDelegations.length === 0 ? (
          <EmptyState
            title="No matching delegations"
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
                    "Source Role",
                    "Target Role",
                    "Organization / Scope",
                    "Capabilities",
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
                {filteredDelegations.map((delegation) => (
                  <TableRow
                    className="border-b border-gray-100 last:border-b-0 dark:border-gray-800"
                    key={delegation.id}
                  >
                    <TableCell className="px-5 py-4 font-medium text-gray-800 dark:text-white/90">
                      {getRoleName(delegation.sourceRoleId)}
                    </TableCell>
                    <TableCell className="px-5 py-4 text-gray-600 dark:text-gray-300">
                      {getRoleName(delegation.targetRoleId)}
                    </TableCell>
                    <TableCell className="px-5 py-4 text-gray-600 dark:text-gray-300">
                      {getOrganizationName(delegation.organizationId)}
                    </TableCell>
                    <TableCell className="px-5 py-4 text-gray-600 dark:text-gray-300">
                      {delegation.permissionIds.length}{" "}
                      {delegation.permissionIds.length === 1
                        ? "capability"
                        : "capabilities"}
                    </TableCell>
                    <TableCell className="px-5 py-4">
                      <RbacStatusBadge status={delegation.status} />
                    </TableCell>
                    <TableCell className="px-5 py-4">
                      <div className="flex items-center gap-1">
                        <Button
                          aria-label={`View delegation from ${getRoleName(delegation.sourceRoleId)} to ${getRoleName(delegation.targetRoleId)}`}
                          onClick={() => setViewDelegation(delegation)}
                          size="icon-sm"
                          title="View Delegation"
                          variant="ghost"
                        >
                          <Eye aria-hidden="true" className="size-4" />
                        </Button>
                        <Button
                          aria-label={`Edit delegation from ${getRoleName(delegation.sourceRoleId)} to ${getRoleName(delegation.targetRoleId)}`}
                          onClick={() =>
                            setFormDialog({
                              mode: "edit",
                              delegationId: delegation.id,
                            })
                          }
                          size="icon-sm"
                          title="Edit Delegation"
                          variant="ghost"
                        >
                          <Pencil aria-hidden="true" className="size-4" />
                        </Button>
                        <Button
                          aria-label={`Remove delegation from ${getRoleName(delegation.sourceRoleId)} to ${getRoleName(delegation.targetRoleId)}`}
                          onClick={() => setPendingRemoval(delegation)}
                          size="icon-sm"
                          title="Remove Delegation"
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

      <DelegationFormDialog
        delegation={editingDelegation}
        key={
          formDialog?.mode === "edit"
            ? `edit-${formDialog.delegationId}`
            : formDialog?.mode ?? "closed"
        }
        mode={formDialog?.mode ?? "create"}
        onOpenChange={(open) => {
          if (!open) {
            setFormDialog(null);
          }
        }}
        onSave={saveDelegation}
        open={formDialog !== null}
      />

      <Dialog
        onOpenChange={(open) => {
          if (!open) {
            setViewDelegation(null);
          }
        }}
        open={viewDelegation !== null}
      >
        <DialogContent>
          <DialogHeader className="pe-8">
            <DialogTitle>Delegation Details</DialogTitle>
            <DialogDescription>
              Review the selected role delegation and its capabilities.
            </DialogDescription>
          </DialogHeader>
          {viewDelegation ? (
            <dl className="grid gap-4 sm:grid-cols-2">
              <DetailValue label="Source role">
                {getRoleName(viewDelegation.sourceRoleId)}
              </DetailValue>
              <DetailValue label="Target role">
                {getRoleName(viewDelegation.targetRoleId)}
              </DetailValue>
              <DetailValue label="Organization / scope">
                {getOrganizationName(viewDelegation.organizationId)}
              </DetailValue>
              <DetailValue label="Status">
                <RbacStatusBadge status={viewDelegation.status} />
              </DetailValue>
              <div className="sm:col-span-2">
                <dt className="text-xs font-medium text-gray-500 dark:text-gray-400">
                  Capabilities
                </dt>
                <dd className="mt-2">
                  {getPermissionNames(viewDelegation.permissionIds).length ? (
                    <ul className="space-y-1 text-sm text-gray-700 dark:text-gray-200">
                      {getPermissionNames(viewDelegation.permissionIds).map(
                        (name, index) => (
                          <li key={`${viewDelegation.id}-${index}`}>{name}</li>
                        ),
                      )}
                    </ul>
                  ) : (
                    <span className="text-sm text-gray-500 dark:text-gray-400">
                      No capabilities selected.
                    </span>
                  )}
                </dd>
              </div>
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
            <DialogTitle>Remove Delegation</DialogTitle>
            <DialogDescription>
              Remove the delegation from{" "}
              {pendingRemoval
                ? `${getRoleName(pendingRemoval.sourceRoleId)} to ${getRoleName(pendingRemoval.targetRoleId)}`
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
              onClick={removeDelegation}
              type="button"
              variant="destructive"
            >
              Remove Delegation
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
