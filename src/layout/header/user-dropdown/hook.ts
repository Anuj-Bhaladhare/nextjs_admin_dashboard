import { useCallback } from "react";
import relayService from "@/axios/hook";
import { API_ENDPOINTS } from "@/constants/apiEndpoints";
import { CurrentCompany, CurrentUser, CurrentUserResponse } from "./type";


const useUserDropdown = () => {

    // One GET /api/auth/me for the header: the user and the company name/logo (P7-06).
    const getCurrentUser = useCallback(async (): Promise<{ user: CurrentUser; company: CurrentCompany | null } | null> => {
        try {

            const response = await relayService<CurrentUserResponse>({
                url: API_ENDPOINTS.AUTH.ME.url,
                method: API_ENDPOINTS.AUTH.ME.method
            })

            const body = response?.data;
            return body?.status && body.user ? { user: body.user, company: body.company ?? null } : null;

        } catch (error) {
            throw error;
        }
        
    }, []);

    return [{ getCurrentUser }] as const;

}

export default useUserDropdown;
