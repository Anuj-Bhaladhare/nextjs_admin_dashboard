"use client";

import { Eye, GitBranch, Plus, Search, Trash2 } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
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
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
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
import { Link } from "@/i18n/navigation";

import { useRbacMockState } from "../components/rbac-mock-state-provider";
import { RbacPageHeader } from "../components/rbac-page-header";
import { RbacStatusBadge } from "../components/rbac-status-badge";
import { organizations } from "../mock-data";
import type { RbacRole, RoleInheritance, RbacStatus } from "../types/rbac";

type StatusFilter = RbacStatus | "all";
type OrganizationFilter = string | "all";
type RelationshipErrors = {
  parentRoleId?: string;
  childRoleId?: string;
  organizationId?: string;
  relationship?: string;
};

function getOrganizationName(organizationId: string) {
  return (
    organizations.find((organization) => organization.id === organizationId)
      ?.name ?? "Unknown organization"
  );
}

function wouldCreateCycle(
  parentRoleId: string,
  childRoleId: string,
  relationships: readonly RoleInheritance[],
) {
  const visited = new Set<string>();
  const pendingRoleIds = [childRoleId];

  while (pendingRoleIds.length > 0) {
    const currentRoleId = pendingRoleIds.pop();

    if (!currentRoleId || visited.has(currentRoleId)) {
      continue;
    }

    if (currentRoleId === parentRoleId) {
      return true;
    }

    visited.add(currentRoleId);
    for (const relationship of relationships) {
      if (
        relationship.status === "active" &&
        relationship.parentRoleId === currentRoleId &&
        !visited.has(relationship.childRoleId)
      ) {
        pendingRoleIds.push(relationship.childRoleId);
      }
    }
  }

  return false;
}

function validateRelationship(
  parentRoleId: string,
  childRoleId: string,
  organizationId: string,
  roles: readonly RbacRole[],
  relationships: readonly RoleInheritance[],
): RelationshipErrors {
  const errors: RelationshipErrors = {};

  if (!roles.some((role) => role.id === parentRoleId)) {
    errors.parentRoleId = "Choose a parent role.";
  }
  if (!roles.some((role) => role.id === childRoleId)) {
    errors.childRoleId = "Choose a child role.";
  }
  if (!organizations.some((organization) => organization.id === organizationId)) {
    errors.organizationId = "Choose an organization or scope.";
  }

  if (parentRoleId && childRoleId) {
    if (parentRoleId === childRoleId) {
      errors.relationship = "A role cannot inherit from itself.";
    } else if (
      relationships.some(
        (relationship) =>
          relationship.parentRoleId === parentRoleId &&
          relationship.childRoleId === childRoleId,
      )
    ) {
      errors.relationship =
        "This parent and child relationship already exists.";
    } else if (
      wouldCreateCycle(parentRoleId, childRoleId, relationships)
    ) {
      errors.relationship =
        "This relationship would create a circular inheritance chain.";
    }
  }

  return errors;
}

