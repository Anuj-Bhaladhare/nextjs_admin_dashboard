"use client";

import {
  ArrowRight,
  GitBranch,
  Grid2X2,
  KeyRound,
  ShieldCheck,
  Users,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Link } from "@/i18n/navigation";

import { RbacPageHeader } from "../components/rbac-page-header";
import { useRbacMockState } from "../components/rbac-mock-state-provider";
import { RbacStatusBadge } from "../components/rbac-status-badge";

const quickLinks = [
  {
    title: "Roles Management",
    description: "Review role definitions and assignments.",
    href: "/role-permission-management/roles",
    icon: Users,
  },
  {
    title: "Permissions Management",
    description: "Browse permissions by module.",
    href: "/role-permission-management/permissions",
    icon: KeyRound,
  },
  {
    title: "Modules Management",
    description: "Review the module catalog and hierarchy.",
    href: "/role-permission-management/modules",
    icon: Grid2X2,
  },
  {
    title: "Role Inheritance",
    description: "Inspect parent and child role relationships.",
    href: "/role-permission-management/role-inheritance",
    icon: GitBranch,
  },
  {
    title: "Access Management",
    description: "Manage delegations and permission grants.",
    href: "/role-permission-management/access-management",
    icon: ShieldCheck,
  },
] as const;

function formatUpdatedDate(date: string) {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(date));
}

export default function RbacOverviewPage() {
  const { roles, permissions, modules } = useRbacMockState();
  const summaryCards = [
    {
      label: "Total Roles",
      value: roles.length,
      description: "System and custom roles",
      icon: Users,
    },
    {
      label: "Active Roles",
      value: roles.filter((role) => role.status === "active").length,
      description: "Currently marked active",
      icon: ShieldCheck,
    },
    {
      label: "Total Permissions",
      value: permissions.length,
      description: "Available in the mock catalog",
      icon: KeyRound,
    },
    {
      label: "Total Modules",
      value: modules.length,
      description: "Permission groupings",
      icon: Grid2X2,
    },
  ];
  const recentRoles = [...roles]
    .sort((first, second) => second.updatedAt.localeCompare(first.updatedAt))
    .slice(0, 3);

  return (
    <>
      <RbacPageHeader
        title="Role & Permission Management"
        description="Review roles, permissions, modules, and access relationships in one place."
      />

      <section
        aria-label="RBAC summary"
        className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {summaryCards.map((card) => {
          const Icon = card.icon;

          return (
            <article
              className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/3"
              key={card.label}
            >
              <div className="flex items-center justify-between gap-4">
                <h2 className="text-sm font-medium text-gray-500 dark:text-gray-400">
                  {card.label}
                </h2>
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400">
                  <Icon aria-hidden="true" className="size-5" />
                </span>
              </div>
              <p className="mt-4 text-3xl font-semibold text-gray-800 dark:text-white/90">
                {card.value}
              </p>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                {card.description}
              </p>
            </article>
          );
        })}
      </section>

      <section className="mb-6 rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/3">
        <h2 className="text-base font-semibold text-gray-800 dark:text-white/90">
          How RBAC is organized
        </h2>
        <p className="mt-2 max-w-4xl text-sm leading-6 text-gray-600 dark:text-gray-300">
          Modules group permissions, and roles collect those permissions for
          assignment. Inheritance, delegations, and permission grants provide
          additional ways to review related access in this frontend mock.
        </p>
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(20rem,1fr)]">
        <section className="overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/3">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 p-4 dark:border-gray-800 sm:p-5">
            <div>
              <h2 className="text-base font-semibold text-gray-800 dark:text-white/90">
                Recently updated roles
              </h2>
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                Sorted by the latest mock update date.
              </p>
            </div>
            <Link
              className="inline-flex items-center gap-2 text-sm font-medium text-brand-600 hover:text-brand-700 dark:text-brand-400 dark:hover:text-brand-300"
              href="/role-permission-management/roles"
            >
              View all roles
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </div>

          <div className="overflow-x-auto">
            <Table className="min-w-[650px] text-left text-sm">
              <TableHeader>
                <TableRow className="border-b border-gray-200 bg-gray-50 dark:border-gray-800 dark:bg-gray-900/40">
                  {["Role", "Type", "Status", "Updated", "Details"].map(
                    (heading) => (
                      <TableCell
                        className="px-5 py-3.5 text-xs font-medium text-gray-500 uppercase dark:text-gray-400"
                        isHeader
                        key={heading}
                      >
                        {heading}
                      </TableCell>
                    ),
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {recentRoles.map((role) => (
                  <TableRow
                    className="border-b border-gray-100 last:border-b-0 dark:border-gray-800"
                    key={role.id}
                  >
                    <TableCell className="px-5 py-4">
                      <span className="block font-medium text-gray-800 dark:text-white/90">
                        {role.name}
                      </span>
                      <span className="mt-1 block font-mono text-xs text-gray-500 dark:text-gray-400">
                        {role.key}
                      </span>
                    </TableCell>
                    <TableCell className="px-5 py-4">
                      <Badge
                        color={role.type === "system" ? "primary" : "gray"}
                        size="sm"
                        variant="light"
                      >
                        {role.type === "system" ? "System" : "Custom"}
                      </Badge>
                    </TableCell>
                    <TableCell className="px-5 py-4">
                      <RbacStatusBadge status={role.status} />
                    </TableCell>
                    <TableCell className="whitespace-nowrap px-5 py-4 text-gray-600 dark:text-gray-300">
                      {formatUpdatedDate(role.updatedAt)}
                    </TableCell>
                    <TableCell className="px-5 py-4">
                      <Link
                        className="font-medium text-brand-600 hover:text-brand-700 dark:text-brand-400 dark:hover:text-brand-300"
                        href={`/role-permission-management/roles/${role.id}`}
                      >
                        View role
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </section>

        <section>
          <h2 className="mb-3 text-base font-semibold text-gray-800 dark:text-white/90">
            Quick navigation
          </h2>
          <nav aria-label="RBAC pages" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
            {quickLinks.map((item) => {
              const Icon = item.icon;

              return (
                <Link
                  className="group flex items-start gap-3 rounded-xl border border-gray-200 bg-white p-4 transition-colors hover:border-brand-300 hover:bg-gray-50 dark:border-gray-800 dark:bg-white/3 dark:hover:border-brand-500/40 dark:hover:bg-white/5"
                  href={item.href}
                  key={item.title}
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300">
                    <Icon aria-hidden="true" className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-gray-800 group-hover:text-brand-600 dark:text-white/90 dark:group-hover:text-brand-400">
                      {item.title}
                    </span>
                    <span className="mt-1 block text-xs leading-5 text-gray-500 dark:text-gray-400">
                      {item.description}
                    </span>
                  </span>
                  <ArrowRight
                    aria-hidden="true"
                    className="mt-1 size-4 shrink-0 text-gray-400 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-600 dark:group-hover:text-brand-400"
                  />
                </Link>
              );
            })}
          </nav>
        </section>
      </div>
    </>
  );
}
