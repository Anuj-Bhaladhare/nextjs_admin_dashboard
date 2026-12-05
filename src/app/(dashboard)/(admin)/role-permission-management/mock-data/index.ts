import type {
  AssignedUser,
  Delegation,
  EffectivePermissionAssignment,
  PermissionGrant,
  RbacModule,
  RbacOrganization,
  RbacPermission,
  RbacRole,
  RoleInheritance,
  RolePermissionAssignment,
} from "../types/rbac";

export const GLOBAL_ORGANIZATION_ID = "org-global";

export const organizations = [
  { id: GLOBAL_ORGANIZATION_ID, name: "Global", scope: "global" },
  {
    id: "org-north-campus",
    name: "North Campus",
    scope: "organization",
  },
  {
    id: "org-central-hospital",
    name: "Central Hospital",
    scope: "organization",
  },
] as const satisfies readonly RbacOrganization[];

export const modules = [
  {
    id: "module-access-control",
    key: "access_control",
    name: "Access Control",
    description: "Manage roles and access settings.",
    parentModuleId: null,
    status: "active",
  },
  {
    id: "module-role-management",
    key: "role_management",
    name: "Role Management",
    description: "Review and maintain application roles.",
    parentModuleId: "module-access-control",
    status: "active",
  },
  {
    id: "module-user-management",
    key: "user_management",
    name: "User Management",
    description: "Manage user directory access.",
    parentModuleId: "module-access-control",
    status: "active",
  },
  {
    id: "module-visitor-management",
    key: "visitor_management",
    name: "Visitor Management",
    description: "Manage visitor records and check-in workflows.",
    parentModuleId: null,
    status: "active",
  },
  {
    id: "module-facility-management",
    key: "facility_management",
    name: "Facility Management",
    description: "Manage facilities and gate operations.",
    parentModuleId: null,
    status: "active",
  },
  {
    id: "module-audit-logs",
    key: "audit_logs",
    name: "Audit Logs",
    description: "Review and export access activity.",
    parentModuleId: null,
    status: "active",
  },
] as const satisfies readonly RbacModule[];

export const permissions = [
  {
    id: "permission-roles-view",
    key: "roles.view",
    name: "View Roles",
    moduleId: "module-role-management",
    description: "View role records and details.",
    status: "active",
  },
  {
    id: "permission-roles-manage",
    key: "roles.manage",
    name: "Manage Roles",
    moduleId: "module-role-management",
    description: "Create and update role records.",
    status: "active",
  },
  {
    id: "permission-users-view",
    key: "users.view",
    name: "View Users",
    moduleId: "module-user-management",
    description: "View user directory records.",
    status: "active",
  },
  {
    id: "permission-visitors-view",
    key: "visitors.view",
    name: "View Visitors",
    moduleId: "module-visitor-management",
    description: "View visitor records.",
    status: "active",
  },
  {
    id: "permission-visitors-create",
    key: "visitors.create",
    name: "Create Visitors",
    moduleId: "module-visitor-management",
    description: "Register a visitor.",
    status: "active",
  },
  {
    id: "permission-facilities-view",
    key: "facilities.view",
    name: "View Facilities",
    moduleId: "module-facility-management",
    description: "View facility and gate information.",
    status: "active",
  },
  {
    id: "permission-gates-manage",
    key: "gates.manage",
    name: "Manage Gates",
    moduleId: "module-facility-management",
    description: "Manage gate operation settings.",
    status: "active",
  },
  {
    id: "permission-audit-view",
    key: "audit.view",
    name: "View Audit Logs",
    moduleId: "module-audit-logs",
    description: "Review audit log records.",
    status: "active",
  },
  {
    id: "permission-audit-export",
    key: "audit.export",
    name: "Export Audit Logs",
    moduleId: "module-audit-logs",
    description: "Export audit log records.",
    status: "active",
  },
] as const satisfies readonly RbacPermission[];

export const roles = [
  {
    id: "role-platform-admin",
    key: "PLATFORM_ADMIN",
    name: "Platform Administrator",
    description: "Full access across the SecureGateControl platform.",
    type: "system",
    organizationId: GLOBAL_ORGANIZATION_ID,
    status: "active",
    createdAt: "2025-01-15",
    updatedAt: "2025-10-24",
  },
  {
    id: "role-organization-admin",
    key: "ORGANIZATION_ADMIN",
    name: "Organization Administrator",
    description: "Manages access and users for an organization.",
    type: "system",
    organizationId: "org-north-campus",
    status: "active",
    createdAt: "2025-02-02",
    updatedAt: "2025-11-03",
  },
  {
    id: "role-security-operator",
    key: "SECURITY_OPERATOR",
    name: "Security Operator",
    description: "Supports visitor processing and gate operations.",
    type: "custom",
    organizationId: "org-north-campus",
    status: "active",
    createdAt: "2025-04-10",
    updatedAt: "2025-09-18",
  },
  {
    id: "role-visitor-desk",
    key: "VISITOR_DESK",
    name: "Visitor Desk",
    description: "Registers and reviews visitor arrivals.",
    type: "custom",
    organizationId: "org-north-campus",
    status: "inactive",
    createdAt: "2025-06-05",
    updatedAt: "2025-11-12",
  },
] as const satisfies readonly RbacRole[];

