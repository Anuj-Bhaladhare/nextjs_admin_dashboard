"use client";

import { useEffect, useMemo, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import toast from "react-hot-toast";
import { Check, Clock3, RotateCcw } from "lucide-react";
import useSystemSettings from "../hook";
import type { CompanyAddress, CompanyProfile, CompanyProfileUpdate } from "../types";
import { Notice, SectionCard, TextAreaField, TextField } from "./form-fields";

// Form state: every field as a string (inputs are controlled).
const ADDRESS_KEYS = ["line1", "line2", "city", "state", "postalCode", "country"] as const;
type AddressKey = (typeof ADDRESS_KEYS)[number];

interface ProfileForm {
  name: string;
  code: string;
  description: string;
  legalName: string;
  email: string;
  phone: string;
  logoUrl: string;
  timezone: string;
  address: Record<AddressKey, string>;
}

function toForm(profile: CompanyProfile): ProfileForm {
  const address = profile.address ?? {};
  return {
    name: profile.name ?? "",
    code: profile.code ?? "",
    description: profile.description ?? "",
    legalName: profile.legal_name ?? "",
    email: profile.email ?? "",
    phone: profile.phone ?? "",
    logoUrl: profile.logo_url ?? "",
    timezone: profile.timezone ?? "",
    address: Object.fromEntries(
      ADDRESS_KEYS.map((key) => [key, typeof address[key] === "string" ? (address[key] as string) : ""]),
    ) as Record<AddressKey, string>,
  };
}

const nullable = (value: string): string | null => (value.trim() === "" ? null : value.trim());

// PATCH body with only the changed fields (the API refuses unknown fields and needs at least one).
function changesBetween(profile: CompanyProfile, form: ProfileForm): CompanyProfileUpdate {
  const before = toForm(profile);
  const changes: CompanyProfileUpdate = {};
  if (form.name.trim() !== before.name) changes.name = form.name.trim();
  if (form.code.trim() !== before.code) changes.code = form.code.trim();
  if (form.timezone.trim() !== before.timezone) changes.timezone = form.timezone.trim();
  if (nullable(form.description) !== nullable(before.description)) changes.description = nullable(form.description);
  if (nullable(form.legalName) !== nullable(before.legalName)) changes.legalName = nullable(form.legalName);
  if (nullable(form.email) !== nullable(before.email)) changes.email = nullable(form.email);
  if (nullable(form.phone) !== nullable(before.phone)) changes.phone = nullable(form.phone);
  if (nullable(form.logoUrl) !== nullable(before.logoUrl)) changes.logoUrl = nullable(form.logoUrl);

  if (ADDRESS_KEYS.some((key) => form.address[key].trim() !== before.address[key])) {
    // Keep keys this form does not edit; drop emptied ones.
    const address: CompanyAddress = { ...(profile.address ?? {}) };
    for (const key of ADDRESS_KEYS) {
      const value = form.address[key].trim();
      if (value) address[key] = value;
      else delete address[key];
    }
    changes.address = address;
  }
  return changes;
}

function timeZones(): string[] {
  const intl = Intl as unknown as { supportedValuesOf?: (key: string) => string[] };
  return intl.supportedValuesOf?.("timeZone") ?? [];
}

export default function CompanyProfileTab({ canEdit }: { canEdit: boolean }) {
  const t = useTranslations("systemSettings");
  const format = useFormatter();
  const [{ getCompanyProfile, updateCompanyProfile }] = useSystemSettings();

  const [profile, setProfile] = useState<CompanyProfile | null>(null);
  const [form, setForm] = useState<ProfileForm | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const zones = useMemo(() => timeZones(), []);

  useEffect(() => {
    let active = true;
    getCompanyProfile(t("profile.loadError")).then((result) => {
      if (!active) return;
      if (result.ok) {
        setProfile(result.data);
        setForm(toForm(result.data));
      } else {
        setLoadError(result.status === 404 ? t("profile.notSetUp") : result.message);
      }
    });
    return () => {
      active = false;
    };
  }, [getCompanyProfile, t]);

  if (loadError) return <Notice tone="error">{loadError}</Notice>;
  if (!profile || !form) return <Notice>{t("profile.loading")}</Notice>;

  const readOnly = !canEdit || saving;
  const changes = changesBetween(profile, form);
  const dirty = Object.keys(changes).length > 0;
  const set = (field: Exclude<keyof ProfileForm, "address">) => (value: string) =>
    setForm((current) => (current ? { ...current, [field]: value } : current));
  const setAddress = (key: AddressKey) => (value: string) =>
    setForm((current) => (current ? { ...current, address: { ...current.address, [key]: value } } : current));
  const optional = t("profile.optional");

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!dirty) {
      toast(t("profile.noChanges"));
      return;
    }
    setSaving(true);
    const toastId = toast.loading(t("profile.saving"));
    const result = await updateCompanyProfile(changes, t("errors.generic"));
    setSaving(false);
    if (result.ok) {
      setProfile(result.data);
      setForm(toForm(result.data));
      toast.success(t("profile.saved"), { id: toastId });
    } else {
      toast.error(result.message, { id: toastId });
    }
  };

  return (
    <form onSubmit={save} className="space-y-6" aria-labelledby="company-profile-heading">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id="company-profile-heading" className="text-lg font-semibold">
            {t("profile.heading")}
          </h2>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{t("profile.description")}</p>
        </div>
        <p className="inline-flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
          <Clock3 className="size-3.5" aria-hidden="true" />
          {t("profile.lastUpdated", {
            date: format.dateTime(new Date(profile.updated_at), { dateStyle: "medium", timeStyle: "short" }),
          })}
        </p>
      </div>

      {!canEdit && <Notice>{t("profile.readOnlyNotice")}</Notice>}

      <SectionCard title={t("profile.sections.identity")}>
        <TextField id="company-name" label={t("profile.fields.name")} value={form.name} onChange={set("name")} readOnly={readOnly} required maxLength={200} />
        <TextField id="company-code" label={t("profile.fields.code")} value={form.code} onChange={set("code")} readOnly={readOnly} required maxLength={80} mono help={t("profile.fields.codeHelp")} />
        <TextField id="company-legal-name" label={t("profile.fields.legalName")} value={form.legalName} onChange={set("legalName")} readOnly={readOnly} optionalLabel={optional} maxLength={255} />
        <TextField id="company-logo-url" label={t("profile.fields.logoUrl")} value={form.logoUrl} onChange={set("logoUrl")} readOnly={readOnly} optionalLabel={optional} maxLength={2000} help={t("profile.fields.logoUrlHelp")} />
        <div className="sm:col-span-2">
          <TextAreaField id="company-description" label={t("profile.fields.description")} value={form.description} onChange={set("description")} readOnly={readOnly} optionalLabel={optional} maxLength={5000} />
        </div>
      </SectionCard>

      <SectionCard title={t("profile.sections.contact")}>
        <TextField id="company-email" type="email" label={t("profile.fields.email")} value={form.email} onChange={set("email")} readOnly={readOnly} optionalLabel={optional} maxLength={255} />
        <TextField id="company-phone" type="tel" label={t("profile.fields.phone")} value={form.phone} onChange={set("phone")} readOnly={readOnly} optionalLabel={optional} maxLength={30} />
      </SectionCard>

      <SectionCard title={t("profile.sections.address")}>
        {ADDRESS_KEYS.map((key) => (
          <TextField key={key} id={`company-address-${key}`} label={t(`profile.fields.${key}`)} value={form.address[key]} onChange={setAddress(key)} readOnly={readOnly} optionalLabel={optional} maxLength={200} />
        ))}
      </SectionCard>

      <SectionCard title={t("profile.sections.regional")}>
        <TextField id="company-timezone" label={t("profile.fields.timezone")} value={form.timezone} onChange={set("timezone")} readOnly={readOnly} required maxLength={64} list="company-timezones" help={t("profile.fields.timezoneHelp")} />
        <datalist id="company-timezones">
          {zones.map((zone) => (
            <option key={zone} value={zone} />
          ))}
        </datalist>
      </SectionCard>

      {canEdit && (
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => setForm(toForm(profile))}
            disabled={!dirty || saving}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-gray-200 bg-white px-4 text-sm font-medium text-gray-600 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-white/5"
          >
            <RotateCcw className="size-4" aria-hidden="true" />
            {t("profile.discard")}
          </button>
          <button
            type="submit"
            disabled={!dirty || saving}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 text-sm font-medium text-white shadow-theme-xs transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Check className="size-4" aria-hidden="true" />
            {saving ? t("profile.saving") : t("profile.save")}
          </button>
        </div>
      )}
    </form>
  );
}
