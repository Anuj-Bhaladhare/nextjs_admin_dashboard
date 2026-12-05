import type { ReactNode } from "react";

import { RbacMockStateProvider } from "./components/rbac-mock-state-provider";

export default function RolePermissionManagementLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <RbacMockStateProvider>
      {children}
    </RbacMockStateProvider>
  );
}
