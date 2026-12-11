import "server-only";

import { redirect } from "next/navigation";
import { requireUser } from "./authorize";

// Page guard (server components / layouts): require a logged-in user whose role CODE is in allowedRoles.
// Not logged in → redirect to /login; role not allowed → redirect to /dashboard. Returns the user.
//
// allowedRoles: role CODES (e.g. "SUPER_ADMIN"), never display names.
// Delegates to lib/auth/authorize.ts (P4-07); prefer requirePermission() for new code.
export const requireRole = async (allowedRoles: string[]) => {
    const auth = await requireUser();

    if ("response" in auth) {
        redirect("/login");
    }

    if (!allowedRoles.includes(auth.user.role)) {
        redirect("/dashboard");
    }

    return auth.user;
};
