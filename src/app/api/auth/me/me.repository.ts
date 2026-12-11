import { getPostgresPool } from "@/lib/db/client";

const pool = getPostgresPool();

export interface MeProfile {
    id: string;
    first_name: string;
    last_name: string | null;
    username: string | null;
    email: string;
    mobile: string | null;
    status: string;
    email_verified_at: Date | null;
    mobile_verified_at: Date | null;
    failed_login_attempts: number;
    locked_until: Date | null;
    last_login_at: Date | null;
    created_by: string | null;
    updated_by: string | null;
    created_at: Date;
    updated_at: Date;
}

export interface MeCompany {
    name: string;
    logoUrl: string | null;
}

// Repository functions return data or null and throw on database errors (CLAUDE.md §5).
const MeRepository = () => {

    // Profile of a user by id (explicit columns: never password_hash).
    const getUserByUserId = async (userId: string): Promise<MeProfile | null> => {
        const result = await pool.query<MeProfile>(
            `SELECT id, first_name, last_name, username, email, mobile, status,
                    email_verified_at, mobile_verified_at, failed_login_attempts, locked_until,
                    last_login_at, created_by, updated_by, created_at, updated_at
             FROM core.users
             WHERE id = $1`,
            [userId],
        );

        return result.rows[0] ?? null;
    };

    // The single company (core.company_profile, one row). null on a database without the row.
    const getCompany = async (): Promise<MeCompany | null> => {
        const result = await pool.query<MeCompany>(
            `SELECT name, logo_url AS "logoUrl"
             FROM core.company_profile
             LIMIT 1`,
        );

        return result.rows[0] ?? null;
    };

    return [{ getUserByUserId, getCompany }] as const;
};

export default MeRepository;
