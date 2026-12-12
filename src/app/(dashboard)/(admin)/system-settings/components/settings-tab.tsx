"use client";

import { useEffect, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import toast from "react-hot-toast";
import { Braces, Check, Code2, FileJson2, Info, Plus, Search } from "lucide-react";
import useSystemSettings from "../hook";
import type { AppSetting } from "../types";
import { Notice } from "./form-fields";

// List + JSON editor (TASKS P7-02, adapted from the former multi-tenant settings page),
// wired to GET/PUT /api/company/settings. There is no delete endpoint, so there is no delete button.

const pretty = (value: unknown) => JSON.stringify(value, null, 2);

type Editor = { mode: "existing" | "new"; key: string; value: string };

export default function SettingsTab({ canRead, canEdit }: { canRead: boolean; canEdit: boolean }) {
  const t = useTranslations("systemSettings");
  const format = useFormatter();
  const [{ getSettings, updateSetting }] = useSystemSettings();

  const [settings, setSettings] = useState<AppSetting[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [editor, setEditor] = useState<Editor | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!canRead) return;
    let active = true;
    getSettings(t("settings.loadError")).then((result) => {
      if (!active) return;
      if (result.ok) setSettings(result.data);
      else setLoadError(result.message);
    });
    return () => {
      active = false;
    };
  }, [canRead, getSettings, t]);

  if (!canRead) return <Notice>{t("settings.noAccess")}</Notice>;
  if (loadError) return <Notice tone="error">{loadError}</Notice>;
  if (!settings) return <Notice>{t("settings.loading")}</Notice>;

  const query = search.trim().toLowerCase();
  const visible = settings.filter((s) => s.setting_key.toLowerCase().includes(query));
  const selected = editor?.mode === "existing" ? settings.find((s) => s.setting_key === editor.key) : undefined;
  const dirty = editor !== null && (editor.mode === "new" || (selected !== undefined && editor.value !== pretty(selected.setting_value)));

  const open = (setting: AppSetting) =>
    setEditor({ mode: "existing", key: setting.setting_key, value: pretty(setting.setting_value) });

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editor) return;
    const key = editor.key.trim();
    if (!key) {
      toast.error(t("settings.keyRequired"));
      return;
    }
    let value: unknown;
    try {
      value = JSON.parse(editor.value);
    } catch {
      toast.error(t("settings.invalidJson"));
      return;
    }
    setSaving(true);
    const toastId = toast.loading(t("settings.saving"));
    const result = await updateSetting(key, value, t("errors.generic"));
    setSaving(false);
    if (!result.ok) {
      toast.error(result.message, { id: toastId });
      return;
    }
    const saved = result.data;
    setSettings((current) =>
      [...(current ?? []).filter((s) => s.setting_key !== saved.setting_key), saved].sort((a, b) =>
        a.setting_key.localeCompare(b.setting_key),
      ),
    );
    setEditor({ mode: "existing", key: saved.setting_key, value: pretty(saved.setting_value) });
    toast.success(t("settings.saved", { key: saved.setting_key }), { id: toastId });
  };

  const when = (date: string) => format.dateTime(new Date(date), { dateStyle: "medium", timeStyle: "short" });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold">{t("settings.heading")}</h2>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{t("settings.description")}</p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={() => setEditor({ mode: "new", key: "", value: "{\n  \n}" })}
            className="inline-flex h-10 w-fit items-center gap-2 rounded-lg bg-brand-600 px-4 text-sm font-medium text-white shadow-theme-xs transition hover:bg-brand-700"
          >
            <Plus className="size-4" aria-hidden="true" />
            {t("settings.add")}
          </button>
        )}
      </div>

      {!canEdit && <Notice>{t("settings.readOnlyNotice")}</Notice>}

      <section className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <article className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-theme-xs dark:border-gray-800 dark:bg-white/3">
          <div className="border-b border-gray-100 p-4 dark:border-gray-800">
            <label className="relative block">
              <span className="sr-only">{t("settings.searchLabel")}</span>
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-gray-400" aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t("settings.searchPlaceholder")}
                className="h-10 w-full rounded-lg border border-gray-200 bg-white pr-3 pl-10 text-sm outline-none placeholder:text-gray-400 focus:border-brand-500 focus:ring-3 focus:ring-brand-500/10 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
              />
            </label>
          </div>

          {visible.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-gray-500 dark:text-gray-400">
              {canEdit && settings.length === 0 ? t("settings.emptyEditable") : t("settings.empty")}
            </p>
          ) : (
            <ul className="divide-y divide-gray-100 dark:divide-gray-800">
              {visible.map((setting) => {
                const isSelected = editor?.mode === "existing" && editor.key === setting.setting_key;
                return (
                  <li key={setting.setting_key}>
                    <button
                      type="button"
                      onClick={() => open(setting)}
                      aria-current={isSelected ? "true" : undefined}
                      className={`w-full px-5 py-4 text-left transition ${
                        isSelected ? "bg-brand-50/70 dark:bg-brand-500/8" : "hover:bg-gray-50 dark:hover:bg-white/3"
                      }`}
                    >
                      <span className="flex items-center justify-between gap-3">
                        <span className="flex min-w-0 items-center gap-2">
                          <Code2 className={`size-4 shrink-0 ${isSelected ? "text-brand-600 dark:text-brand-400" : "text-gray-400"}`} aria-hidden="true" />
                          <span className="truncate font-mono text-sm font-medium">{setting.setting_key}</span>
                        </span>
                        {isSelected && <Check className="size-4 shrink-0 text-brand-600 dark:text-brand-400" aria-hidden="true" />}
                      </span>
                      <span className="mt-2 flex items-center justify-between pl-6 text-[11px] text-gray-400 dark:text-gray-500">
                        <span className="inline-flex items-center gap-1.5">
                          <FileJson2 className="size-3.5" aria-hidden="true" />
                          JSON
                        </span>
                        <span>{t("settings.updated", { date: when(setting.updated_at) })}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="border-t border-gray-100 px-5 py-3 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
            {t("settings.count", { count: settings.length })}
          </div>
        </article>

        {editor === null ? (
          <Notice>{t("settings.selectHint")}</Notice>
        ) : (
          <form
            onSubmit={save}
            className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-theme-xs dark:border-gray-800 dark:bg-white/3"
          >
            <div className="flex items-center gap-3 border-b border-gray-100 px-5 py-4 sm:px-6 dark:border-gray-800">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-400">
                <FileJson2 className="size-5" aria-hidden="true" />
              </span>
              <h3 className="font-mono text-sm font-semibold">
                {editor.mode === "new" ? t("settings.newSetting") : editor.key}
              </h3>
            </div>

            <div className="space-y-5 p-5 sm:p-6">
              {editor.mode === "new" && (
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <label htmlFor="setting-key" className="text-sm font-medium">
                      {t("settings.key")} <span className="text-red-500">*</span>
                    </label>
                    <span className="text-xs text-gray-400">{editor.key.length} / 150</span>
                  </div>
                  <input
                    id="setting-key"
                    type="text"
                    value={editor.key}
                    onChange={(event) => setEditor({ ...editor, key: event.target.value })}
                    required
                    maxLength={150}
                    disabled={saving}
                    aria-describedby="setting-key-help"
                    className="mt-2 h-11 w-full rounded-lg border border-gray-200 bg-white px-3.5 font-mono text-sm text-gray-800 outline-none transition focus:border-brand-500 focus:ring-3 focus:ring-brand-500/10 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
                  />
                  <p id="setting-key-help" className="mt-1.5 text-xs text-gray-500 dark:text-gray-400">
                    {t("settings.keyHelp")}
                  </p>
                </div>
              )}

              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="setting-value" className="text-sm font-medium">
                    {t("settings.value")} {canEdit && <span className="text-red-500">*</span>}
                  </label>
                  <span className="inline-flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
                    <Braces className="size-3.5" aria-hidden="true" />
                    JSON
                  </span>
                </div>
                <div className="overflow-hidden rounded-xl border border-gray-200 bg-[#101828] focus-within:border-brand-500 focus-within:ring-3 focus-within:ring-brand-500/10 dark:border-gray-700">
                  <textarea
                    id="setting-value"
                    value={editor.value}
                    onChange={(event) => setEditor({ ...editor, value: event.target.value })}
                    readOnly={!canEdit || saving}
                    spellCheck={false}
                    rows={12}
                    aria-describedby="setting-value-help"
                    className="w-full resize-y border-0 bg-transparent px-4 py-4 font-mono text-[13px] leading-6 text-sky-100 outline-none focus:ring-0"
                  />
                </div>
                {canEdit && (
                  <p id="setting-value-help" className="mt-2 flex items-start gap-2 text-xs leading-5 text-gray-500 dark:text-gray-400">
                    <Info className="mt-0.5 size-3.5 shrink-0 text-brand-500" aria-hidden="true" />
                    {t("settings.valueHelp")}
                  </p>
                )}
              </div>
            </div>

            {canEdit && (
              <div className="flex flex-col-reverse gap-2 border-t border-gray-100 bg-gray-50/70 px-5 py-4 sm:flex-row sm:justify-end sm:px-6 dark:border-gray-800 dark:bg-white/2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => (selected ? open(selected) : setEditor(null))}
                  className="inline-flex h-9 items-center justify-center rounded-lg border border-gray-200 bg-white px-3.5 text-sm font-medium text-gray-600 transition hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-white/5"
                >
                  {t("settings.discard")}
                </button>
                <button
                  type="submit"
                  disabled={!dirty || saving}
                  className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-brand-600 px-3.5 text-sm font-medium text-white shadow-theme-xs transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Check className="size-4" aria-hidden="true" />
                  {saving ? t("settings.saving") : t("settings.save")}
                </button>
              </div>
            )}
          </form>
        )}
      </section>
    </div>
  );
}
