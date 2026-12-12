// Request validation for /api/company and /api/company/settings (TASKS P6-01, P6-02). Pure functions: no DB.

// Request field → column. Column names come only from this map, never from the request.
export const COMPANY_UPDATE_COLUMNS = {
    name: "name",
    code: "code",
    description: "description",
    legalName: "legal_name",
    email: "email",
    phone: "phone",
    address: "address",
    timezone: "timezone",
    logoUrl: "logo_url",
} as const;

export type CompanyUpdateField = keyof typeof COMPANY_UPDATE_COLUMNS;
export type CompanyUpdate = Partial<Record<CompanyUpdateField, unknown>>;

export type Validation<T> = { ok: true; value: T } | { ok: false; message: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isTimeZone(value: string): boolean {
    try {
        new Intl.DateTimeFormat("en", { timeZone: value });
        return true;
    } catch {
        return false;
    }
}

function text(value: unknown, field: string, max: number, required: boolean): string | null | Error {
    if (value === null) {
        return required ? new Error(`${field} cannot be empty.`) : null;
    }
    if (typeof value !== "string") {
        return new Error(`${field} must be a string.`);
    }
    const trimmed = value.trim();
    if (trimmed === "") {
        return required ? new Error(`${field} cannot be empty.`) : null;
    }
    if (trimmed.length > max) {
        return new Error(`${field} must be at most ${max} characters.`);
    }
    return trimmed;
}

// PATCH /api/company: at least one field, only company_profile columns.
// Unknown fields (e.g. legacy tenant ids, status) are refused so callers notice them.
export function validateCompanyUpdate(body: Record<string, unknown>): Validation<CompanyUpdate> {
    const keys = Object.keys(body);
    if (keys.length === 0) {
        return { ok: false, message: "No company fields were provided for update." };
    }
    const unknown = keys.filter((key) => !(key in COMPANY_UPDATE_COLUMNS));
    if (unknown.length > 0) {
        return { ok: false, message: `Unknown field(s): ${unknown.join(", ")}.` };
    }

    const limits: Record<Exclude<CompanyUpdateField, "address">, { max: number; required: boolean }> = {
        name: { max: 200, required: true },
        code: { max: 80, required: true },
        description: { max: 5000, required: false },
        legalName: { max: 255, required: false },
        email: { max: 255, required: false },
        phone: { max: 30, required: false },
        timezone: { max: 64, required: true },
        logoUrl: { max: 2000, required: false },
    };

    const value: CompanyUpdate = {};
    for (const key of keys as CompanyUpdateField[]) {
        if (key === "address") {
            if (!isPlainObject(body.address)) {
                return { ok: false, message: "address must be an object." };
            }
            value.address = body.address;
            continue;
        }
        const checked = text(body[key], key, limits[key].max, limits[key].required);
        if (checked instanceof Error) {
            return { ok: false, message: checked.message };
        }
        if (key === "email" && checked !== null && !EMAIL.test(checked)) {
            return { ok: false, message: "email is not a valid email address." };
        }
        if (key === "timezone" && checked !== null && !isTimeZone(checked)) {
            return { ok: false, message: "timezone must be an IANA time zone, e.g. Asia/Kolkata." };
        }
        if (key === "logoUrl" && checked !== null && !/^(https?:\/\/|\/)/.test(checked)) {
            return { ok: false, message: "logoUrl must be an http(s) URL or a path starting with /." };
        }
        value[key] = checked;
    }
    return { ok: true, value };
}

// PUT /api/company/settings. Body and rules kept from the former per-tenant settings route:
// { setting_key, setting_value }, both required (a falsy setting_value is "incomplete", as before).
export function validateSettingInput(
    body: Record<string, unknown>,
): Validation<{ settingKey: string; settingValue: unknown }> {
    const { setting_key: settingKey, setting_value: settingValue } = body;
    if (!settingKey || !settingValue) {
        return { ok: false, message: "Settings payload is incomplete." };
    }
    if (typeof settingKey !== "string" || settingKey.trim() === "") {
        return { ok: false, message: "setting_key must be a non-empty string." };
    }
    if (settingKey.length > 150) {
        return { ok: false, message: "setting_key must be at most 150 characters." };
    }
    return { ok: true, value: { settingKey, settingValue } };
}
