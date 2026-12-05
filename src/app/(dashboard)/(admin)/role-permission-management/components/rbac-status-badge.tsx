import { Badge } from "@/components/ui/badge";

import type { RbacStatus } from "../types/rbac";

interface RbacStatusBadgeProps {
  status: RbacStatus;
}

export function RbacStatusBadge({ status }: RbacStatusBadgeProps) {
  return (
    <Badge
      color={status === "active" ? "success" : "gray"}
      size="sm"
      variant="light"
    >
      {status === "active" ? "Active" : "Inactive"}
    </Badge>
  );
}
