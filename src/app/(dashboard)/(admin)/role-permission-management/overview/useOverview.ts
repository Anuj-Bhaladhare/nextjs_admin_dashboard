import relayService from "@/axios/hook";

const useOverviewHook = () => {

    const getRolesList = () => {

        const response = relayService({
            url: "/api/rbac/roles",
            method: "GET",
        });

        if (!response) {
            throw new Error("Failed to fetch roles");
        }

        return response;

    }

    return [{ getRolesList }];

}

export default useOverviewHook;
