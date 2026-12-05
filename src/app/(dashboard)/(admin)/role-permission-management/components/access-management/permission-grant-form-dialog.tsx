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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { organizations } from "../../mock-data";
import { useRbacMockState } from "../rbac-mock-state-provider";
import type { PermissionGrantTarget } from "../../types/rbac";

export interface PermissionGrantFormValues {
  permissionId: string;
  target: PermissionGrantTarget;
  organizationId: string;
}

interface PermissionGrantFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (values: PermissionGrantFormValues) => void;
}

interface PermissionGrantFormErrors {
  permissionId?: string;
  targetId?: string;
  organizationId?: string;
}

export function PermissionGrantFormDialog({
  open,
  onOpenChange,
  onSave,
}: PermissionGrantFormDialogProps) {
  const { assignedUsers, permissions, roles } = useRbacMockState();
  const [permissionId, setPermissionId] = useState("");
  const [targetType, setTargetType] =
    useState<PermissionGrantTarget["type"]>("role");
  const [targetId, setTargetId] = useState("");
  const [organizationId, setOrganizationId] = useState("");
  const [errors, setErrors] = useState<PermissionGrantFormErrors>({});

  function resetForm() {
    setPermissionId("");
    setTargetType("role");
    setTargetId("");
    setOrganizationId("");
    setErrors({});
  }

  function handleTargetTypeChange(value: PermissionGrantTarget["type"]) {
    setTargetType(value);
    setTargetId("");
    setErrors((current) => ({ ...current, targetId: undefined }));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const nextErrors: PermissionGrantFormErrors = {};
    if (!permissions.some((permission) => permission.id === permissionId)) {
      nextErrors.permissionId = "Choose a permission.";
    }

    const targetExists =
      targetType === "role"
        ? roles.some((role) => role.id === targetId)
        : assignedUsers.some((user) => user.id === targetId);
    if (!targetExists) {
      nextErrors.targetId =
        targetType === "role" ? "Choose a target role." : "Choose a target user.";
    }

    if (
      !organizations.some(
        (organization) => organization.id === organizationId,
      )
    ) {
      nextErrors.organizationId = "Choose an organization or scope.";
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    onSave({
      permissionId,
      target:
        targetType === "role"
          ? { type: "role", roleId: targetId }
          : { type: "user", userId: targetId },
      organizationId,
    });
    onOpenChange(false);
    resetForm();
  }

  const targetLabel = targetType === "role" ? "Target Role" : "Target User";

  return (
    <Dialog
      onOpenChange={(nextOpen) => {
        onOpenChange(nextOpen);
        if (!nextOpen) {
          resetForm();
        }
      }}
      open={open}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader className="pe-8">
          <DialogTitle>Create Permission Grant</DialogTitle>
          <DialogDescription>
            Grant one mock permission to a role or user in the selected scope.
            This change is local to the current session.
          </DialogDescription>
        </DialogHeader>

        <form className="space-y-5" noValidate onSubmit={handleSubmit}>
          {Object.keys(errors).length > 0 ? (
            <p
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
              role="alert"
            >
              Review the highlighted fields before creating the grant.
            </p>
          ) : null}

          <Field data-invalid={Boolean(errors.permissionId)}>
            <FieldLabel htmlFor="grant-permission">
              Permission <span className="text-red-500">*</span>
            </FieldLabel>
            <Select
              onValueChange={(value) => {
                if (typeof value === "string") {
                  setPermissionId(value);
                  setErrors((current) => ({
                    ...current,
                    permissionId: undefined,
                  }));
                }
              }}
              value={permissionId || null}
            >
              <SelectTrigger
                aria-invalid={Boolean(errors.permissionId)}
                id="grant-permission"
              >
                <SelectValue placeholder="Select a permission" />
              </SelectTrigger>
              <SelectContent>
                {permissions.map((permission) => (
                  <SelectItem key={permission.id} value={permission.id}>
                    {permission.name} ({permission.key})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldError>{errors.permissionId}</FieldError>
          </Field>

          <Field>
            <FieldLabel htmlFor="grant-target-type">
              Target Type <span className="text-red-500">*</span>
            </FieldLabel>
            <Select
              onValueChange={(value) => {
                if (value === "role" || value === "user") {
                  handleTargetTypeChange(value);
                }
              }}
              value={targetType}
            >
              <SelectTrigger id="grant-target-type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="role">Role</SelectItem>
                <SelectItem value="user">User</SelectItem>
              </SelectContent>
            </Select>
          </Field>

          <Field data-invalid={Boolean(errors.targetId)}>
            <FieldLabel htmlFor="grant-target">
              {targetLabel} <span className="text-red-500">*</span>
            </FieldLabel>
            <Select
              onValueChange={(value) => {
                if (typeof value === "string") {
                  setTargetId(value);
                  setErrors((current) => ({
                    ...current,
                    targetId: undefined,
                  }));
                }
              }}
              value={targetId || null}
            >
              <SelectTrigger
                aria-invalid={Boolean(errors.targetId)}
                id="grant-target"
              >
                <SelectValue
                  placeholder={`Select a ${targetType === "role" ? "role" : "user"}`}
                />
              </SelectTrigger>
              <SelectContent>
                {targetType === "role"
                  ? roles.map((role) => (
                      <SelectItem key={role.id} value={role.id}>
                        {role.name}
                      </SelectItem>
                    ))
                  : assignedUsers.map((user) => (
                      <SelectItem key={user.id} value={user.id}>
                        {user.name} ({user.email})
                      </SelectItem>
                    ))}
              </SelectContent>
            </Select>
            <FieldError>{errors.targetId}</FieldError>
          </Field>

          <Field data-invalid={Boolean(errors.organizationId)}>
            <FieldLabel htmlFor="grant-organization">
              Organization / Scope <span className="text-red-500">*</span>
            </FieldLabel>
            <Select
              onValueChange={(value) => {
                if (typeof value === "string") {
                  setOrganizationId(value);
                  setErrors((current) => ({
                    ...current,
                    organizationId: undefined,
                  }));
                }
              }}
              value={organizationId || null}
            >
              <SelectTrigger
                aria-invalid={Boolean(errors.organizationId)}
                id="grant-organization"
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

          <DialogFooter className="mx-0 mb-0 gap-3 p-0 pt-2 sm:justify-end">
            <Button
              onClick={() => {
                onOpenChange(false);
                resetForm();
              }}
              type="button"
              variant="outline"
            >
              Cancel
            </Button>
            <Button type="submit">Create Permission Grant</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
