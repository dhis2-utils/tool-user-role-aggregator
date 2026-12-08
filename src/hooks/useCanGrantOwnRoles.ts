import { useApiDataQuery } from '@/utils/useApiDataQuery'

const SETTING_KEY = 'keyCanGrantOwnUserAuthorityGroups'

type SettingResponse = Record<string, unknown>

/**
 * Whether the system lets users grant user roles that they hold
 * themselves. DHIS2 refuses to assign such a role otherwise, even when the
 * user holds all its authorities. Off unless an administrator turned it on.
 * Readable by any user.
 */
export const useCanGrantOwnRoles = () => {
    const { data, isLoading, error } = useApiDataQuery<SettingResponse>({
        queryKey: ['systemSettings', SETTING_KEY],
        query: { resource: `systemSettings/${SETTING_KEY}` },
        staleTime: Infinity,
    })

    const value = data?.[SETTING_KEY]
    return {
        canGrantOwnRoles: value === true || value === 'true',
        isLoading,
        error,
    }
}
