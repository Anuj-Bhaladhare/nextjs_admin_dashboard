
import { NextRequest, NextResponse } from "next/server";
import { ACCESS_TOKEN_COOKIE } from "@/lib/auth/cookie";
import { verifyAccessToken } from "@/lib/auth/jwt";

// Every page is private unless it is listed here (TASKS P1-01).
// API routes and static assets never reach the proxy (see `config.matcher`);
// API handlers do their own auth checks.
const publicRoutes = [
    "/login",
    "/register",
    "/forgot-password",
    "/reset-password",
    "/verify-email",
];

// Public outside production only; in production these require a login.
const nonProductionPublicRoutes = [
    "/api-docs",
];

// Logged-in users are sent to the dashboard instead of seeing these pages.
const guestOnlyRoutes = [
    "/login",
    "/register",
];

const AUTHENTICATED_HOME = "/dashboard";

const matchesRoute = (pathname: string, routes: string[]) => {
    return routes.some((route) => {
        return (
            pathname === route ||
            pathname.startsWith(`${route}/`)
        );
    });
};

const isPublicRoute = (pathname: string) => {
    if (matchesRoute(pathname, publicRoutes)) {
        return true;
    }

    if (process.env.NODE_ENV !== "production") {
        return matchesRoute(pathname, nonProductionPublicRoutes);
    }

    return false;
};

export const proxy = async (request: NextRequest) => {
    const { pathname } = request.nextUrl;

    const token = request.cookies.get(ACCESS_TOKEN_COOKIE)?.value;

    let payload = null;

    if (token) {
        try {
            payload = await verifyAccessToken(token);
        } catch {
            payload = null;
        }
    }

    const isAuthenticated = Boolean(payload);

    // Logged-in users do not need the login/register pages.
    if (isAuthenticated && matchesRoute(pathname, guestOnlyRoutes)) {
        return NextResponse.redirect(new URL(AUTHENTICATED_HOME, request.url));
    }

    // Private by default.
    if (!isPublicRoute(pathname) && !isAuthenticated) {
        const loginUrl = new URL("/login", request.url);

        loginUrl.searchParams.set("callbackUrl", pathname);

        const response = NextResponse.redirect(loginUrl);

        if (token) {
            response.cookies.delete(ACCESS_TOKEN_COOKIE);
        }

        return response;
    }

    // Remove invalid token.
    if (token && !isAuthenticated) {
        const response = NextResponse.next();

        response.cookies.delete(ACCESS_TOKEN_COOKIE);

        return response;
    }

    return NextResponse.next();
};

// `api/` and `api$` (not plain `api`) so that /api/* stays excluded
// while /api-docs still passes through the proxy.
export const config = {
    matcher: [
        "/((?!api/|api$|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
    ],
};