export const directRolePermissions = [
  { roleId: "role-platform-admin", permissionId: "permission-roles-view" },
  { roleId: "role-platform-admin", permissionId: "permission-roles-manage" },
  { roleId: "role-platform-admin", permissionId: "permission-users-view" },
  { roleId: "role-platform-admin", permissionId: "permission-visitors-view" },
  { roleId: "role-platform-admin", permissionId: "permission-visitors-create" },
  { roleId: "role-platform-admin", permissionId: "permission-facilities-view" },
  { roleId: "role-platform-admin", permissionId: "permission-gates-manage" },
  { roleId: "role-platform-admin", permissionId: "permission-audit-view" },
  { roleId: "role-platform-admin", permissionId: "permission-audit-export" },
  { roleId: "role-organization-admin", permissionId: "permission-roles-view" },
  { roleId: "role-organization-admin", permissionId: "permission-users-view" },
  {
    roleId: "role-organization-admin",
    permissionId: "permission-visitors-view",
  },
  {
    roleId: "role-organization-admin",
    permissionId: "permission-visitors-create",
  },
  {
    roleId: "role-organization-admin",
    permissionId: "permission-facilities-view",
  },
  { roleId: "role-organization-admin", permissionId: "permission-audit-view" },
  {
    roleId: "role-security-operator",
    permissionId: "permission-visitors-view",
  },
  {
    roleId: "role-security-operator",
    permissionId: "permission-visitors-create",
  },
  {
    roleId: "role-security-operator",
    permissionId: "permission-facilities-view",
  },
  {
    roleId: "role-security-operator",
    permissionId: "permission-gates-manage",
  },
  {
    roleId: "role-security-operator",
    permissionId: "permission-audit-view",
  },
  { roleId: "role-visitor-desk", permissionId: "permission-visitors-view" },
  { roleId: "role-visitor-desk", permissionId: "permission-visitors-create" },
] as const satisfies readonly RolePermissionAssignment[];

export const effectiveRolePermissions = [
  ...directRolePermissions.map((assignment) => ({
    ...assignment,
    source: "direct" as const,
  })),
  {
    roleId: "role-visitor-desk",
    permissionId: "permission-facilities-view",
    source: "inherited",
    sourceRoleId: "role-security-operator",
  },
  {
    roleId: "role-visitor-desk",
    permissionId: "permission-gates-manage",
    source: "inherited",
    sourceRoleId: "role-security-operator",
  },
  {
    roleId: "role-visitor-desk",
    permissionId: "permission-audit-view",
    source: "inherited",
    sourceRoleId: "role-security-operator",
  },
  {
    roleId: "role-organization-admin",
    permissionId: "permission-audit-export",
    source: "grant",
    grantId: "grant-audit-export-role-admin",
  },
] as const satisfies readonly EffectivePermissionAssignment[];

export const assignedUsers = [
  {
    id: "user-maya-patel",
    roleId: "role-visitor-desk",
    name: "Maya Patel",
    email: "maya.patel@example.test",
    organizationId: "org-north-campus",
    status: "active",
  },
  {
    id: "user-dion-chen",
    roleId: "role-security-operator",
    name: "Dion Chen",
    email: "dion.chen@example.test",
    organizationId: "org-north-campus",
    status: "active",
  },
  {
    id: "user-jordan-lee",
    roleId: "role-organization-admin",
    name: "Jordan Lee",
    email: "jordan.lee@example.test",
    organizationId: "org-north-campus",
    status: "active",
  },
] as const satisfies readonly AssignedUser[];

export const roleInheritances = [
  {
    id: "inherit-security-visitor-desk",
    parentRoleId: "role-security-operator",
    childRoleId: "role-visitor-desk",
    organizationId: "org-north-campus",
    status: "active",
  },
] as const satisfies readonly RoleInheritance[];

export const delegations = [
  {
    id: "delegation-org-admin-security-operator",
    sourceRoleId: "role-organization-admin",
    targetRoleId: "role-security-operator",
    permissionIds: [
      "permission-visitors-view",
      "permission-gates-manage",
    ],
    organizationId: "org-north-campus",
    status: "active",
  },
] as const satisfies readonly Delegation[];

export const permissionGrants = [
  {
    id: "grant-audit-export-role-admin",
    permissionId: "permission-audit-export",
    target: { type: "role", roleId: "role-organization-admin" },
    organizationId: "org-north-campus",
    status: "active",
  },
  {
    id: "grant-facilities-view-user-maya",
    permissionId: "permission-facilities-view",
    target: { type: "user", userId: "user-maya-patel" },
    organizationId: "org-north-campus",
    status: "active",
  },
] as const satisfies readonly PermissionGrant[];
