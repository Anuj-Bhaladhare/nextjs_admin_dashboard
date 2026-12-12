"use client";

// Form fields for /system-settings (TASKS P7-02, adapted from the former multi-tenant forms): same classes, now controlled, and read-only when the user may not edit.

export const inputClassName =
  "mt-2 h-11 w-full rounded-lg border border-gray-200 bg-white px-3.5 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-brand-500 focus:ring-3 focus:ring-brand-500/10 disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-600 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90 dark:placeholder:text-gray-500 dark:disabled:bg-white/3 dark:disabled:text-gray-300";

export const textareaClassName =
  "mt-2 w-full resize-y rounded-lg border border-gray-200 bg-white px-3.5 py-3 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-brand-500 focus:ring-3 focus:ring-brand-500/10 disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-600 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90 dark:placeholder:text-gray-500 dark:disabled:bg-white/3 dark:disabled:text-gray-300";

interface BaseFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  readOnly: boolean;
  required?: boolean;
  optionalLabel?: string;
  maxLength?: number;
  help?: string;
  placeholder?: string;
}

function FieldLabel({
  id,
  label,
  required,
  optionalLabel,
}: Pick<BaseFieldProps, "id" | "label" | "required" | "optionalLabel">) {
  return (
    <label htmlFor={id} className="text-sm font-medium">
      {label} {required && <span className="text-red-500">*</span>}
      {!required && optionalLabel && (
        <span className="font-normal text-gray-400">{optionalLabel}</span>
      )}
    </label>
  );
}

export function TextField({
  id,
  label,
  value,
  onChange,
  readOnly,
  required = false,
  optionalLabel,
  maxLength,
  help,
  placeholder,
  type = "text",
  mono = false,
  list,
}: BaseFieldProps & { type?: "text" | "email" | "tel" | "url"; mono?: boolean; list?: string }) {
  return (
    <div>
      <FieldLabel id={id} label={label} required={required} optionalLabel={optionalLabel} />
      <input
        id={id}
        name={id}
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={readOnly}
        required={required}
        maxLength={maxLength}
        placeholder={placeholder}
        list={list}
        aria-describedby={help ? `${id}-help` : undefined}
        className={`${inputClassName} ${mono ? "font-mono" : ""}`}
      />
      {help && (
        <p id={`${id}-help`} className="mt-1.5 text-xs leading-5 text-gray-500 dark:text-gray-400">
          {help}
        </p>
      )}
    </div>
  );
}

export function TextAreaField({
  id,
  label,
  value,
  onChange,
  readOnly,
  optionalLabel,
  maxLength,
  help,
  placeholder,
  rows = 4,
}: BaseFieldProps & { rows?: number }) {
  return (
    <div>
      <FieldLabel id={id} label={label} optionalLabel={optionalLabel} />
      <textarea
        id={id}
        name={id}
        rows={rows}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={readOnly}
        maxLength={maxLength}
        placeholder={placeholder}
        aria-describedby={help ? `${id}-help` : undefined}
        className={textareaClassName}
      />
      {help && (
        <p id={`${id}-help`} className="mt-1.5 text-xs leading-5 text-gray-500 dark:text-gray-400">
          {help}
        </p>
      )}
    </div>
  );
}

export function SectionCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-theme-xs sm:p-6 dark:border-gray-800 dark:bg-white/3">
      <h3 className="text-sm font-semibold tracking-wide text-gray-500 uppercase dark:text-gray-400">
        {title}
      </h3>
      <div className="mt-4 grid gap-5 sm:grid-cols-2">{children}</div>
    </section>
  );
}

export function Notice({
  tone = "info",
  children,
}: {
  tone?: "info" | "error";
  children: React.ReactNode;
}) {
  const classes =
    tone === "error"
      ? "border-red-100 bg-red-50 text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-300"
      : "border-brand-100 bg-brand-50/70 text-gray-700 dark:border-brand-500/20 dark:bg-brand-500/5 dark:text-gray-300";
  return (
    <p role={tone === "error" ? "alert" : "status"} className={`rounded-xl border px-4 py-3 text-sm ${classes}`}>
      {children}
    </p>
  );
}
