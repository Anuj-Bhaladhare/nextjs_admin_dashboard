export interface CurrentUser {
    id: string;
    email: string;
    username: string;
    mobile: string;
    first_name: string;
    last_name: string;
    role: string | null;        // role CODE, e.g. SUPER_ADMIN
    role_name?: string | null;  // display name
    session_id: string | null;
    role_id: string | null;
    status: string;
    email_verified_at: string | null;
    mobile_verified_at: string | null;
    created_at: string;
    updated_at: string;
    created_by: string | null;
    updated_by: string | null;
    last_login_at: string | null;
    locked_until: string | null;
    failed_login_attempts: number;
    permissions?: string[];     // effective permission codes (UI hints only; the API checks again)
    is_super_admin?: boolean;   // SUPER_ADMIN passes every permission check
}

export interface UserProfile {
    email: string;
}

export interface CurrentCompany {
    name: string;
    logoUrl: string | null;
}

export interface CurrentUserResponse {
    status: boolean;
    user: CurrentUser | null;
    company?: CurrentCompany | null;   // core.company_profile (null when the row does not exist)
}
