"use client";

import { useState, type FormEvent } from "react";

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
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { organizations } from "../../mock-data";
import { useRbacMockState } from "../rbac-mock-state-provider";
import type { Delegation } from "../../types/rbac";

export interface DelegationFormValues {
  sourceRoleId: string;
  targetRoleId: string;
  permissionIds: string[];
  organizationId: string;
}

interface DelegationFormDialogProps {
  open: boolean;
  mode: "create" | "edit";
  delegation?: Delegation;
  onOpenChange: (open: boolean) => void;
  onSave: (values: DelegationFormValues) => void;
}

interface DelegationFormErrors {
  sourceRoleId?: string;
  targetRoleId?: string;
  permissionIds?: string;
  organizationId?: string;
}

export function DelegationFormDialog({
  open,
  mode,
  delegation,
  onOpenChange,
  onSave,
}: DelegationFormDialogProps) {
  const { modules, permissions, roles } = useRbacMockState();
  const [values, setValues] = useState<DelegationFormValues>(() =>
    mode === "edit" && delegation
      ? {
          sourceRoleId: delegation.sourceRoleId,
          targetRoleId: delegation.targetRoleId,
          permissionIds: [...delegation.permissionIds],
          organizationId: delegation.organizationId,
        }
      : {
          sourceRoleId: "",
          targetRoleId: "",
          permissionIds: [],
          organizationId: "",
        },
  );
  const [errors, setErrors] = useState<DelegationFormErrors>({});

  function updatePermission(permissionId: string, checked: boolean) {
    setValues((current) => ({
      ...current,
      permissionIds: checked
        ? current.permissionIds.includes(permissionId)
          ? current.permissionIds
          : [...current.permissionIds, permissionId]
        : current.permissionIds.filter((id) => id !== permissionId),
    }));
    setErrors((current) => ({ ...current, permissionIds: undefined }));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const nextErrors: DelegationFormErrors = {};
    if (!roles.some((role) => role.id === values.sourceRoleId)) {
      nextErrors.sourceRoleId = "Choose a source role.";
    }
    if (!roles.some((role) => role.id === values.targetRoleId)) {
      nextErrors.targetRoleId = "Choose a target role.";
    }
    if (
      !organizations.some(
        (organization) => organization.id === values.organizationId,
      )
    ) {
      nextErrors.organizationId = "Choose an organization or scope.";
    }
    if (
      values.permissionIds.length === 0 ||
      values.permissionIds.some(
        (permissionId) =>
          !permissions.some((permission) => permission.id === permissionId),
      )
    ) {
      nextErrors.permissionIds = "Select at least one valid capability.";
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    onSave({
      sourceRoleId: values.sourceRoleId,
      targetRoleId: values.targetRoleId,
      permissionIds: [...values.permissionIds],
      organizationId: values.organizationId,
    });
    onOpenChange(false);
  }

  const isEditing = mode === "edit";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader className="pe-8">
          <DialogTitle>
            {isEditing ? "Edit Delegation" : "Create Delegation"}
          </DialogTitle>
          <DialogDescription>
            Set the source role, target role, delegated capabilities, and scope.
            Changes apply to this session’s mock data only.
          </DialogDescription>
        </DialogHeader>

        <form className="space-y-5" noValidate onSubmit={handleSubmit}>
          {Object.keys(errors).length > 0 ? (
            <p
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
              role="alert"
            >
              Review the highlighted fields before saving.
            </p>
          ) : null}

          <div className="grid gap-5 sm:grid-cols-2">
            <Field data-invalid={Boolean(errors.sourceRoleId)}>
              <FieldLabel htmlFor="delegation-source-role">
                Source Role <span className="text-red-500">*</span>
              </FieldLabel>
              <Select
                onValueChange={(value) => {
                  if (typeof value === "string") {
                    setValues((current) => ({
                      ...current,
                      sourceRoleId: value,
                    }));
                    setErrors((current) => ({
                      ...current,
                      sourceRoleId: undefined,
                    }));
                  }
                }}
                value={values.sourceRoleId || null}
              >
                <SelectTrigger
                  aria-invalid={Boolean(errors.sourceRoleId)}
                  id="delegation-source-role"
                >
                  <SelectValue placeholder="Select a source role" />
                </SelectTrigger>
                <SelectContent>
                  {roles.map((role) => (
                    <SelectItem key={role.id} value={role.id}>
                      {role.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldError>{errors.sourceRoleId}</FieldError>
            </Field>

            <Field data-invalid={Boolean(errors.targetRoleId)}>
              <FieldLabel htmlFor="delegation-target-role">
                Target Role <span className="text-red-500">*</span>
              </FieldLabel>
              <Select
                onValueChange={(value) => {
                  if (typeof value === "string") {
                    setValues((current) => ({
                      ...current,
                      targetRoleId: value,
                    }));
                    setErrors((current) => ({
                      ...current,
                      targetRoleId: undefined,
                    }));
                  }
                }}
                value={values.targetRoleId || null}
              >
                <SelectTrigger
                  aria-invalid={Boolean(errors.targetRoleId)}
                  id="delegation-target-role"
                >
                  <SelectValue placeholder="Select a target role" />
                </SelectTrigger>
                <SelectContent>
                  {roles.map((role) => (
                    <SelectItem key={role.id} value={role.id}>
                      {role.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldError>{errors.targetRoleId}</FieldError>
            </Field>
          </div>

          <Field data-invalid={Boolean(errors.organizationId)}>
            <FieldLabel htmlFor="delegation-organization">
              Organization / Scope <span className="text-red-500">*</span>
            </FieldLabel>
            <Select
              onValueChange={(value) => {
                if (typeof value === "string") {
                  setValues((current) => ({
                    ...current,
                    organizationId: value,
                  }));
                  setErrors((current) => ({
                    ...current,
                    organizationId: undefined,
                  }));
                }
              }}
              value={values.organizationId || null}
            >
              <SelectTrigger
                aria-invalid={Boolean(errors.organizationId)}
                id="delegation-organization"
              >
                <SelectValue placeholder="Select an organization or scope" />
              </SelectTrigger>
              <SelectContent>
                {organizations.map((organization) => (
                  <SelectItem key={organization.id} value={organization.id}>
                    {organization.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldError>{errors.organizationId}</FieldError>
          </Field>

          <Field data-invalid={Boolean(errors.permissionIds)}>
            <FieldLabel>
              Delegated Capabilities <span className="text-red-500">*</span>
            </FieldLabel>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Choose the permissions included in this delegation.
            </p>
            <div className="max-h-64 space-y-4 overflow-y-auto rounded-lg border border-gray-200 p-3 dark:border-gray-800">
              {modules.map((moduleRecord) => {
                const modulePermissions = permissions.filter(
                  (permission) => permission.moduleId === moduleRecord.id,
                );

                if (modulePermissions.length === 0) {
                  return null;
                }

                return (
                  <fieldset key={moduleRecord.id}>
                    <legend className="mb-2 text-sm font-medium text-gray-700 dark:text-gray-200">
                      {moduleRecord.name}
                    </legend>
                    <div className="space-y-2">
                      {modulePermissions.map((permission) => (
                        <label
                          className="flex items-start gap-3 text-sm"
                          htmlFor={`delegation-permission-${permission.id}`}
                          key={permission.id}
                        >
                          <Checkbox
                            checked={values.permissionIds.includes(
                              permission.id,
                            )}
                            id={`delegation-permission-${permission.id}`}
                            onCheckedChange={(checked) => {
                              if (typeof checked === "boolean") {
                                updatePermission(permission.id, checked);
                              }
                            }}
                          />
                          <span className="min-w-0">
                            <span className="block font-medium text-gray-800 dark:text-white/90">
                              {permission.name}
                            </span>
                            <span className="mt-0.5 block font-mono text-xs text-gray-500 dark:text-gray-400">
                              {permission.key}
                            </span>
                          </span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                );
              })}
            </div>
            <FieldError>{errors.permissionIds}</FieldError>
          </Field>

          <DialogFooter className="mx-0 mb-0 gap-3 p-0 pt-2 sm:justify-end">
            <Button
              onClick={() => onOpenChange(false)}
              type="button"
              variant="outline"
            >
              Cancel
            </Button>
            <Button type="submit">
              {isEditing ? "Save Changes" : "Create Delegation"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
