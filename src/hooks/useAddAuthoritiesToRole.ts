import { useDataEngine, useAlert } from '@dhis2/app-runtime'
import i18n from '@dhis2/d2-i18n'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { fetchRoleAuthorities } from './fetchRoleAuthorities'
import { mutationErrorMessage } from './mutationErrorMessage'
import { userRolesQueryKey } from './useUserRoles'
import { newAuthorities } from '@/domain/userRole'

export interface AddAuthoritiesPayload {
    roleId: string
    /** Roles whose authorities should be added to the target role */
    roleIdsToAdd: string[]
}

interface UseAddAuthoritiesToRoleOptions {
    /** The signed-in user's authorities; nothing beyond them is granted. */
    heldAuthorities: ReadonlySet<string>
    onSuccess?: () => void
}

/**
 * Adds the authorities of the given source roles to an existing user
 * role. The source roles' authorities and the target's current
 * authorities are fetched at submit time. The change is a JSON Patch that
 * only appends authorities, so an edit someone else saves to the role in
 * the meantime is kept (checked on 2.41–2.43; DHIS2 ignores a duplicate).
 */
export const useAddAuthoritiesToRole = ({
    heldAuthorities,
    onSuccess,
}: UseAddAuthoritiesToRoleOptions) => {
    const dataEngine = useDataEngine()
    const queryClient = useQueryClient()

    const { show: showSuccessAlert } = useAlert(
        i18n.t('User role updated successfully'),
        { success: true }
    )
    const { show: showErrorAlert } = useAlert(
        ({ message }: { message: string }) =>
            i18n.t('Failed to update user role: {{message}}', {
                message,
                nsSeparator: '###',
                // Shown as plain text in the alert, so nothing to escape.
                interpolation: { escapeValue: false },
            }),
        { critical: true }
    )

    const { mutate: addAuthoritiesToRole, isLoading: isUpdating } = useMutation<
        unknown,
        Error,
        AddAuthoritiesPayload
    >(
        async ({ roleId, roleIdsToAdd }) => {
            const [{ userRole }, sourceAuthorities] = await Promise.all([
                dataEngine.query({
                    userRole: {
                        resource: 'userRoles',
                        id: roleId,
                        params: { fields: 'authorities' },
                    },
                }) as Promise<{ userRole: { authorities?: string[] } }>,
                fetchRoleAuthorities(dataEngine, roleIdsToAdd, heldAuthorities),
            ])

            const added = newAuthorities(
                userRole.authorities ?? [],
                sourceAuthorities
            )
            if (added.length === 0) {
                return null
            }
            return dataEngine.mutate({
                resource: 'userRoles',
                id: roleId,
                type: 'json-patch',
                data: added.map((authority) => ({
                    op: 'add',
                    path: '/authorities/-',
                    value: authority,
                })),
            })
        },
        {
            onSuccess: () => {
                showSuccessAlert()
                queryClient.invalidateQueries({
                    queryKey: userRolesQueryKey,
                })
                onSuccess?.()
            },
            onError: (error) => {
                showErrorAlert({ message: mutationErrorMessage(error) })
            },
        }
    )

    return {
        addAuthoritiesToRole,
        isUpdating,
    }
}
