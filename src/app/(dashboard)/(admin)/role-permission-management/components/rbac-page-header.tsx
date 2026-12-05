import type { ReactNode } from "react";

import PageBreadcrumb from "@/components/common/page-breadcrumb";

interface RbacPageHeaderProps {
  title: string;
  description: string;
  actions?: ReactNode;
}

export function RbacPageHeader({
  title,
  description,
  actions,
}: RbacPageHeaderProps) {
  return (
    <header className="mb-6">
      <PageBreadcrumb pageTitle={title} />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <p className="max-w-3xl text-sm leading-6 text-gray-500 dark:text-gray-400">
          {description}
        </p>
        {actions ? <div className="flex shrink-0 gap-2">{actions}</div> : null}
      </div>
    </header>
  );
}
