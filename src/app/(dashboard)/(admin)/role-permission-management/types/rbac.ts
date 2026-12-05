export type RbacStatus = "active" | "inactive";

export type RoleType = "system" | "custom";

export interface RbacModule {
  id: string;
  key: string;
  name: string;
  description: string;
  parentModuleId: string | null;
  status: RbacStatus;
}

export interface RbacPermission {
  id: string;
  key: string;
  name: string;
  moduleId: string;
  description: string;
  status: RbacStatus;
}

export interface RbacOrganization {
  id: string;
  name: string;
  scope: "global" | "organization";
}

export interface RbacRole {
  id: string;
  key: string;
  name: string;
  description: string;
  type: RoleType;
  organizationId: string;
  status: RbacStatus;
  createdAt: string;
  updatedAt: string;
}

export interface RolePermissionAssignment {
  roleId: string;
  permissionId: string;
}

export interface EffectivePermissionAssignment {
  roleId: string;
  permissionId: string;
  source: "direct" | "inherited" | "grant";
  sourceRoleId?: string;
  grantId?: string;
}

export interface AssignedUser {
  id: string;
  roleId: string;
  name: string;
  email: string;
  organizationId: string;
  status: RbacStatus;
}

export interface RoleInheritance {
  id: string;
  parentRoleId: string;
  childRoleId: string;
  organizationId: string;
  status: RbacStatus;
}

export interface Delegation {
  id: string;
  sourceRoleId: string;
  targetRoleId: string;
  permissionIds: string[];
  organizationId: string;
  status: RbacStatus;
}

export type PermissionGrantTarget =
  | { type: "role"; roleId: string }
  | { type: "user"; userId: string };

export interface PermissionGrant {
  id: string;
  permissionId: string;
  target: PermissionGrantTarget;
  organizationId: string;
  status: RbacStatus;
}
