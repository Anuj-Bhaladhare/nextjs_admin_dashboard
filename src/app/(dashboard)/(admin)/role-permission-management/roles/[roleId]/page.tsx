import { Suspense } from "react";

import { RoleDetailsWorkspace } from "../../components/roles/role-details-workspace";

interface RoleDetailsPageProps {
  params: Promise<{ roleId: string }>;
}

async function ResolvedRoleDetails({
  params,
}: RoleDetailsPageProps) {
  const { roleId } = await params;

  return <RoleDetailsWorkspace key={roleId} roleId={roleId} />;
}

function RoleDetailsLoading() {
  return (
    <div
      aria-label="Loading role details"
      className="space-y-5"
      role="status"
    >
      <div className="h-7 w-56 animate-pulse rounded bg-gray-200 dark:bg-gray-800" />
      <div className="h-20 animate-pulse rounded-xl bg-gray-100 dark:bg-gray-900" />
      <div className="h-12 animate-pulse rounded-lg bg-gray-100 dark:bg-gray-900" />
      <span className="sr-only">Loading role details...</span>
    </div>
  );
}

export default function RoleDetailsPage(props: RoleDetailsPageProps) {
  return (
    <Suspense fallback={<RoleDetailsLoading />}>
      <ResolvedRoleDetails params={props.params} />
    </Suspense>
  );
}
