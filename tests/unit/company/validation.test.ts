import { describe, expect, it } from "vitest";
import { validateCompanyUpdate, validateSettingInput } from "@/app/api/company/company.validation";

describe("validateCompanyUpdate (PATCH /api/company)", () => {
    it("needs at least one field and refuses unknown ones (organizationId, status)", () => {
        expect(validateCompanyUpdate({})).toEqual({
            ok: false,
            message: "No company fields were provided for update.",
        });
        expect(validateCompanyUpdate({ organizationId: "x" })).toMatchObject({
            ok: false,
            message: "Unknown field(s): organizationId.",
        });
        expect(validateCompanyUpdate({ name: "A", status: "ACTIVE" })).toMatchObject({ ok: false });
    });

    it("trims text, allows null on nullable fields, refuses null/empty on required ones", () => {
        expect(validateCompanyUpdate({ name: "  IFSS  ", description: null, legalName: "" })).toEqual({
            ok: true,
            value: { name: "IFSS", description: null, legalName: null },
        });
        for (const field of ["name", "code", "timezone"]) {
            expect(validateCompanyUpdate({ [field]: null }).ok).toBe(false);
            expect(validateCompanyUpdate({ [field]: "   " }).ok).toBe(false);
        }
        expect(validateCompanyUpdate({ name: 5 }).ok).toBe(false);
    });

    it("enforces column lengths", () => {
        expect(validateCompanyUpdate({ name: "x".repeat(200) }).ok).toBe(true);
        expect(validateCompanyUpdate({ name: "x".repeat(201) }).ok).toBe(false);
        expect(validateCompanyUpdate({ code: "x".repeat(81) }).ok).toBe(false);
        expect(validateCompanyUpdate({ phone: "1".repeat(31) }).ok).toBe(false);
    });

    it("checks email, timezone, logoUrl and address formats", () => {
        expect(validateCompanyUpdate({ email: "ops@example.test" }).ok).toBe(true);
        expect(validateCompanyUpdate({ email: "not-an-email" }).ok).toBe(false);
        expect(validateCompanyUpdate({ timezone: "Asia/Kolkata" }).ok).toBe(true);
        expect(validateCompanyUpdate({ timezone: "Mars/Olympus" }).ok).toBe(false);
        expect(validateCompanyUpdate({ logoUrl: "https://cdn.example.test/logo.png" }).ok).toBe(true);
        expect(validateCompanyUpdate({ logoUrl: "/images/logo.svg" }).ok).toBe(true);
        expect(validateCompanyUpdate({ logoUrl: "javascript:alert(1)" }).ok).toBe(false);
        expect(validateCompanyUpdate({ address: { city: "Pune" } }).ok).toBe(true);
        expect(validateCompanyUpdate({ address: ["Pune"] }).ok).toBe(false);
        expect(validateCompanyUpdate({ address: null }).ok).toBe(false);
    });
});

describe("validateSettingInput (PUT /api/company/settings)", () => {
    it("same rule as the organization route: both keys required, falsy value = incomplete", () => {
        expect(validateSettingInput({ setting_key: "notifications", setting_value: { email: true } })).toEqual({
            ok: true,
            value: { settingKey: "notifications", settingValue: { email: true } },
        });
        for (const body of [
            {},
            { setting_key: "a" },
            { setting_value: 1 },
            { setting_key: "a", setting_value: false },
        ]) {
            expect(validateSettingInput(body)).toEqual({ ok: false, message: "Settings payload is incomplete." });
        }
    });

    it("setting_key must be a string of at most 150 characters", () => {
        expect(validateSettingInput({ setting_key: 7, setting_value: 1 }).ok).toBe(false);
        expect(validateSettingInput({ setting_key: "   ", setting_value: 1 }).ok).toBe(false);
        expect(validateSettingInput({ setting_key: "k".repeat(150), setting_value: 1 }).ok).toBe(true);
        expect(validateSettingInput({ setting_key: "k".repeat(151), setting_value: 1 }).ok).toBe(false);
    });
});
