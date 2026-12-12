

export const API_ENDPOINTS = {

    // Authentication
    AUTH: {
        LOGIN:      { url: "/api/auth/login",       method: "POST" },
        REGISTER:   { url: "/api/auth/register",    method: "POST" },
        LOGOUT:     { url: "/api/auth/logout",      method: "POST" },
        ME:         { url: "/api/auth/me",          method: "GET" } 
    },

    // User's Profile and Account
    MY_ACCOUNT_APIs: {
        PROFILE: {
            CREATE: { url: "/api/users/me/profile",  method: "POST" },
            GET:    { url: "/api/users/me/profile",  method: "GET" },
            UPDATE: { url: "/api/users/me/profile",  method: "PATCH" }
        },
        
    },

    // Company profile, app settings and user statistics (single company, P6-01..P6-03).
    COMPANY: {
        GET_PROFILE:     { url: "/api/company",            method: "GET" },
        UPDATE_PROFILE:  { url: "/api/company",            method: "PATCH" },
        GET_SETTINGS:    { url: "/api/company/settings",   method: "GET" },
        UPDATE_SETTINGS: { url: "/api/company/settings",   method: "PUT" },
        GET_STATISTICS:  { url: "/api/company/statistics", method: "GET" },
    },

}
