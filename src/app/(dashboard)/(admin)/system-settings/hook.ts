import { useCallback } from "react";
import axios from "axios";
import relayService from "@/axios/hook";
import { API_ENDPOINTS } from "@/constants/apiEndpoints";
import { userCan } from "@/lib/auth/client-permissions";
import type { CurrentUserResponse } from "@/layout/header/user-dropdown/type";
import type {
    ApiEnvelope,
    AppSetting,
    CompanyProfile,
    CompanyProfileUpdate,
    HookResult,
    SettingsAccess,
} from "./types";

// Turns an axios error into the API's own { message } (jsonResponse format) when there is one.
function failure<T>(error: unknown, fallback: string): HookResult<T> {
    if (axios.isAxiosError(error)) {
        const body = error.response?.data as { message?: unknown } | undefined;
        const message = typeof body?.message === "string" && body.message ? body.message : fallback;
        return { ok: false, message, status: error.response?.status };
    }
    return { ok: false, message: fallback };
}

// Data access for /system-settings, through relayService + API_ENDPOINTS like the other page hooks.
const useSystemSettings = () => {
    const getAccess = useCallback(async (fallback: string): Promise<HookResult<SettingsAccess>> => {
        try {
            const response = await relayService<CurrentUserResponse>({
                url: API_ENDPOINTS.AUTH.ME.url,
                method: API_ENDPOINTS.AUTH.ME.method,
            });
            const user = response.data?.status ? response.data.user : null;
            return {
                ok: true,
                message: "",
                data: {
                    canEditProfile: userCan(user, "company.update"),
                    canReadSettings: userCan(user, "settings.read"),
                    canEditSettings: userCan(user, "settings.update"),
                },
            };
        } catch (error) {
            return failure(error, fallback);
        }
    }, []);

    const getCompanyProfile = useCallback(async (fallback: string): Promise<HookResult<CompanyProfile>> => {
        try {
            const response = await relayService<ApiEnvelope<CompanyProfile>>({
                url: API_ENDPOINTS.COMPANY.GET_PROFILE.url,
                method: API_ENDPOINTS.COMPANY.GET_PROFILE.method,
            });
            return { ok: true, data: response.data.data, message: response.data.message };
        } catch (error) {
            return failure(error, fallback);
        }
    }, []);

    const updateCompanyProfile = useCallback(
        async (changes: CompanyProfileUpdate, fallback: string): Promise<HookResult<CompanyProfile>> => {
            try {
                const response = await relayService<ApiEnvelope<CompanyProfile>>({
                    url: API_ENDPOINTS.COMPANY.UPDATE_PROFILE.url,
                    method: API_ENDPOINTS.COMPANY.UPDATE_PROFILE.method,
                    data: changes,
                });
                return { ok: true, data: response.data.data, message: response.data.message };
            } catch (error) {
                return failure(error, fallback);
            }
        },
        [],
    );

    const getSettings = useCallback(async (fallback: string): Promise<HookResult<AppSetting[]>> => {
        try {
            const response = await relayService<ApiEnvelope<AppSetting[]>>({
                url: API_ENDPOINTS.COMPANY.GET_SETTINGS.url,
                method: API_ENDPOINTS.COMPANY.GET_SETTINGS.method,
            });
            return { ok: true, data: response.data.data ?? [], message: response.data.message };
        } catch (error) {
            return failure(error, fallback);
        }
    }, []);

    const updateSetting = useCallback(
        async (settingKey: string, settingValue: unknown, fallback: string): Promise<HookResult<AppSetting>> => {
            try {
                const response = await relayService<ApiEnvelope<AppSetting>>({
                    url: API_ENDPOINTS.COMPANY.UPDATE_SETTINGS.url,
                    method: API_ENDPOINTS.COMPANY.UPDATE_SETTINGS.method,
                    data: { setting_key: settingKey, setting_value: settingValue },
                });
                return { ok: true, data: response.data.data, message: response.data.message };
            } catch (error) {
                return failure(error, fallback);
            }
        },
        [],
    );

    return [{ getAccess, getCompanyProfile, updateCompanyProfile, getSettings, updateSetting }] as const;
};

export default useSystemSettings;
