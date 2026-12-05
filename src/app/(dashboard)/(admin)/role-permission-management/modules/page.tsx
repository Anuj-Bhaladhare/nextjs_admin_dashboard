"use client";

import {
  CornerDownRight,
  Eye,
  FolderTree,
  List,
  Pencil,
  Power,
  Plus,
  Search,
} from "lucide-react";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";

import { RbacPageHeader } from "../components/rbac-page-header";
import { useRbacMockState } from "../components/rbac-mock-state-provider";
import { RbacStatusBadge } from "../components/rbac-status-badge";
import type { RbacModule, RbacStatus } from "../types/rbac";

type StatusFilter = RbacStatus | "all";
type ViewMode = "table" | "hierarchy";
type ModuleFormValues = Pick<
  RbacModule,
  "name" | "key" | "description" | "parentModuleId"
>;
type ModuleFormErrors = Partial<Record<keyof ModuleFormValues, string>>;
type FormDialogState =
  | { mode: "create" }
  | { mode: "edit"; moduleId: string }
  | null;

interface HierarchyRow {
  module: RbacModule;
  depth: number;
}

const EMPTY_FORM: ModuleFormValues = {
  name: "",
  key: "",
  description: "",
  parentModuleId: null,
};
const NO_PARENT_VALUE = "no-parent";

function buildHierarchy(moduleRecords: RbacModule[]): HierarchyRow[] {
  const childrenByParent = new Map<string | null, RbacModule[]>();

  for (const moduleRecord of moduleRecords) {
    const siblings =
      childrenByParent.get(moduleRecord.parentModuleId) ?? [];
    siblings.push(moduleRecord);
    childrenByParent.set(moduleRecord.parentModuleId, siblings);
  }

  const rows: HierarchyRow[] = [];
  const visited = new Set<string>();

  function addChildren(parentId: string | null, depth: number) {
    for (const moduleRecord of childrenByParent.get(parentId) ?? []) {
      if (visited.has(moduleRecord.id)) {
        continue;
      }

      visited.add(moduleRecord.id);
      rows.push({ module: moduleRecord, depth });
      addChildren(moduleRecord.id, depth + 1);
    }
  }

  addChildren(null, 0);

  for (const moduleRecord of moduleRecords) {
    if (!visited.has(moduleRecord.id)) {
      rows.push({ module: moduleRecord, depth: 0 });
    }
  }

  return rows;
}

function getDescendantIds(
  moduleId: string,
  moduleRecords: RbacModule[],
): Set<string> {
  const descendants = new Set<string>();
  const pending = [moduleId];

  while (pending.length > 0) {
    const parentId = pending.pop();
    if (!parentId) {
      continue;
    }

    for (const moduleRecord of moduleRecords) {
      if (
        moduleRecord.parentModuleId === parentId &&
        !descendants.has(moduleRecord.id)
      ) {
        descendants.add(moduleRecord.id);
        pending.push(moduleRecord.id);
      }
    }
  }

  return descendants;
}

