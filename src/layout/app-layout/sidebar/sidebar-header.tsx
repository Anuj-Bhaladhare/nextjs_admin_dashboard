"use client";

import { SidebarHeader } from "@/components/ui/sidebar";
import { APP_NAME } from "@/constants/app";
import { Link } from "@/i18n/navigation";
import { useAppSelector } from "@/redux/hooks";
import { cn } from "@/utils";
import Image from "next/image";

interface AppSidebarHeaderProps {
  showContent: boolean;
}

// Company identity under the product logo (P7-06): name and logo from GET /api/auth/me → `company`
// (loaded once by the header's user dropdown into the company slice). Falls back to APP_NAME.
function CompanyIdentity() {
  const company = useAppSelector((state) => state.company);
  const name = company.loaded ? (company.name ?? APP_NAME) : null;

  return (
    <div className="mt-4 flex min-h-8 items-center gap-2.5" aria-live="polite">
      {company.logoUrl && (
        <Image
          src={company.logoUrl}
          alt=""
          width={32}
          height={32}
          unoptimized
          className="size-8 shrink-0 rounded-md object-contain"
        />
      )}
      {name && (
        <span
          className="truncate text-sm font-medium text-gray-700 dark:text-gray-300"
          title={name}
          data-testid="sidebar-company-name"
        >
          {name}
        </span>
      )}
    </div>
  );
}

export default function AppSidebarHeader({
  showContent,
}: AppSidebarHeaderProps) {
  return (
    <SidebarHeader className="px-5 py-8">
      <Link
        href="/"
        className={cn(
          "flex items-center",
          !showContent ? "justify-center" : "justify-start",
        )}
      >
        {showContent ? (
          <>
            <Image
              className="dark:hidden"
              src="/logo/logo.png"
              alt="Logo"
              width={150}
              height={40}
              priority
              style={{ width: "auto", height: "auto" }}
            />
            <Image
              className="hidden dark:block"
              src="/logo/logo.png"
              alt="Logo"
              width={150}
              height={40}
              priority
              style={{ width: "auto", height: "auto" }}
            />
          </>
        ) : (
          <Image
            src="/logo/logo-icon.png"
            alt="Logo"
            width={40}
            height={40}
            priority
            style={{ width: "auto", height: "auto" }}
          />
        )}
      </Link>
      {showContent && <CompanyIdentity />}
    </SidebarHeader>
  );
}
