"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Building2, Settings2, SlidersHorizontal, type LucideIcon } from "lucide-react";
import useSystemSettings from "./hook";
import type { SettingsAccess } from "./types";
import CompanyProfileTab from "./components/company-profile-tab";
import SettingsTab from "./components/settings-tab";
import { Notice } from "./components/form-fields";

// /system-settings (TASKS P7-02): company profile + application settings for the single company.
// The (admin) layout already limits the page to
// SUPER_ADMIN/ADMIN; edit controls follow the permission codes from GET /api/auth/me.

type Tab = "profile" | "settings";

const tabs: { id: Tab; icon: LucideIcon }[] = [
  { id: "profile", icon: Building2 },
  { id: "settings", icon: SlidersHorizontal },
];

export default function SystemSettingsPage() {
  const t = useTranslations("systemSettings");
  const [{ getAccess }] = useSystemSettings();
  const [activeTab, setActiveTab] = useState<Tab>("profile");
  // Settings load on first open, then stay mounted so unsaved edits survive tab switches.
  const [settingsOpened, setSettingsOpened] = useState(false);
  const [access, setAccess] = useState<SettingsAccess | null>(null);
  const [accessError, setAccessError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getAccess(t("errors.loadAccess")).then((result) => {
      if (!active) return;
      if (result.ok) setAccess(result.data);
      else setAccessError(result.message);
    });
    return () => {
      active = false;
    };
  }, [getAccess, t]);

  const readOnly = access !== null && !access.canEditProfile && !access.canEditSettings;

  return (
    <main className="mx-auto max-w-7xl space-y-6 text-gray-800 dark:text-white/90">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm font-medium text-brand-600 dark:text-brand-400">
            <Settings2 className="size-4" aria-hidden="true" />
            {t("eyebrow")}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{t("title")}</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-gray-500 dark:text-gray-400">{t("subtitle")}</p>
        </div>
        {readOnly && (
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-gray-100 px-3 py-1.5 text-xs font-medium text-gray-500 dark:bg-white/10 dark:text-gray-400">
            <span className="size-1.5 rounded-full bg-gray-400" aria-hidden="true" />
            {t("readOnlyBadge")}
          </span>
        )}
      </header>

      <div className="rounded-2xl border border-gray-200 bg-white p-2 shadow-theme-xs dark:border-gray-800 dark:bg-white/3">
        <div role="tablist" aria-label={t("tabs.ariaLabel")} className="grid grid-cols-2 gap-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                id={`${tab.id}-tab`}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-controls={`${tab.id}-panel`}
                onClick={() => {
                  setActiveTab(tab.id);
                  if (tab.id === "settings") setSettingsOpened(true);
                }}
                className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-medium transition sm:min-h-12 ${
                  isSelected
                    ? "bg-brand-50 text-brand-700 shadow-theme-xs dark:bg-brand-500/10 dark:text-brand-300"
                    : "text-gray-500 hover:bg-gray-50 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-white/5 dark:hover:text-gray-200"
                }`}
              >
                <Icon className="size-4" aria-hidden="true" />
                <span>{t(`tabs.${tab.id}`)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {accessError && <Notice tone="error">{accessError}</Notice>}

      {access && (
        <>
          <div id="profile-panel" role="tabpanel" aria-labelledby="profile-tab" hidden={activeTab !== "profile"}>
            <CompanyProfileTab canEdit={access.canEditProfile} />
          </div>
          <div id="settings-panel" role="tabpanel" aria-labelledby="settings-tab" hidden={activeTab !== "settings"}>
            {settingsOpened && (
              <SettingsTab canRead={access.canReadSettings} canEdit={access.canEditSettings} />
            )}
          </div>
        </>
      )}
    </main>
  );
}
