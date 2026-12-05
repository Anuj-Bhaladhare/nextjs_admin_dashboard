"use client";

import { Check, Minus } from "lucide-react";
import { Fragment } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";

import type {
  RbacModule,
  RbacPermission,
  RbacRole,
  RolePermissionAssignment,
} from "../../types/rbac";

interface PermissionMatrixDialogProps {
  open: boolean;
  roles: RbacRole[];
  modules: readonly RbacModule[];
  permissions: readonly RbacPermission[];
  assignments: readonly RolePermissionAssignment[];
  onOpenChange: (open: boolean) => void;
}

const tableHeaderClass =
  "px-3 py-3 text-xs font-medium text-gray-500 dark:text-gray-400";

export function PermissionMatrixDialog({
  open,
  roles,
  modules,
  permissions,
  assignments,
  onOpenChange,
}: PermissionMatrixDialogProps) {
  const assignedKeys = new Set(
    assignments.map(({ roleId, permissionId }) => `${roleId}:${permissionId}`),
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] w-full max-w-[calc(100%-1rem)] overflow-y-auto sm:max-w-6xl">
        <DialogHeader className="pe-8">
          <DialogTitle>Permission Matrix</DialogTitle>
          <DialogDescription>
            Direct role-permission assignments from the current mock data.
          </DialogDescription>
        </DialogHeader>

        {roles.length === 0 ? (
          <div
            className="rounded-lg border border-dashed border-gray-300 px-5 py-8 text-center dark:border-gray-700"
            role="status"
          >
            <p className="font-medium text-gray-700 dark:text-gray-200">
              No roles to compare
            </p>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              Create a role to add it to the matrix.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-800">
            <Table className="min-w-[760px] text-left text-sm">
              <TableHeader>
                <TableRow className="border-b border-gray-200 bg-gray-50 dark:border-gray-800 dark:bg-gray-900/40">
                  <TableCell
                    className={`${tableHeaderClass} sticky start-0 z-10 min-w-56 bg-gray-50 dark:bg-gray-900`}
                    isHeader
                  >
                    Permission
                  </TableCell>
                  {roles.map((role) => (
                    <TableCell
                      className={`${tableHeaderClass} min-w-36 text-center`}
                      isHeader
                      key={role.id}
                    >
                      <span className="block font-semibold text-gray-700 dark:text-gray-200">
                        {role.name}
                      </span>
                      <span className="mt-1 block font-normal">
                        {role.type === "system" ? "System" : "Custom"}
                      </span>
                    </TableCell>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {modules.map((moduleRecord) => {
                  const modulePermissions = permissions.filter(
                    (permission) => permission.moduleId === moduleRecord.id,
                  );

                  return (
                    <Fragment key={moduleRecord.id}>
                      <TableRow className="border-b border-gray-200 bg-gray-50/70 dark:border-gray-800 dark:bg-gray-900/30">
                        <TableCell
                          className="px-3 py-2.5 font-semibold text-gray-700 dark:text-gray-200"
                          colSpan={roles.length + 1}
                          isHeader
                        >
                          {moduleRecord.name}
                        </TableCell>
                      </TableRow>
                      {modulePermissions.length > 0 ? (
                        modulePermissions.map((permission) => (
                          <TableRow
                            className="border-b border-gray-100 last:border-b-0 dark:border-gray-800"
                            key={permission.id}
                          >
                            <TableCell className="sticky start-0 z-10 bg-white px-3 py-3 dark:bg-[#1E2635]">
                              <span className="block font-medium text-gray-800 dark:text-white/90">
                                {permission.name}
                              </span>
                              <span className="mt-0.5 block font-mono text-xs text-gray-500 dark:text-gray-400">
                                {permission.key}
                              </span>
                            </TableCell>
                            {roles.map((role) => {
                              const isAssigned = assignedKeys.has(
                                `${role.id}:${permission.id}`,
                              );

                              return (
                                <TableCell
                                  className="px-3 py-3 text-center"
                                  key={`${role.id}:${permission.id}`}
                                >
                                  <span
                                    aria-label={
                                      isAssigned
                                        ? `${permission.name} assigned to ${role.name}`
                                        : `${permission.name} not assigned to ${role.name}`
                                    }
                                    className={
                                      isAssigned
                                        ? "inline-flex text-green-600 dark:text-green-400"
                                        : "inline-flex text-gray-300 dark:text-gray-600"
                                    }
                                    role="img"
                                  >
                                    {isAssigned ? (
                                      <Check
                                        aria-hidden="true"
                                        className="size-4"
                                      />
                                    ) : (
                                      <Minus
                                        aria-hidden="true"
                                        className="size-4"
                                      />
                                    )}
                                  </span>
                                </TableCell>
                              );
                            })}
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell
                            className="px-3 py-3 text-sm text-gray-500 dark:text-gray-400"
                            colSpan={roles.length + 1}
                          >
                            No permissions in this module.
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}

        <div className="flex flex-wrap gap-4 text-xs text-gray-500 dark:text-gray-400">
          <span className="inline-flex items-center gap-1.5">
            <Check aria-hidden="true" className="size-4 text-green-600" />
            Assigned
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Minus aria-hidden="true" className="size-4 text-gray-400" />
            Not assigned
          </span>
        </div>

        <DialogFooter>
          <Button
            onClick={() => onOpenChange(false)}
            type="button"
            variant="outline"
          >
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