function RoleInheritanceWorkspace() {
  const { roles, roleInheritances, setRoleInheritances } =
    useRbacMockState();

  function getRoleName(roleId: string) {
    return roles.find((role) => role.id === roleId)?.name ?? "Unknown role";
  }

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [organizationFilter, setOrganizationFilter] =
    useState<OrganizationFilter>("all");
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [parentRoleId, setParentRoleId] = useState("");
  const [childRoleId, setChildRoleId] = useState("");
  const [organizationId, setOrganizationId] = useState("");
  const [formErrors, setFormErrors] = useState<RelationshipErrors>({});
  const [detailsRelationship, setDetailsRelationship] =
    useState<RoleInheritance | null>(null);
  const [pendingRemoval, setPendingRemoval] =
    useState<RoleInheritance | null>(null);

  const filteredRelationships = useMemo(() => {
    const query = search.trim().toLowerCase();

    return roleInheritances.filter((relationship) => {
      const parent = roles.find(
        (role) => role.id === relationship.parentRoleId,
      );
      const child = roles.find((role) => role.id === relationship.childRoleId);
      const matchesSearch =
        !query ||
        [parent?.name, parent?.key, child?.name, child?.key]
          .filter(Boolean)
          .some((value) => value?.toLowerCase().includes(query));
      const matchesStatus =
        statusFilter === "all" || relationship.status === statusFilter;
      const matchesOrganization =
        organizationFilter === "all" ||
        relationship.organizationId === organizationFilter;

      return matchesSearch && matchesStatus && matchesOrganization;
    });
  }, [organizationFilter, roleInheritances, roles, search, statusFilter]);

  function resetForm() {
    setParentRoleId("");
    setChildRoleId("");
    setOrganizationId("");
    setFormErrors({});
  }

  function openAddDialog() {
    resetForm();
    setAddDialogOpen(true);
  }

  function validateCurrentForm() {
    const errors = validateRelationship(
      parentRoleId,
      childRoleId,
      organizationId,
      roles,
      roleInheritances,
    );
    setFormErrors(errors);
    return errors;
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errors = validateCurrentForm();

    if (Object.keys(errors).length > 0) {
      return;
    }

    const newRelationship: RoleInheritance = {
      id: `inheritance-${crypto.randomUUID()}`,
      parentRoleId,
      childRoleId,
      organizationId,
      status: "active",
    };

    setRoleInheritances((current) => [...current, newRelationship]);
    setAddDialogOpen(false);
    toast.success("Inheritance relationship added for this session.");
  }

  function confirmRemoval() {
    if (!pendingRemoval) {
      return;
    }

    if (!roleInheritances.some(({ id }) => id === pendingRemoval.id)) {
      toast.error("This inheritance relationship is no longer available.");
      setPendingRemoval(null);
      return;
    }

    setRoleInheritances((current) =>
      current.filter(({ id }) => id !== pendingRemoval.id),
    );
    setPendingRemoval(null);
    setDetailsRelationship(null);
    toast.success("Inheritance relationship removed for this session.");
  }

  function clearFilters() {
    setSearch("");
    setStatusFilter("all");
    setOrganizationFilter("all");
  }

  return (
    <>
      <RbacPageHeader
        title="Role Inheritance"
        description="Review how child roles receive permissions from parent roles."
        actions={
          <Button onClick={openAddDialog}>
            <Plus aria-hidden="true" />
            Add Inheritance
          </Button>
        }
      />

      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/3">
        <div className="flex flex-col gap-4 border-b border-gray-200 p-4 dark:border-gray-800 sm:p-5">
          <div className="grid gap-3 lg:grid-cols-[minmax(16rem,1fr)_12rem_12rem]">
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-gray-400"
              />
              <Input
                aria-label="Search inheritance relationships"
                className="ps-10"
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search parent or child role..."
                value={search}
              />
            </div>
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
              <SelectTrigger aria-label="Filter by relationship status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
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
              <SelectTrigger aria-label="Filter by organization or scope">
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
          </div>
          <p
            aria-live="polite"
            className="text-sm text-gray-500 dark:text-gray-400"
          >
            Showing {filteredRelationships.length} of {roleInheritances.length}{" "}
            relationships
          </p>
        </div>

        {roleInheritances.length === 0 ? (
          <div className="p-10 text-center" role="status">
            <GitBranch
              aria-hidden="true"
              className="mx-auto size-8 text-gray-400"
            />
            <h2 className="mt-3 font-medium text-gray-800 dark:text-white/90">
              No inheritance relationships
            </h2>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              Add a parent and child role relationship to get started.
            </p>
            <Button className="mt-4" onClick={openAddDialog} size="sm">
              <Plus aria-hidden="true" />
              Add Inheritance
            </Button>
          </div>
        ) : filteredRelationships.length === 0 ? (
          <div className="p-10 text-center" role="status">
            <h2 className="font-medium text-gray-800 dark:text-white/90">
              No matching relationships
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
            <Table className="min-w-[850px] text-left text-sm">
              <TableHeader>
                <TableRow className="border-b border-gray-200 bg-gray-50 dark:border-gray-800 dark:bg-gray-900/40">
                  {[
                    "Parent Role",
                    "Child Role",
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
                {filteredRelationships.map((relationship) => (
                  <TableRow
                    className="border-b border-gray-100 last:border-b-0 dark:border-gray-800"
                    key={relationship.id}
                  >
                    <TableCell className="px-5 py-4">
                      <Link
                        className="font-medium text-brand-500 hover:underline dark:text-brand-400"
                        href={`/role-permission-management/roles/${relationship.parentRoleId}`}
                      >
                        {getRoleName(relationship.parentRoleId)}
                      </Link>
                    </TableCell>
                    <TableCell className="px-5 py-4">
                      <Link
                        className="font-medium text-brand-500 hover:underline dark:text-brand-400"
                        href={`/role-permission-management/roles/${relationship.childRoleId}`}
                      >
                        {getRoleName(relationship.childRoleId)}
                      </Link>
                    </TableCell>
                    <TableCell className="px-5 py-4 text-gray-600 dark:text-gray-300">
                      {getOrganizationName(relationship.organizationId)}
                    </TableCell>
                    <TableCell className="px-5 py-4">
                      <RbacStatusBadge status={relationship.status} />
                    </TableCell>
                    <TableCell className="px-5 py-4">
                      <div className="flex items-center gap-1">
                        <Button
                          aria-label={`View ${getRoleName(relationship.parentRoleId)} to ${getRoleName(relationship.childRoleId)} relationship`}
                          onClick={() =>
                            setDetailsRelationship(relationship)
                          }
                          size="icon-sm"
                          title="View Details"
                          variant="ghost"
                        >
                          <Eye aria-hidden="true" className="size-4" />
                        </Button>
                        <Button
                          aria-label={`Remove inheritance from ${getRoleName(relationship.parentRoleId)} to ${getRoleName(relationship.childRoleId)}`}
                          onClick={() => setPendingRemoval(relationship)}
                          size="icon-sm"
                          title="Remove Inheritance"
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

      <Dialog
        onOpenChange={(open) => {
          setAddDialogOpen(open);
          if (!open) {
            resetForm();
          }
        }}
        open={addDialogOpen}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader className="pe-8">
            <DialogTitle>Add Inheritance</DialogTitle>
            <DialogDescription>
              Choose the parent role and child role. The child receives
              permissions from the parent through this relationship.
            </DialogDescription>
          </DialogHeader>

          <form
            className="space-y-5"
            noValidate
            onSubmit={handleSubmit}
          >
            {formErrors.relationship ? (
              <p
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
                role="alert"
              >
                {formErrors.relationship}
              </p>
            ) : null}
            <Field data-invalid={Boolean(formErrors.parentRoleId)}>
              <FieldLabel htmlFor="inheritance-parent-role">
                Parent Role <span className="text-red-500">*</span>
              </FieldLabel>
              <Select
                onValueChange={(value) => {
                  if (typeof value === "string") {
                    setParentRoleId(value);
                  }
                }}
                value={parentRoleId || null}
              >
                <SelectTrigger
                  aria-invalid={Boolean(formErrors.parentRoleId)}
                  id="inheritance-parent-role"
                >
                  <SelectValue placeholder="Select a parent role" />
                </SelectTrigger>
                <SelectContent>
                  {roles.map((role) => (
                    <SelectItem key={role.id} value={role.id}>
                      {role.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldError>{formErrors.parentRoleId}</FieldError>
            </Field>

            <Field data-invalid={Boolean(formErrors.childRoleId)}>
              <FieldLabel htmlFor="inheritance-child-role">
                Child Role <span className="text-red-500">*</span>
              </FieldLabel>
              <Select
                onValueChange={(value) => {
                  if (typeof value === "string") {
                    setChildRoleId(value);
                  }
                }}
                value={childRoleId || null}
              >
                <SelectTrigger
                  aria-invalid={Boolean(formErrors.childRoleId)}
                  id="inheritance-child-role"
                >
                  <SelectValue placeholder="Select a child role" />
                </SelectTrigger>
                <SelectContent>
                  {roles.map((role) => (
                    <SelectItem key={role.id} value={role.id}>
                      {role.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldError>{formErrors.childRoleId}</FieldError>
            </Field>

            <Field data-invalid={Boolean(formErrors.organizationId)}>
              <FieldLabel htmlFor="inheritance-organization">
                Organization / Scope{" "}
                <span className="text-red-500">*</span>
              </FieldLabel>
              <Select
                onValueChange={(value) => {
                  if (typeof value === "string") {
                    setOrganizationId(value);
                  }
                }}
                value={organizationId || null}
              >
                <SelectTrigger
                  aria-invalid={Boolean(formErrors.organizationId)}
                  id="inheritance-organization"
                >
                  <SelectValue placeholder="Select an organization or scope" />
                </SelectTrigger>
                <SelectContent>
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
              <FieldError>{formErrors.organizationId}</FieldError>
            </Field>

            <DialogFooter className="mx-0 mb-0 gap-3 p-0 pt-2 sm:justify-end">
              <Button
                onClick={() => setAddDialogOpen(false)}
                type="button"
                variant="outline"
              >
                Cancel
              </Button>
              <Button
                onClick={validateCurrentForm}
                type="button"
                variant="outline"
              >
                Validate
              </Button>
              <Button type="submit">Add Relationship</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        onOpenChange={(open) => {
          if (!open) {
            setDetailsRelationship(null);
          }
        }}
        open={detailsRelationship !== null}
      >
        <DialogContent>
          <DialogHeader className="pe-8">
            <DialogTitle>Inheritance Details</DialogTitle>
            <DialogDescription>
              The child role receives permissions from its parent role.
            </DialogDescription>
          </DialogHeader>
          {detailsRelationship ? (
            <dl className="grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium text-gray-500 dark:text-gray-400">
                  Parent Role
                </dt>
                <dd className="mt-1 text-sm">
                  <Link
                    className="text-brand-500 hover:underline dark:text-brand-400"
                    href={`/role-permission-management/roles/${detailsRelationship.parentRoleId}`}
                  >
                    {getRoleName(detailsRelationship.parentRoleId)}
                  </Link>
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-gray-500 dark:text-gray-400">
                  Child Role
                </dt>
                <dd className="mt-1 text-sm">
                  <Link
                    className="text-brand-500 hover:underline dark:text-brand-400"
                    href={`/role-permission-management/roles/${detailsRelationship.childRoleId}`}
                  >
                    {getRoleName(detailsRelationship.childRoleId)}
                  </Link>
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-gray-500 dark:text-gray-400">
                  Organization / Scope
                </dt>
                <dd className="mt-1 text-sm text-gray-800 dark:text-gray-200">
                  {getOrganizationName(detailsRelationship.organizationId)}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-gray-500 dark:text-gray-400">
                  Status
                </dt>
                <dd className="mt-1">
                  <RbacStatusBadge status={detailsRelationship.status} />
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-medium text-gray-500 dark:text-gray-400">
                  Relationship ID
                </dt>
                <dd className="mt-1 font-mono text-xs text-gray-600 dark:text-gray-300">
                  {detailsRelationship.id}
                </dd>
              </div>
            </dl>
          ) : null}
          <DialogFooter>
            <Button
              onClick={() => setDetailsRelationship(null)}
              type="button"
              variant="outline"
            >
              Close
            </Button>
          </DialogFooter>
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
            <DialogTitle>Remove Inheritance</DialogTitle>
            <DialogDescription>
              Remove permission inheritance from{" "}
              <strong>{getRoleName(pendingRemoval?.parentRoleId ?? "")}</strong>{" "}
              to{" "}
              <strong>{getRoleName(pendingRemoval?.childRoleId ?? "")}</strong>?
              This only updates the current session’s mock data.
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
              onClick={confirmRemoval}
              type="button"
              variant="destructive"
            >
              Remove Relationship
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default function RoleInheritancePage() {
  return <RoleInheritanceWorkspace />;
}
