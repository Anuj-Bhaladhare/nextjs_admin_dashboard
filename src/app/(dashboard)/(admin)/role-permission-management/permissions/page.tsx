"use client";

import {
  Eye,
  List,
  Pencil,
  Power,
  Plus,
  Search,
  Tags,
} from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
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
import { Textarea } from "@/components/ui/textarea";

import { RbacPageHeader } from "../components/rbac-page-header";
import { useRbacMockState } from "../components/rbac-mock-state-provider";
import { RbacStatusBadge } from "../components/rbac-status-badge";
import type { RbacPermission, RbacStatus } from "../types/rbac";

type StatusFilter = RbacStatus | "all";
type ModuleFilter = string | "all";
type ViewMode = "table" | "catalog";
type FormDialogState =
  | { mode: "create" }
  | { mode: "edit"; permissionId: string }
  | null;
type PermissionFormValues = Pick<
  RbacPermission,
  "name" | "key" | "moduleId" | "description"
>;
type PermissionFormErrors = Partial<
  Record<keyof PermissionFormValues, string>
>;

const EMPTY_FORM: PermissionFormValues = {
  name: "",
  key: "",
  moduleId: "",
  description: "",
};

export default function PermissionsPage() {
  const {
    modules,
    permissions,
    setPermissions,
    roles,
    directRolePermissions,
  } = useRbacMockState();
  const [search, setSearch] = useState("");
  const [moduleFilter, setModuleFilter] = useState<ModuleFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [viewMode, setViewMode] = useState<ViewMode>("table");
  const [formDialog, setFormDialog] = useState<FormDialogState>(null);
  const [formValues, setFormValues] =
    useState<PermissionFormValues>(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState<PermissionFormErrors>({});
  const [statusTargetId, setStatusTargetId] = useState<string | null>(null);
  const [rolesTargetId, setRolesTargetId] = useState<string | null>(null);

  const filteredPermissions = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    return permissions.filter((permission) => {
      const matchesSearch =
        normalizedSearch.length === 0 ||
        [
          permission.name,
          permission.key,
          permission.description,
        ].some((value) => value.toLowerCase().includes(normalizedSearch));
      const matchesModule =
        moduleFilter === "all" || permission.moduleId === moduleFilter;
      const matchesStatus =
        statusFilter === "all" || permission.status === statusFilter;

      return matchesSearch && matchesModule && matchesStatus;
    });
  }, [moduleFilter, permissions, search, statusFilter]);

  const groupedPermissions = useMemo(
    () =>
      modules
        .map((moduleRecord) => ({
          module: moduleRecord,
          permissions: filteredPermissions.filter(
            (permission) => permission.moduleId === moduleRecord.id,
          ),
        }))
        .filter((group) => group.permissions.length > 0),
    [filteredPermissions, modules],
  );

  const editingPermissionId =
    formDialog?.mode === "edit" ? formDialog.permissionId : null;
  const statusTarget =
    permissions.find((permission) => permission.id === statusTargetId) ?? null;
  const rolesTarget =
    permissions.find((permission) => permission.id === rolesTargetId) ?? null;
  const assignedRoles = rolesTarget
    ? directRolePermissions.flatMap((assignment) => {
        if (assignment.permissionId !== rolesTarget.id) {
          return [];
        }

        const role = roles.find((candidate) => candidate.id === assignment.roleId);
        return role ? [role] : [];
      })
    : [];
  const formTitle =
    formDialog?.mode === "edit" ? "Edit Permission" : "Create Permission";

  function openCreateDialog() {
    setFormValues({
      ...EMPTY_FORM,
      moduleId: modules[0]?.id ?? "",
    });
    setFormErrors({});
    setFormDialog({ mode: "create" });
  }

  function openEditDialog(permission: RbacPermission) {
    setFormValues({
      name: permission.name,
      key: permission.key,
      moduleId: permission.moduleId,
      description: permission.description,
    });
    setFormErrors({});
    setFormDialog({ mode: "edit", permissionId: permission.id });
  }

  function closeFormDialog() {
    setFormDialog(null);
    setFormErrors({});
  }

  function validateForm(): PermissionFormErrors {
    const errors: PermissionFormErrors = {};
    const normalizedKey = formValues.key.trim().toLowerCase();

    if (!formValues.name.trim()) {
      errors.name = "Enter a permission name.";
    }

    if (!normalizedKey) {
      errors.key = "Enter a permission key.";
    } else if (
      permissions.some(
        (permission) =>
          permission.id !== editingPermissionId &&
          permission.key.trim().toLowerCase() === normalizedKey,
      )
    ) {
      errors.key = "A permission with this key already exists.";
    }

    if (!modules.some((moduleRecord) => moduleRecord.id === formValues.moduleId)) {
      errors.moduleId = "Choose a valid module.";
    }

    return errors;
  }

  function handleSavePermission(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!formDialog) {
      return;
    }

    const errors = validateForm();
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    const values: PermissionFormValues = {
      name: formValues.name.trim(),
      key: formValues.key.trim(),
      moduleId: formValues.moduleId,
      description: formValues.description.trim(),
    };

    if (formDialog.mode === "create") {
      setPermissions((current) => [
        ...current,
        {
          id: `permission-custom-${crypto.randomUUID()}`,
          ...values,
          status: "active",
        },
      ]);
      toast.success("Permission added for this session.");
    } else {
      setPermissions((current) =>
        current.map((permission) =>
          permission.id === formDialog.permissionId
            ? {
                ...permission,
                name: values.name,
                description: values.description,
              }
            : permission,
        ),
      );
      toast.success("Permission updated for this session.");
    }

    closeFormDialog();
  }

  function confirmStatusChange() {
    if (!statusTarget) {
      return;
    }

    const nextStatus: RbacStatus =
      statusTarget.status === "active" ? "inactive" : "active";
    setPermissions((current) =>
      current.map((permission) =>
        permission.id === statusTarget.id
          ? { ...permission, status: nextStatus }
          : permission,
      ),
    );
    toast.success(
      `${statusTarget.name} is now ${nextStatus} for this session.`,
    );
    setStatusTargetId(null);
  }

  function clearFilters() {
    setSearch("");
    setModuleFilter("all");
    setStatusFilter("all");
  }

  return (
    <>
      <RbacPageHeader
        title="Permissions"
        description="Define the actions available within each application module."
        actions={
          <Button onClick={openCreateDialog}>
            <Plus aria-hidden="true" />
            Create Permission
          </Button>
        }
      />

      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/3">
        <div className="flex flex-col gap-4 border-b border-gray-200 p-4 dark:border-gray-800 sm:p-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative w-full sm:w-72">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-gray-400"
                />
                <Input
                  aria-label="Search permissions"
                  className="ps-10"
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search permissions..."
                  value={search}
                />
              </div>
              <Select
                onValueChange={(value) => {
                  if (typeof value === "string") {
                    setModuleFilter(value);
                  }
                }}
                value={moduleFilter}
              >
                <SelectTrigger
                  aria-label="Filter permissions by module"
                  className="w-full sm:w-56"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All modules</SelectItem>
                  {modules.map((moduleRecord) => (
                    <SelectItem key={moduleRecord.id} value={moduleRecord.id}>
                      {moduleRecord.name}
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
                <SelectTrigger
                  aria-label="Filter permissions by status"
                  className="w-full sm:w-44"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
              <p
                aria-live="polite"
                className="text-sm text-gray-500 dark:text-gray-400"
              >
                Showing {filteredPermissions.length} of {permissions.length}{" "}
                permissions
              </p>
              <div className="flex items-center rounded-lg border border-gray-200 p-1 dark:border-gray-700">
                <Button
                  aria-pressed={viewMode === "table"}
                  aria-label="Permission table view"
                  className="gap-1.5"
                  onClick={() => setViewMode("table")}
                  size="sm"
                  variant={viewMode === "table" ? "default" : "ghost"}
                >
                  <List aria-hidden="true" className="size-4" />
                  Table
                </Button>
                <Button
                  aria-pressed={viewMode === "catalog"}
                  aria-label="Permission catalog view"
                  className="gap-1.5"
                  onClick={() => setViewMode("catalog")}
                  size="sm"
                  variant={viewMode === "catalog" ? "default" : "ghost"}
                >
                  <Tags aria-hidden="true" className="size-4" />
                  Catalog
                </Button>
              </div>
            </div>
          </div>
        </div>

        {permissions.length === 0 ? (
          <div className="p-10 text-center" role="status">
            <h2 className="font-medium text-gray-800 dark:text-white/90">
              No permissions yet
            </h2>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              Create a permission to start defining available actions.
            </p>
            <Button className="mt-4" onClick={openCreateDialog} size="sm">
              <Plus aria-hidden="true" />
              Create Permission
            </Button>
          </div>
        ) : filteredPermissions.length === 0 ? (
          <div className="p-10 text-center" role="status">
            <h2 className="font-medium text-gray-800 dark:text-white/90">
              No matching permissions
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
        ) : viewMode === "table" ? (
          <div className="overflow-x-auto">
            <Table className="min-w-[1050px] text-left text-sm">
              <TableHeader>
                <TableRow className="border-b border-gray-200 bg-gray-50 dark:border-gray-800 dark:bg-gray-900/40">
                  {[
                    "Permission",
                    "Key",
                    "Module",
                    "Description",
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
                {filteredPermissions.map((permission) => {
                  const moduleName =
                    modules.find(
                      (moduleRecord) =>
                        moduleRecord.id === permission.moduleId,
                    )?.name ?? "Unknown module";

                  return (
                    <TableRow
                      className="border-b border-gray-100 last:border-b-0 dark:border-gray-800"
                      key={permission.id}
                    >
                      <TableCell className="px-5 py-4 font-medium text-gray-800 dark:text-white/90">
                        {permission.name}
                      </TableCell>
                      <TableCell className="px-5 py-4 font-mono text-xs text-gray-600 dark:text-gray-300">
                        {permission.key}
                      </TableCell>
                      <TableCell className="px-5 py-4 text-gray-600 dark:text-gray-300">
                        {moduleName}
                      </TableCell>
                      <TableCell
                        className="max-w-xs truncate px-5 py-4 text-gray-500 dark:text-gray-400"
                        title={permission.description}
                      >
                        {permission.description || "—"}
                      </TableCell>
                      <TableCell className="px-5 py-4">
                        <RbacStatusBadge status={permission.status} />
                      </TableCell>
                      <TableCell className="px-5 py-4">
                        <div className="flex items-center gap-1">
                          <Button
                            aria-label={`View roles for ${permission.name}`}
                            onClick={() => setRolesTargetId(permission.id)}
                            size="icon-sm"
                            title="View Roles"
                            variant="ghost"
                          >
                            <Eye aria-hidden="true" className="size-4" />
                          </Button>
                          <Button
                            aria-label={`Edit ${permission.name}`}
                            onClick={() => openEditDialog(permission)}
                            size="icon-sm"
                            title="Edit Permission"
                            variant="ghost"
                          >
                            <Pencil aria-hidden="true" className="size-4" />
                          </Button>
                          <Button
                            aria-label={`${permission.status === "active" ? "Deactivate" : "Activate"} ${permission.name}`}
                            onClick={() => setStatusTargetId(permission.id)}
                            size="icon-sm"
                            title={
                              permission.status === "active"
                                ? "Deactivate Permission"
                                : "Activate Permission"
                            }
                            variant="ghost"
                          >
                            <Power aria-hidden="true" className="size-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        ) : (
          <div className="space-y-4 p-4 sm:p-5">
            {groupedPermissions.map(({ module, permissions: modulePermissions }) => (
              <section
                className="overflow-hidden rounded-lg border border-gray-200 dark:border-gray-800"
                key={module.id}
              >
                <div className="flex flex-wrap items-center justify-between gap-3 bg-gray-50 px-4 py-3 dark:bg-gray-900/40">
                  <div>
                    <h2 className="font-semibold text-gray-800 dark:text-white/90">
                      {module.name}
                    </h2>
                    <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                      {module.key}
                    </p>
                  </div>
                  <Badge
                    color={module.status === "active" ? "success" : "gray"}
                    size="sm"
                    variant="light"
                  >
                    {modulePermissions.length}{" "}
                    {modulePermissions.length === 1
                      ? "permission"
                      : "permissions"}
                  </Badge>
                </div>
                <ul className="divide-y divide-gray-100 dark:divide-gray-800">
                  {modulePermissions.map((permission) => (
                    <li
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                      key={permission.id}
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-gray-800 dark:text-white/90">
                          {permission.name}
                        </p>
                        <p className="mt-0.5 font-mono text-xs text-gray-500 dark:text-gray-400">
                          {permission.key}
                        </p>
                        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                          {permission.description || "No description provided."}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <RbacStatusBadge status={permission.status} />
                        <Button
                          aria-label={`View roles for ${permission.name}`}
                          onClick={() => setRolesTargetId(permission.id)}
                          size="icon-sm"
                          title="View Roles"
                          variant="ghost"
                        >
                          <Eye aria-hidden="true" className="size-4" />
                        </Button>
                        <Button
                          aria-label={`Edit ${permission.name}`}
                          onClick={() => openEditDialog(permission)}
                          size="icon-sm"
                          title="Edit Permission"
                          variant="ghost"
                        >
                          <Pencil aria-hidden="true" className="size-4" />
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </section>

      <Dialog
        onOpenChange={(open) => {
          if (!open) {
            closeFormDialog();
          }
        }}
        open={formDialog !== null}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader className="pe-8">
            <DialogTitle>{formTitle}</DialogTitle>
            <DialogDescription>
              {formDialog?.mode === "edit"
                ? "Update this permission's display name and description."
                : "Add an action to the permission catalog for a module."}
            </DialogDescription>
          </DialogHeader>

          <form
            className="space-y-5"
            noValidate
            onSubmit={handleSavePermission}
          >
            {Object.keys(formErrors).length > 0 ? (
              <p
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
                role="alert"
              >
                Review the highlighted fields before saving.
              </p>
            ) : null}

            <div className="grid gap-5 sm:grid-cols-2">
              <Field data-invalid={Boolean(formErrors.name)}>
                <FieldLabel htmlFor="rbac-permission-name">
                  Permission Name <span className="text-red-500">*</span>
                </FieldLabel>
                <Input
                  aria-invalid={Boolean(formErrors.name)}
                  id="rbac-permission-name"
                  onChange={(event) =>
                    setFormValues((current) => ({
                      ...current,
                      name: event.target.value,
                    }))
                  }
                  placeholder="e.g. View Access Logs"
                  value={formValues.name}
                />
                <FieldError>{formErrors.name}</FieldError>
              </Field>

              <Field data-invalid={Boolean(formErrors.key)}>
                <FieldLabel htmlFor="rbac-permission-key">
                  Permission Key <span className="text-red-500">*</span>
                </FieldLabel>
                <Input
                  aria-invalid={Boolean(formErrors.key)}
                  disabled={formDialog?.mode === "edit"}
                  id="rbac-permission-key"
                  onChange={(event) =>
                    setFormValues((current) => ({
                      ...current,
                      key: event.target.value,
                    }))
                  }
                  placeholder="e.g. audit.view"
                  value={formValues.key}
                />
                <FieldError>{formErrors.key}</FieldError>
                {formDialog?.mode === "edit" ? (
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Permission keys are read-only after creation.
                  </p>
                ) : null}
              </Field>
            </div>

            <Field data-invalid={Boolean(formErrors.moduleId)}>
              <FieldLabel htmlFor="rbac-permission-module">
                Module <span className="text-red-500">*</span>
              </FieldLabel>
              <Select
                onValueChange={(value) => {
                  if (typeof value === "string") {
                    setFormValues((current) => ({
                      ...current,
                      moduleId: value,
                    }));
                  }
                }}
                value={formValues.moduleId || null}
              >
                <SelectTrigger
                  aria-invalid={Boolean(formErrors.moduleId)}
                  disabled={formDialog?.mode === "edit"}
                  id="rbac-permission-module"
                >
                  <SelectValue placeholder="Select a module" />
                </SelectTrigger>
                <SelectContent>
                  {modules.map((moduleRecord) => (
                    <SelectItem key={moduleRecord.id} value={moduleRecord.id}>
                      {moduleRecord.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldError>{formErrors.moduleId}</FieldError>
              {formDialog?.mode === "edit" ? (
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  A permission&apos;s module is read-only after creation.
                </p>
              ) : null}
            </Field>

            <Field>
              <FieldLabel htmlFor="rbac-permission-description">
                Description
              </FieldLabel>
              <Textarea
                id="rbac-permission-description"
                onChange={(event) =>
                  setFormValues((current) => ({
                    ...current,
                    description: event.target.value,
                  }))
                }
                placeholder="Describe the action this permission represents."
                rows={3}
                value={formValues.description}
              />
            </Field>

            <DialogFooter className="mx-0 mb-0 gap-3 p-0 pt-2 sm:justify-end">
              <Button
                onClick={closeFormDialog}
                type="button"
                variant="outline"
              >
                Cancel
              </Button>
              <Button type="submit">
                {formDialog?.mode === "edit"
                  ? "Save Changes"
                  : "Create Permission"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        onOpenChange={(open) => {
          if (!open) {
            setStatusTargetId(null);
          }
        }}
        open={statusTarget !== null}
      >
        <DialogContent>
          <DialogHeader className="pe-8">
            <DialogTitle>
              {statusTarget?.status === "active"
                ? "Deactivate Permission"
                : "Activate Permission"}
            </DialogTitle>
            <DialogDescription>
              {statusTarget?.status === "active"
                ? `Deactivate ${statusTarget.name}? It will be marked inactive in this session.`
                : `Activate ${statusTarget?.name ?? "this permission"} for this session?`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              onClick={() => setStatusTargetId(null)}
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

      <Dialog
        onOpenChange={(open) => {
          if (!open) {
            setRolesTargetId(null);
          }
        }}
        open={rolesTarget !== null}
      >
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader className="pe-8">
            <DialogTitle>
              {rolesTarget ? `Roles — ${rolesTarget.name}` : "Permission Roles"}
            </DialogTitle>
            <DialogDescription>
              Roles with a direct assignment to this permission.
            </DialogDescription>
          </DialogHeader>

          {assignedRoles.length > 0 ? (
            <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-800">
              <Table className="min-w-[480px] text-left text-sm">
                <TableHeader>
                  <TableRow className="border-b border-gray-200 bg-gray-50 dark:border-gray-800 dark:bg-gray-900/40">
                    {["Role", "Type", "Status"].map((heading) => (
                      <TableCell
                        className="px-4 py-3 text-xs font-medium text-gray-500 uppercase dark:text-gray-400"
                        isHeader
                        key={heading}
                      >
                        {heading}
                      </TableCell>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {assignedRoles.map((role) => (
                    <TableRow
                      className="border-b border-gray-100 last:border-b-0 dark:border-gray-800"
                      key={role.id}
                    >
                      <TableCell className="px-4 py-3">
                        <span className="block font-medium text-gray-800 dark:text-white/90">
                          {role.name}
                        </span>
                        <span className="mt-0.5 block font-mono text-xs text-gray-500 dark:text-gray-400">
                          {role.key}
                        </span>
                      </TableCell>
                      <TableCell className="px-4 py-3">
                        <Badge
                          color={role.type === "system" ? "primary" : "gray"}
                          size="sm"
                          variant="light"
                        >
                          {role.type === "system" ? "System" : "Custom"}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-4 py-3">
                        <RbacStatusBadge status={role.status} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <div
              className="rounded-lg border border-dashed border-gray-300 px-5 py-8 text-center dark:border-gray-700"
              role="status"
            >
              <p className="font-medium text-gray-700 dark:text-gray-200">
                No roles assigned
              </p>
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                No direct role assignments reference this permission.
              </p>
            </div>
          )}

          <DialogFooter>
            <Button
              onClick={() => setRolesTargetId(null)}
              type="button"
              variant="outline"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
