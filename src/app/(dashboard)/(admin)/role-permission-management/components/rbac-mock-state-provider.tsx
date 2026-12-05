"use client";

import {
  createContext,
  useContext,
  useMemo,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";

import {
  assignedUsers as initialAssignedUsers,
  delegations as initialDelegations,
  directRolePermissions as initialDirectRolePermissions,
  modules as initialModules,
  permissionGrants as initialPermissionGrants,
  permissions as initialPermissions,
  roles as initialRoles,
  roleInheritances as initialRoleInheritances,
} from "../mock-data";
import type {
  AssignedUser,
  Delegation,
  PermissionGrant,
  RbacModule,
  RbacPermission,
  RbacRole,
  RoleInheritance,
  RolePermissionAssignment,
} from "../types/rbac";

interface RbacMockState {
  modules: RbacModule[];
  setModules: Dispatch<SetStateAction<RbacModule[]>>;
  permissions: RbacPermission[];
  setPermissions: Dispatch<SetStateAction<RbacPermission[]>>;
  roles: RbacRole[];
  setRoles: Dispatch<SetStateAction<RbacRole[]>>;
  directRolePermissions: RolePermissionAssignment[];
  setDirectRolePermissions: Dispatch<
    SetStateAction<RolePermissionAssignment[]>
  >;
  assignedUsers: AssignedUser[];
  setAssignedUsers: Dispatch<SetStateAction<AssignedUser[]>>;
  roleInheritances: RoleInheritance[];
  setRoleInheritances: Dispatch<SetStateAction<RoleInheritance[]>>;
  delegations: Delegation[];
  setDelegations: Dispatch<SetStateAction<Delegation[]>>;
  permissionGrants: PermissionGrant[];
  setPermissionGrants: Dispatch<SetStateAction<PermissionGrant[]>>;
}

const RbacMockStateContext = createContext<RbacMockState | null>(null);

export function RbacMockStateProvider({ children }: { children: ReactNode }) {
  const [modules, setModules] = useState<RbacModule[]>(() => [...initialModules]);
  const [permissions, setPermissions] = useState<RbacPermission[]>(() => [
    ...initialPermissions,
  ]);
  const [roles, setRoles] = useState<RbacRole[]>(() => [...initialRoles]);
  const [directRolePermissions, setDirectRolePermissions] = useState<
    RolePermissionAssignment[]
  >(() => [...initialDirectRolePermissions]);
  const [assignedUsers, setAssignedUsers] = useState<AssignedUser[]>(() => [
    ...initialAssignedUsers,
  ]);
  const [roleInheritances, setRoleInheritances] = useState<RoleInheritance[]>(
    () => [...initialRoleInheritances],
  );
  const [delegations, setDelegations] = useState<Delegation[]>(() => [
    ...initialDelegations,
  ]);
  const [permissionGrants, setPermissionGrants] = useState<PermissionGrant[]>(
    () => [...initialPermissionGrants],
  );
  const value = useMemo(
    () => ({
      modules,
      setModules,
      permissions,
      setPermissions,
      roles,
      setRoles,
      directRolePermissions,
      setDirectRolePermissions,
      assignedUsers,
      setAssignedUsers,
      roleInheritances,
      setRoleInheritances,
      delegations,
      setDelegations,
      permissionGrants,
      setPermissionGrants,
    }),
    [
      assignedUsers,
      delegations,
      directRolePermissions,
      modules,
      permissionGrants,
      permissions,
      roleInheritances,
      roles,
    ],
  );

  return (
    <RbacMockStateContext.Provider value={value}>
      {children}
    </RbacMockStateContext.Provider>
  );
}

export function useRbacMockState() {
  const context = useContext(RbacMockStateContext);

  if (!context) {
    throw new Error(
      "useRbacMockState must be used within RbacMockStateProvider.",
    );
  }

  return context;
}
