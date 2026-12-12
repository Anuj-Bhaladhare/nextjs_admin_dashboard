import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/authorize";
import swaggerConfig from "@/lib/swagger/swagger.config";

// OpenAPI spec for the /api-docs page. Same rule as the page (src/proxy.ts, P1-01):
// public outside production, logged-in users only in production (P10-02).
export const GET = async () => {
  if (process.env.NODE_ENV === "production") {
    const auth = await requireUser();
    if ("response" in auth) return auth.response;
  }

  return NextResponse.json(swaggerConfig, {
    headers: {
      "Cache-Control": "no-store",
    },
  });
};