export default function ModulesPage() {
  const {
    modules: moduleRecords,
    setModules: setModuleRecords,
    permissions,
  } = useRbacMockState();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [viewMode, setViewMode] = useState<ViewMode>("table");
  const [formDialog, setFormDialog] = useState<FormDialogState>(null);
  const [formValues, setFormValues] =
    useState<ModuleFormValues>(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState<ModuleFormErrors>({});
  const [statusTargetId, setStatusTargetId] = useState<string | null>(null);
  const [permissionsTargetId, setPermissionsTargetId] = useState<string | null>(
    null,
  );

  const filteredModules = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    return moduleRecords.filter((moduleRecord) => {
      const matchesSearch =
        normalizedSearch.length === 0 ||
        [
          moduleRecord.name,
          moduleRecord.key,
          moduleRecord.description,
        ].some((value) =>
          value.toLowerCase().includes(normalizedSearch),
        );
      const matchesStatus =
        statusFilter === "all" || moduleRecord.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [moduleRecords, search, statusFilter]);

  const displayedRows = useMemo(() => {
    const visibleIds = new Set(
      filteredModules.map((moduleRecord) => moduleRecord.id),
    );

    if (viewMode === "table") {
      return filteredModules.map((moduleRecord) => ({
        module: moduleRecord,
        depth: 0,
      }));
    }

    return buildHierarchy(moduleRecords).filter(({ module: moduleRecord }) =>
      visibleIds.has(moduleRecord.id),
    );
  }, [filteredModules, moduleRecords, viewMode]);

  const formTitle = formDialog?.mode === "edit" ? "Edit Module" : "Create Module";
  const editingModuleId =
    formDialog?.mode === "edit" ? formDialog.moduleId : null;
  const excludedParentIds = editingModuleId
    ? new Set([editingModuleId, ...getDescendantIds(editingModuleId, moduleRecords)])
    : new Set<string>();
  const parentOptions = moduleRecords.filter(
    (moduleRecord) => !excludedParentIds.has(moduleRecord.id),
  );

  const statusTarget =
    moduleRecords.find((moduleRecord) => moduleRecord.id === statusTargetId) ??
    null;
  const permissionsTarget =
    moduleRecords.find(
      (moduleRecord) => moduleRecord.id === permissionsTargetId,
    ) ?? null;
  const targetPermissions = permissionsTarget
    ? permissions.filter(
        (permission) => permission.moduleId === permissionsTarget.id,
      )
    : [];

  function openCreateDialog() {
    setFormValues(EMPTY_FORM);
    setFormErrors({});
    setFormDialog({ mode: "create" });
  }

  function openEditDialog(moduleRecord: RbacModule) {
    setFormValues({
      name: moduleRecord.name,
      key: moduleRecord.key,
      description: moduleRecord.description,
      parentModuleId: moduleRecord.parentModuleId,
    });
    setFormErrors({});
    setFormDialog({ mode: "edit", moduleId: moduleRecord.id });
  }

  function closeFormDialog() {
    setFormDialog(null);
    setFormErrors({});
  }

  function validateForm(): ModuleFormErrors {
    const errors: ModuleFormErrors = {};
    const normalizedKey = formValues.key.trim().toLowerCase();

    if (!formValues.name.trim()) {
      errors.name = "Enter a module name.";
    }

    if (!normalizedKey) {
      errors.key = "Enter a module code.";
    } else if (
      moduleRecords.some(
        (moduleRecord) =>
          moduleRecord.id !== editingModuleId &&
          moduleRecord.key.trim().toLowerCase() === normalizedKey,
      )
    ) {
      errors.key = "A module with this code already exists.";
    }

    if (
      formValues.parentModuleId &&
      (!moduleRecords.some(
        (moduleRecord) => moduleRecord.id === formValues.parentModuleId,
      ) ||
        excludedParentIds.has(formValues.parentModuleId))
    ) {
      errors.parentModuleId = "Choose a valid parent module.";
    }

    return errors;
  }

  function handleSaveModule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!formDialog) {
      return;
    }

    const errors = validateForm();
    setFormErrors(errors);

    if (Object.keys(errors).length > 0) {
      return;
    }

    const values = {
      name: formValues.name.trim(),
      key: formValues.key.trim(),
      description: formValues.description.trim(),
      parentModuleId: formValues.parentModuleId,
    };

    if (formDialog.mode === "create") {
      const newModule: RbacModule = {
        id: `module-custom-${crypto.randomUUID()}`,
        ...values,
        status: "active",
      };
      setModuleRecords((current) => [...current, newModule]);
      toast.success("Module added for this session.");
    } else {
      setModuleRecords((current) =>
        current.map((moduleRecord) =>
          moduleRecord.id === formDialog.moduleId
            ? { ...moduleRecord, ...values }
            : moduleRecord,
        ),
      );
      toast.success("Module updated for this session.");
    }

    closeFormDialog();
  }

  function confirmStatusChange() {
    if (!statusTarget) {
      return;
    }

    const nextStatus: RbacStatus =
      statusTarget.status === "active" ? "inactive" : "active";
    setModuleRecords((current) =>
      current.map((moduleRecord) =>
        moduleRecord.id === statusTarget.id
          ? { ...moduleRecord, status: nextStatus }
          : moduleRecord,
      ),
    );
    toast.success(
      `${statusTarget.name} is now ${nextStatus} for this session.`,
    );
    setStatusTargetId(null);
  }

  function clearFilters() {
    setSearch("");
    setStatusFilter("all");
  }

  return (
    <>
      <RbacPageHeader
        title="Modules"
        description="Organize application permissions into modules and maintain their hierarchy."
        actions={
          <Button onClick={openCreateDialog}>
            <Plus aria-hidden="true" />
            Create Module
          </Button>
        }
      />

      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/3">
        <div className="flex flex-col gap-4 border-b border-gray-200 p-4 dark:border-gray-800 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative w-full sm:w-72">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-gray-400"
              />
              <Input
                aria-label="Search modules"
                className="ps-10"
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search modules..."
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
              <SelectTrigger
                aria-label="Filter modules by status"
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
              Showing {filteredModules.length} of {moduleRecords.length} modules
            </p>
            <div className="flex items-center rounded-lg border border-gray-200 p-1 dark:border-gray-700">
              <Button
                aria-pressed={viewMode === "table"}
                aria-label="Table view"
                className="gap-1.5"
                onClick={() => setViewMode("table")}
                size="sm"
                variant={viewMode === "table" ? "default" : "ghost"}
              >
                <List aria-hidden="true" className="size-4" />
                Table
              </Button>
              <Button
                aria-pressed={viewMode === "hierarchy"}
                aria-label="Hierarchy view"
                className="gap-1.5"
                onClick={() => setViewMode("hierarchy")}
                size="sm"
                variant={viewMode === "hierarchy" ? "default" : "ghost"}
              >
                <FolderTree aria-hidden="true" className="size-4" />
                Hierarchy
              </Button>
            </div>
          </div>
        </div>

        {moduleRecords.length === 0 ? (
          <div className="p-10 text-center" role="status">
            <h2 className="font-medium text-gray-800 dark:text-white/90">
              No modules yet
            </h2>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              Create a module to start organizing permissions.
            </p>
            <Button className="mt-4" onClick={openCreateDialog} size="sm">
              <Plus aria-hidden="true" />
              Create Module
            </Button>
          </div>
        ) : filteredModules.length === 0 ? (
          <div className="p-10 text-center" role="status">
            <h2 className="font-medium text-gray-800 dark:text-white/90">
              No matching modules
            </h2>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              Try a different search term or status filter.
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
                  <TableCell
                    className="px-5 py-3.5 text-xs font-medium text-gray-500 uppercase dark:text-gray-400"
                    isHeader
                  >
                    Module
                  </TableCell>
                  <TableCell
                    className="px-5 py-3.5 text-xs font-medium text-gray-500 uppercase dark:text-gray-400"
                    isHeader
                  >
                    Code
                  </TableCell>
                  <TableCell
                    className="px-5 py-3.5 text-xs font-medium text-gray-500 uppercase dark:text-gray-400"
                    isHeader
                  >
                    Parent Module
                  </TableCell>
                  <TableCell
                    className="px-5 py-3.5 text-xs font-medium text-gray-500 uppercase dark:text-gray-400"
                    isHeader
                  >
                    Description
                  </TableCell>
                  <TableCell
                    className="px-5 py-3.5 text-xs font-medium text-gray-500 uppercase dark:text-gray-400"
                    isHeader
                  >
                    Permissions
                  </TableCell>
                  <TableCell
                    className="px-5 py-3.5 text-xs font-medium text-gray-500 uppercase dark:text-gray-400"
                    isHeader
                  >
                    Status
                  </TableCell>
                  <TableCell
                    className="px-5 py-3.5 text-xs font-medium text-gray-500 uppercase dark:text-gray-400"
                    isHeader
                  >
                    Actions
                  </TableCell>
                </TableRow>
              </TableHeader>
              <TableBody>
                {displayedRows.map(({ module: moduleRecord, depth }) => {
                  const parentModule = moduleRecords.find(
                    (candidate) =>
                      candidate.id === moduleRecord.parentModuleId,
                  );
                  const permissionCount = permissions.filter(
                    (permission) => permission.moduleId === moduleRecord.id,
                  ).length;

                  return (
                    <TableRow
                      className="border-b border-gray-100 last:border-b-0 dark:border-gray-800"
                      key={moduleRecord.id}
                    >
                      <TableCell className="px-5 py-4 font-medium text-gray-800 dark:text-white/90">
                        <span
                          className="flex items-center gap-2"
                          style={{ paddingInlineStart: `${depth * 1.25}rem` }}
                        >
                          {depth > 0 ? (
                            <CornerDownRight
                              aria-hidden="true"
                              className="size-4 shrink-0 text-gray-400"
                            />
                          ) : (
                            <FolderTree
                              aria-hidden="true"
                              className="size-4 shrink-0 text-brand-500"
                            />
                          )}
                          {moduleRecord.name}
                        </span>
                      </TableCell>
                      <TableCell className="px-5 py-4 font-mono text-xs text-gray-600 dark:text-gray-300">
                        {moduleRecord.key}
                      </TableCell>
                      <TableCell className="px-5 py-4 text-gray-600 dark:text-gray-300">
                        {parentModule?.name ?? "None"}
                      </TableCell>
                      <TableCell
                        className="max-w-xs truncate px-5 py-4 text-gray-500 dark:text-gray-400"
                        title={moduleRecord.description}
                      >
                        {moduleRecord.description || "—"}
                      </TableCell>
                      <TableCell className="px-5 py-4 text-gray-600 dark:text-gray-300">
                        {permissionCount}
                      </TableCell>
                      <TableCell className="px-5 py-4">
                        <RbacStatusBadge status={moduleRecord.status} />
                      </TableCell>
                      <TableCell className="px-5 py-4">
                        <div className="flex items-center gap-1">
                          <Button
                            aria-label={`View permissions for ${moduleRecord.name}`}
                            onClick={() =>
                              setPermissionsTargetId(moduleRecord.id)
                            }
                            size="icon-sm"
                            title="View Permissions"
                            variant="ghost"
                          >
                            <Eye aria-hidden="true" className="size-4" />
                          </Button>
                          <Button
                            aria-label={`Edit ${moduleRecord.name}`}
                            onClick={() => openEditDialog(moduleRecord)}
                            size="icon-sm"
                            title="Edit Module"
                            variant="ghost"
                          >
                            <Pencil aria-hidden="true" className="size-4" />
                          </Button>
                          <Button
                            aria-label={`${moduleRecord.status === "active" ? "Deactivate" : "Activate"} ${moduleRecord.name}`}
                            onClick={() => setStatusTargetId(moduleRecord.id)}
                            size="icon-sm"
                            title={
                              moduleRecord.status === "active"
                                ? "Deactivate Module"
                                : "Activate Module"
                            }
                            variant="ghost"
                          >
                            <Power
                              aria-hidden="true"
                              className="size-4"
                            />
                          </Button>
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
                ? "Update this module's details and hierarchy."
                : "Add a module to organize related application permissions."}
            </DialogDescription>
          </DialogHeader>

          <form
            className="space-y-5"
            noValidate
            onSubmit={handleSaveModule}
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
                <FieldLabel htmlFor="rbac-module-name">
                  Module Name <span className="text-red-500">*</span>
                </FieldLabel>
                <Input
                  aria-invalid={Boolean(formErrors.name)}
                  id="rbac-module-name"
                  onChange={(event) =>
                    setFormValues((current) => ({
                      ...current,
                      name: event.target.value,
                    }))
                  }
                  placeholder="e.g. Visitor Management"
                  value={formValues.name}
                />
                <FieldError>{formErrors.name}</FieldError>
              </Field>

              <Field data-invalid={Boolean(formErrors.key)}>
                <FieldLabel htmlFor="rbac-module-code">
                  Module Code <span className="text-red-500">*</span>
                </FieldLabel>
                <Input
                  aria-invalid={Boolean(formErrors.key)}
                  disabled={formDialog?.mode === "edit"}
                  id="rbac-module-code"
                  onChange={(event) =>
                    setFormValues((current) => ({
                      ...current,
                      key: event.target.value,
                    }))
                  }
                  placeholder="e.g. visitor_management"
                  value={formValues.key}
                />
                <FieldError>{formErrors.key}</FieldError>
                {formDialog?.mode === "edit" ? (
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Module codes are read-only after creation.
                  </p>
                ) : null}
              </Field>
            </div>

            <Field>
              <FieldLabel htmlFor="rbac-module-description">
                Description
              </FieldLabel>
              <Textarea
                id="rbac-module-description"
                onChange={(event) =>
                  setFormValues((current) => ({
                    ...current,
                    description: event.target.value,
                  }))
                }
                placeholder="Describe the functionality grouped by this module."
                rows={3}
                value={formValues.description}
              />
            </Field>

            <Field data-invalid={Boolean(formErrors.parentModuleId)}>
              <FieldLabel htmlFor="rbac-module-parent">
                Parent Module
              </FieldLabel>
              <Select
                onValueChange={(value) => {
                  if (typeof value !== "string") {
                    return;
                  }

                  setFormValues((current) => ({
                    ...current,
                    parentModuleId:
                      value === NO_PARENT_VALUE ? null : value,
                  }));
                }}
                value={formValues.parentModuleId ?? NO_PARENT_VALUE}
              >
                <SelectTrigger
                  aria-invalid={Boolean(formErrors.parentModuleId)}
                  id="rbac-module-parent"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-[min(16rem,var(--available-height))]">
                  <SelectItem value={NO_PARENT_VALUE}>None</SelectItem>
                  {parentOptions.map((moduleRecord) => (
                    <SelectItem key={moduleRecord.id} value={moduleRecord.id}>
                      {moduleRecord.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldError>{formErrors.parentModuleId}</FieldError>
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
                {formDialog?.mode === "edit" ? "Save Changes" : "Create Module"}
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
                ? "Deactivate Module"
                : "Activate Module"}
            </DialogTitle>
            <DialogDescription>
              {statusTarget?.status === "active"
                ? `Deactivate ${statusTarget.name}? It will be marked inactive in this session.`
                : `Activate ${statusTarget?.name ?? "this module"} for this session?`}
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
            setPermissionsTargetId(null);
          }
        }}
        open={permissionsTarget !== null}
      >
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader className="pe-8">
            <DialogTitle>
              {permissionsTarget
                ? `Permissions — ${permissionsTarget.name}`
                : "Module Permissions"}
            </DialogTitle>
            <DialogDescription>
              Permissions currently associated with this module.
            </DialogDescription>
          </DialogHeader>

          {targetPermissions.length > 0 ? (
            <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-800">
              <Table className="min-w-[520px] text-left text-sm">
                <TableHeader>
                  <TableRow className="border-b border-gray-200 bg-gray-50 dark:border-gray-800 dark:bg-gray-900/40">
                    <TableCell
                      className="px-4 py-3 text-xs font-medium text-gray-500 uppercase dark:text-gray-400"
                      isHeader
                    >
                      Permission
                    </TableCell>
                    <TableCell
                      className="px-4 py-3 text-xs font-medium text-gray-500 uppercase dark:text-gray-400"
                      isHeader
                    >
                      Code
                    </TableCell>
                    <TableCell
                      className="px-4 py-3 text-xs font-medium text-gray-500 uppercase dark:text-gray-400"
                      isHeader
                    >
                      Description
                    </TableCell>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {targetPermissions.map((permission) => (
                    <TableRow
                      className="border-b border-gray-100 last:border-b-0 dark:border-gray-800"
                      key={permission.id}
                    >
                      <TableCell className="px-4 py-3 font-medium text-gray-800 dark:text-white/90">
                        {permission.name}
                      </TableCell>
                      <TableCell className="px-4 py-3 font-mono text-xs text-gray-600 dark:text-gray-300">
                        {permission.key}
                      </TableCell>
                      <TableCell className="px-4 py-3 text-gray-500 dark:text-gray-400">
                        {permission.description}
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
                No permissions assigned
              </p>
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                There are no mock permissions associated with this module yet.
              </p>
            </div>
          )}

          <DialogFooter>
            <Button
              onClick={() => setPermissionsTargetId(null)}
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
