import type { ReactNode } from "react";

import { RbacPageHeader } from "./rbac-page-header";

interface RbacPagePlaceholderProps {
  title: string;
  description: string;
  children?: ReactNode;
}

export function RbacPagePlaceholder({
  title,
  description,
  children,
}: RbacPagePlaceholderProps) {
  return (
    <>
      <RbacPageHeader title={title} description={description} />
      <section
        aria-label={`${title} foundation status`}
        className="rounded-xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-white/3"
      >
        <h3 className="text-base font-medium text-gray-800 dark:text-white/90">
          Foundation prepared
        </h3>
        <p className="mt-2 text-sm leading-6 text-gray-500 dark:text-gray-400">
          This route is ready for its planned page implementation. No API or
          persistent data is connected in this phase.
        </p>
        {children ? <div className="mt-4">{children}</div> : null}
      </section>
    </>
  );
}
