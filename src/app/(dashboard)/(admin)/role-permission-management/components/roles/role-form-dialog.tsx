"use client";

import { useState, type FormEvent } from "react";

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
import { Textarea } from "@/components/ui/textarea";

import { GLOBAL_ORGANIZATION_ID, organizations } from "../../mock-data";
import type { RbacRole } from "../../types/rbac";

export interface RoleFormValues {
  name: string;
  key: string;
  description: string;
  organizationId: string;
}

interface RoleFormDialogProps {
  open: boolean;
  mode: "create" | "edit";
  role?: RbacRole;
  roles: RbacRole[];
  onOpenChange: (open: boolean) => void;
  onSave: (values: RoleFormValues) => void;
}

interface RoleFormErrors {
  name?: string;
  key?: string;
  organizationId?: string;
}

const EMPTY_FORM: RoleFormValues = {
  name: "",
  key: "",
  description: "",
  organizationId: GLOBAL_ORGANIZATION_ID,
};

export function RoleFormDialog({
  open,
  mode,
  role,
  roles,
  onOpenChange,
  onSave,
}: RoleFormDialogProps) {
  const [values, setValues] = useState<RoleFormValues>(() =>
    mode === "edit" && role
      ? {
          name: role.name,
          key: role.key,
          description: role.description,
          organizationId: role.organizationId,
        }
      : EMPTY_FORM,
  );
  const [errors, setErrors] = useState<RoleFormErrors>({});

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const nextErrors: RoleFormErrors = {};
    const normalizedKey = values.key.trim().toUpperCase();

    if (!values.name.trim()) {
      nextErrors.name = "Enter a role name.";
    }

    if (!normalizedKey) {
      nextErrors.key = "Enter a role key.";
    } else if (
      roles.some(
        (existingRole) =>
          existingRole.id !== role?.id &&
          existingRole.key.trim().toUpperCase() === normalizedKey,
      )
    ) {
      nextErrors.key = "A role with this key already exists.";
    }

    if (!organizations.some((org) => org.id === values.organizationId)) {
      nextErrors.organizationId = "Choose an organization scope.";
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    onSave({
      name: values.name.trim(),
      key: values.key.trim(),
      description: values.description.trim(),
      organizationId: values.organizationId,
    });
    onOpenChange(false);
  }

  const isEditing = mode === "edit";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader className="pe-8">
          <DialogTitle>{isEditing ? "Edit Role" : "Create Role"}</DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Update the role name and description."
              : "Create a custom role for the selected organization scope."}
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
            <Field data-invalid={Boolean(errors.name)}>
              <FieldLabel htmlFor="rbac-role-name">
                Role Name <span className="text-red-500">*</span>
              </FieldLabel>
              <Input
                aria-invalid={Boolean(errors.name)}
                id="rbac-role-name"
                onChange={(event) =>
                  setValues((current) => ({
                    ...current,
                    name: event.target.value,
                  }))
                }
                placeholder="e.g. Facilities Manager"
                value={values.name}
              />
              <FieldError>{errors.name}</FieldError>
            </Field>

            <Field data-invalid={Boolean(errors.key)}>
              <FieldLabel htmlFor="rbac-role-key">
                Role Key <span className="text-red-500">*</span>
              </FieldLabel>
              <Input
                aria-invalid={Boolean(errors.key)}
                disabled={isEditing}
                id="rbac-role-key"
                onChange={(event) =>
                  setValues((current) => ({
                    ...current,
                    key: event.target.value,
                  }))
                }
                placeholder="e.g. FACILITIES_MANAGER"
                value={values.key}
              />
              <FieldError>{errors.key}</FieldError>
              {isEditing ? (
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Role keys are read-only after creation.
                </p>
              ) : null}
            </Field>
          </div>

          <Field>
            <FieldLabel htmlFor="rbac-role-description">Description</FieldLabel>
            <Textarea
              id="rbac-role-description"
              onChange={(event) =>
                setValues((current) => ({
                  ...current,
                  description: event.target.value,
                }))
              }
              placeholder="Describe the role's responsibilities."
              rows={3}
              value={values.description}
            />
          </Field>

          <div className="grid gap-5 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="rbac-role-type">Role Type</FieldLabel>
              <Input
                disabled
                id="rbac-role-type"
                value={
                  isEditing
                    ? role?.type === "system"
                      ? "System"
                      : "Custom"
                    : "Custom"
                }
              />
              {!isEditing ? (
                <p className="text-xs text-gray-500 dark:text-gray-400">
                    Newly created roles are custom roles.
                </p>
              ) : null}
            </Field>

            <Field data-invalid={Boolean(errors.organizationId)}>
              <FieldLabel htmlFor="rbac-role-organization">
                Organization Scope
              </FieldLabel>
              {isEditing ? (
                <>
                  <Input
                    disabled
                    id="rbac-role-organization"
                    value={
                      organizations.find(
                        (org) => org.id === values.organizationId,
                      )?.name ?? "Unknown organization"
                    }
                  />
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Organization scope is read-only when editing.
                  </p>
                </>
              ) : (
                <>
                  <Select
                    onValueChange={(value) => {
                      if (typeof value !== "string") {
                        return;
                      }

                      setValues((current) => ({
                        ...current,
                        organizationId: value,
                      }));
                    }}
                    value={values.organizationId}
                  >
                    <SelectTrigger
                      aria-invalid={Boolean(errors.organizationId)}
                      id="rbac-role-organization"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {organizations.map((org) => (
                        <SelectItem key={org.id} value={org.id}>
                          {org.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldError>{errors.organizationId}</FieldError>
                </>
              )}
            </Field>
          </div>

          <DialogFooter className="mx-0 mb-0 gap-3 p-0 pt-2 sm:justify-end">
            <Button
              onClick={() => onOpenChange(false)}
              type="button"
              variant="outline"
            >
              Cancel
            </Button>
            <Button type="submit">
              {isEditing ? "Save Changes" : "Create Role"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
