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
  delegations as initialDelegations,
  permissionGrants as initialPermissionGrants,
  roleInheritances as initialRoleInheritances,
} from "../mock-data";
import type {
  Delegation,
  PermissionGrant,
  RoleInheritance,
} from "../types/rbac";

interface RbacMockState {
  roleInheritances: RoleInheritance[];
  setRoleInheritances: Dispatch<SetStateAction<RoleInheritance[]>>;
  delegations: Delegation[];
  setDelegations: Dispatch<SetStateAction<Delegation[]>>;
  permissionGrants: PermissionGrant[];
  setPermissionGrants: Dispatch<SetStateAction<PermissionGrant[]>>;
}

const RbacMockStateContext = createContext<RbacMockState | null>(null);

export function RbacMockStateProvider({ children }: { children: ReactNode }) {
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
      roleInheritances,
      setRoleInheritances,
      delegations,
      setDelegations,
      permissionGrants,
      setPermissionGrants,
    }),
    [delegations, permissionGrants, roleInheritances],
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
