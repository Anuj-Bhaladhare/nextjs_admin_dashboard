import { createSlice, PayloadAction } from "@reduxjs/toolkit";

// The single company's display identity, from GET /api/auth/me → `company` (P7-06).
// One company (P7-04): nothing to select, only its display identity.
export interface CompanyState {
    name: string | null;
    logoUrl: string | null;
    loaded: boolean;
}

const initialState: CompanyState = { name: null, logoUrl: null, loaded: false };

const companySlice = createSlice({
    name: "company",
    initialState,
    reducers: {
        setCompany: (state, action: PayloadAction<{ name: string; logoUrl: string | null } | null>) => {
            state.name = action.payload?.name ?? null;
            state.logoUrl = action.payload?.logoUrl ?? null;
            state.loaded = true;
        },
        clearCompany: () => initialState,
    },
});

export const { setCompany, clearCompany } = companySlice.actions;
export default companySlice.reducer;
