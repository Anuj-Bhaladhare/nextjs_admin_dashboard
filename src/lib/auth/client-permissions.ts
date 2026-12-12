// Client-side permission hint (P7-02): mirrors hasPermission() in lib/auth/authorize.ts for showing or
// hiding UI controls. It is NOT a security check — every API route checks requirePermission() itself.
// Input is the `user` object returned by GET /api/auth/me (`permissions`, `is_super_admin`).

export interface PermissionHolder {
    permissions?: readonly string[] | null;
    is_super_admin?: boolean | null;
}

export function userCan(user: PermissionHolder | null | undefined, code: string): boolean {
    if (!user) {
        return false;
    }
    if (user.is_super_admin === true) {
        return true;
    }
    return Array.isArray(user.permissions) && user.permissions.includes(code);
}
