export interface GetAllUsersParams {
    page: number;
    limit: number;
    search?: string;
    status?: string;
    sortBy?: string;
    sortOrder?: "asc" | "desc";
}

export interface UsersResponseBody {
    user_id: string;
    first_name: string;
    last_name: string;
    username: string;
    email: string;
    mobile: string;
    user_status: string;
    created_at: string
}
