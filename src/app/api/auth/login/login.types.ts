export interface LoginBody {
    email: string;
    password: string;
}

// Row returned by LoginRepository.getUserByEmail.
export interface LoginUser {
    id: string;
    first_name: string;
    last_name: string;
    email: string;
    password_hash: string | null;
    status: string;
    failed_login_attempts: number;
    locked_until: Date | null;
    is_locked: boolean;
}

// Row returned by LoginRepository.getActiveRoleByUserId.
export interface LoginRole {
    id: string;
    code: string;
    name: string;
}
