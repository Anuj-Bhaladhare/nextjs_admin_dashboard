import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";

import { RbacPageHeader } from "../components/rbac-page-header";
import { DelegationsPanel } from "../components/access-management/delegations-panel";
import { PermissionGrantsPanel } from "../components/access-management/permission-grants-panel";

export default function AccessManagementPage() {
  return (
    <>
      <RbacPageHeader
        title="Access Management"
        description="Review delegated capabilities and additional permission grants."
      />

      <Tabs defaultValue="delegations">
        <div className="overflow-x-auto">
          <TabsList className="min-w-max" variant="line">
            <TabsTrigger value="delegations">Delegations</TabsTrigger>
            <TabsTrigger value="permission-grants">Permission Grants</TabsTrigger>
          </TabsList>
        </div>
        <TabsContent className="pt-4" value="delegations">
          <DelegationsPanel />
        </TabsContent>
        <TabsContent className="pt-4" value="permission-grants">
          <PermissionGrantsPanel />
        </TabsContent>
      </Tabs>
    </>
  );
}
