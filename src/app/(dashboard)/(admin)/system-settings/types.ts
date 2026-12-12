// Types for /system-settings (TASKS P7-02). Shapes match GET/PATCH /api/company and GET/PUT /api/company/settings.

export interface CompanyAddress {
    line1?: string;
    line2?: string;
    city?: string;
    state?: string;
    postalCode?: string;
    country?: string;
    [key: string]: unknown;
}

export interface CompanyProfile {
    name: string;
    code: string;
    description: string | null;
    legal_name: string | null;
    email: string | null;
    phone: string | null;
    address: CompanyAddress;
    timezone: string;
    logo_url: string | null;
    updated_by: string | null;
    created_at: string;
    updated_at: string;
}

// PATCH /api/company body: camelCase, only the fields that changed; null clears a nullable field.
export interface CompanyProfileUpdate {
    name?: string;
    code?: string;
    description?: string | null;
    legalName?: string | null;
    email?: string | null;
    phone?: string | null;
    address?: CompanyAddress;
    timezone?: string;
    logoUrl?: string | null;
}

export interface AppSetting {
    setting_key: string;
    setting_value: unknown;
    updated_by: string | null;
    created_at: string;
    updated_at: string;
}

export interface ApiEnvelope<T> {
    status: boolean;
    message: string;
    data: T;
}

// What the page needs from GET /api/auth/me to decide which controls to show.
export interface SettingsAccess {
    canEditProfile: boolean;
    canReadSettings: boolean;
    canEditSettings: boolean;
}

// Result of a hook call: data, or the server's message (never throws to the component).
export type HookResult<T> = { ok: true; data: T; message: string } | { ok: false; message: string; status?: number };
