import "server-only";
import { getPostgresPool } from "@/lib/db/client";
import { COMPANY_UPDATE_COLUMNS, type CompanyUpdate, type CompanyUpdateField } from "./company.validation";

// Company profile, app settings and user statistics (TASKS P6-01..P6-03).
// Repository functions return data or null and throw on database errors (CLAUDE.md §5).

const pool = getPostgresPool();

export interface CompanyProfile {
    name: string;
    code: string;
    description: string | null;
    legal_name: string | null;
    email: string | null;
    phone: string | null;
    address: Record<string, unknown>;
    timezone: string;
    logo_url: string | null;
    updated_by: string | null;
    created_at: Date;
    updated_at: Date;
}

const PROFILE_COLUMNS = `name, code, description, legal_name, email, phone, address, timezone, logo_url,
           updated_by, created_at, updated_at`;

export interface AppSetting {
    setting_key: string;
    setting_value: unknown;
    updated_by: string | null;
    created_at: Date;
    updated_at: Date;
}

const SETTING_COLUMNS = "setting_key, setting_value, updated_by, created_at, updated_at";

export interface UserStatistics {
    total_users: number;
    active_users: number;
    invited_users: number;
    suspended_users: number;
    disabled_users: number;
    locked_users: number;
}

export async function getCompanyProfile(): Promise<CompanyProfile | null> {
    const result = await pool.query(`SELECT ${PROFILE_COLUMNS} FROM core.company_profile WHERE id = TRUE`);
    return result.rows[0] ?? null;
}

// Updates the single company row. Returns { before, after }, or null when the row does not exist.
export async function updateCompanyProfile(
    changes: CompanyUpdate,
    actorId: string,
): Promise<{ before: CompanyProfile; after: CompanyProfile } | null> {
    const fields = Object.keys(changes) as CompanyUpdateField[];
    const values: unknown[] = [];
    const assignments = fields.map((field) => {
        const column = COMPANY_UPDATE_COLUMNS[field];
        const value = changes[field];
        values.push(column === "address" ? JSON.stringify(value) : value);
        return column === "address" ? `${column} = $${values.length}::jsonb` : `${column} = $${values.length}`;
    });
    values.push(actorId);
    assignments.push(`updated_by = $${values.length}`, "updated_at = NOW()");

    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        const before = await client.query(
            `SELECT ${PROFILE_COLUMNS} FROM core.company_profile WHERE id = TRUE FOR UPDATE`,
        );
        if (before.rows.length === 0) {
            await client.query("ROLLBACK");
            return null;
        }
        const after = await client.query(
            `UPDATE core.company_profile SET ${assignments.join(", ")} WHERE id = TRUE RETURNING ${PROFILE_COLUMNS}`,
            values,
        );
        await client.query("COMMIT");
        return { before: before.rows[0], after: after.rows[0] };
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
}

export async function listAppSettings(): Promise<AppSetting[]> {
    const result = await pool.query(`SELECT ${SETTING_COLUMNS} FROM core.app_settings ORDER BY setting_key`);
    return result.rows;
}

// Creates or replaces one setting. Returns the previous row (null if the key was new) and the stored row.
export async function upsertAppSetting(
    settingKey: string,
    settingValue: unknown,
    actorId: string,
): Promise<{ before: AppSetting | null; after: AppSetting }> {
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        const before = await client.query(
            `SELECT ${SETTING_COLUMNS} FROM core.app_settings WHERE setting_key = $1 FOR UPDATE`,
            [settingKey],
        );
        const after = await client.query(
            `INSERT INTO core.app_settings (setting_key, setting_value, updated_by)
             VALUES ($1, $2::jsonb, $3)
             ON CONFLICT (setting_key) DO UPDATE
                SET setting_value = EXCLUDED.setting_value,
                    updated_by = EXCLUDED.updated_by,
                    updated_at = NOW()
             RETURNING ${SETTING_COLUMNS}`,
            [settingKey, JSON.stringify(settingValue), actorId],
        );
        await client.query("COMMIT");
        return { before: before.rows[0] ?? null, after: after.rows[0] };
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
}

// Single company: every user is a member, so the counts come from core.users (no membership table).
export async function getUserStatistics(): Promise<UserStatistics> {
    const result = await pool.query(
        `SELECT COUNT(*)::int AS total_users,
                COUNT(*) FILTER (WHERE status = 'ACTIVE')::int    AS active_users,
                COUNT(*) FILTER (WHERE status = 'INVITED')::int   AS invited_users,
                COUNT(*) FILTER (WHERE status = 'SUSPENDED')::int AS suspended_users,
                COUNT(*) FILTER (WHERE status = 'DISABLED')::int  AS disabled_users,
                COUNT(*) FILTER (WHERE status = 'LOCKED')::int    AS locked_users
           FROM core.users`,
    );
    return result.rows[0];
}
