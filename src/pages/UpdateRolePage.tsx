import i18n from '@dhis2/d2-i18n'
import {
    Button,
    ButtonStrip,
    CircularLoader,
    NoticeBox,
    SingleSelectField,
    SingleSelectOption,
    Transfer,
} from '@dhis2/ui'
import React, { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import styles from './UpdateRolePage.module.css'
import { AuthorityList, useAuthorityNames } from '@/components/AuthorityList'
import {
    aggregateAuthorities,
    canManageRole,
    isUserAdminRole,
    newAuthorities,
} from '@/domain/userRole'
import { useAddAuthoritiesToRole } from '@/hooks/useAddAuthoritiesToRole'
import { useCurrentUserAuthorities } from '@/hooks/useCurrentUserAuthorities'
import { useSystemAuthorities } from '@/hooks/useSystemAuthorities'
import { useUserRoles } from '@/hooks/useUserRoles'

export const UpdateRolePage = () => {
    const {
        authorities: myAuthorities,
        isSuperuser,
        isLoading: isLoadingMe,
        error: meError,
    } = useCurrentUserAuthorities()
    const {
        userRoles,
        isLoading: isLoadingRoles,
        error: rolesError,
    } = useUserRoles()
    const {
        authorities: systemAuthorities,
        isLoading: isLoadingAuthorities,
        error: authoritiesError,
    } = useSystemAuthorities()
    const nameOf = useAuthorityNames(systemAuthorities)

    const [selectedRoleId, setSelectedRoleId] = useState<string>()
    const [roleIdsToAdd, setRoleIdsToAdd] = useState<string[]>([])

    const { addAuthoritiesToRole, isUpdating } = useAddAuthoritiesToRole({
        heldAuthorities: myAuthorities,
        onSuccess: () => setRoleIdsToAdd([]),
    })

    // Only roles that already administer users: the page extends what a
    // user admin role can manage, it does not make a role a user admin role.
    // And only roles whose authorities the user holds: DHIS2 2.41 and later
    // refuse to save any other role for a user without ALL.
    const adminRoles = useMemo(
        () =>
            (userRoles ?? []).filter(
                (role) =>
                    isUserAdminRole(role) && canManageRole(myAuthorities, role)
            ),
        [userRoles, myAuthorities]
    )
    const selectedRole = adminRoles.find((role) => role.id === selectedRoleId)

    const { candidateRoles, hasRolesBeyondReach } = useMemo(() => {
        if (!userRoles || !selectedRole) {
            return {
                candidateRoles: [],
                hasRolesBeyondReach: false,
            }
        }
        const heldAuthorities = new Set(selectedRole.authorities ?? [])
        const otherRoles = userRoles.filter(
            (role) => role.id !== selectedRole.id
        )
        return {
            // Only roles the signed-in user could manage themselves: their
            // authorities are a subset of the user's own, so aggregating them
            // can never grant away an authority the user does not hold.
            candidateRoles: otherRoles.filter(
                (role) =>
                    !canManageRole(heldAuthorities, role) &&
                    canManageRole(myAuthorities, role)
            ),
            // Roles the selected role cannot manage and that the signed-in
            // user may not grant either — they are withheld, not absent, so
            // the empty state must not claim every role is already covered.
            hasRolesBeyondReach: otherRoles.some(
                (role) =>
                    !canManageRole(heldAuthorities, role) &&
                    !canManageRole(myAuthorities, role)
            ),
        }
    }, [userRoles, selectedRole, myAuthorities])

    // What the update will add, from the cached roles. The hook recomputes
    // it from fresh data when the user submits.
    const addedAuthorities = useMemo(
        () =>
            newAuthorities(
                selectedRole?.authorities ?? [],
                aggregateAuthorities(
                    candidateRoles.filter((role) =>
                        roleIdsToAdd.includes(role.id)
                    )
                )
            ),
        [selectedRole, candidateRoles, roleIdsToAdd]
    )

    if (isLoadingMe || isLoadingRoles || isLoadingAuthorities) {
        return (
            <div className={styles.loadingContainer}>
                <CircularLoader />
            </div>
        )
    }

    const error = meError || rolesError || authoritiesError
    if (error || !userRoles) {
        return (
            <NoticeBox error title={i18n.t('Error loading data')}>
                {error?.message || i18n.t('An unknown error occurred')}
            </NoticeBox>
        )
    }

    const onSubmit = () => {
        if (!selectedRole || roleIdsToAdd.length === 0) {
            return
        }
        addAuthoritiesToRole({
            roleId: selectedRole.id,
            roleIdsToAdd,
        })
    }

    return (
        <div className={styles.card}>
            <h1 className={styles.title}>
                {i18n.t('Update existing user admin role')}
            </h1>
            <p className={styles.description}>
                {i18n.t(
                    'Select an existing user admin role, a role whose members can manage users, and extend it with the authorities of additional roles so its members can manage users with those roles as well. Use "Check what this role can manage" to see which roles it can currently manage.'
                )}
            </p>
            {selectedRole && (
                <p className={styles.checkLink}>
                    <Link to={`/?roles=${selectedRole.id}`}>
                        {i18n.t('Check what this role can manage')}
                    </Link>
                </p>
            )}
            {adminRoles.length === 0 && (
                <p className={styles.emptyText}>
                    {i18n.t(
                        'There are no user admin roles to update. Use "Create new role" to create one.'
                    )}
                </p>
            )}
            {!isSuperuser && (
                <p className={styles.fieldHint}>
                    {i18n.t(
                        'Only user admin roles whose authorities you hold yourself are listed.'
                    )}
                </p>
            )}
            <div className={styles.field}>
                <SingleSelectField
                    className={styles.roleSelect}
                    label={i18n.t('Existing user admin role')}
                    selected={selectedRoleId}
                    onChange={({ selected }) => {
                        setSelectedRoleId(selected)
                        setRoleIdsToAdd([])
                    }}
                    filterable
                    noMatchText={i18n.t('No roles match the filter')}
                >
                    {adminRoles.map((role) => (
                        <SingleSelectOption
                            key={role.id}
                            label={role.displayName}
                            value={role.id}
                        />
                    ))}
                </SingleSelectField>
            </div>
            {selectedRole && (
                <>
                    <h2 className={styles.sectionTitle}>
                        {i18n.t('Add managed roles')}
                    </h2>
                    {candidateRoles.length > 0 ? (
                        <>
                            <div className={styles.field}>
                                <span className={styles.fieldLabel}>
                                    {i18n.t(
                                        'The authorities of the selected roles will be added to {{role}}',
                                        {
                                            role: selectedRole.displayName,
                                            interpolation: {
                                                escapeValue: false,
                                            },
                                        }
                                    )}
                                </span>
                                {!isSuperuser && (
                                    <span className={styles.fieldHint}>
                                        {i18n.t(
                                            'Only roles whose authorities you hold yourself are listed.'
                                        )}
                                    </span>
                                )}
                                <Transfer
                                    options={candidateRoles.map((role) => ({
                                        label: role.displayName,
                                        value: role.id,
                                    }))}
                                    selected={roleIdsToAdd}
                                    onChange={({ selected }) =>
                                        setRoleIdsToAdd(selected)
                                    }
                                    filterable
                                    filterablePicked
                                    height="280px"
                                />
                            </div>
                            {roleIdsToAdd.length > 0 && (
                                <p
                                    className={styles.preview}
                                    data-test="authority-preview"
                                >
                                    {addedAuthorities.length > 0 ? (
                                        <>
                                            <strong>
                                                {i18n.t(
                                                    '{{n}} authorities will be added to {{role}}',
                                                    {
                                                        n: addedAuthorities.length,
                                                        role: selectedRole.displayName,
                                                        interpolation: {
                                                            escapeValue: false,
                                                        },
                                                    }
                                                )}
                                            </strong>{' '}
                                            <AuthorityList
                                                ids={addedAuthorities}
                                                nameOf={nameOf}
                                            />
                                        </>
                                    ) : (
                                        i18n.t(
                                            'The selected roles add no authorities that this role does not already have.'
                                        )
                                    )}
                                </p>
                            )}
                            <ButtonStrip>
                                <Button
                                    primary
                                    onClick={onSubmit}
                                    loading={isUpdating}
                                    disabled={
                                        isUpdating ||
                                        addedAuthorities.length === 0
                                    }
                                >
                                    {i18n.t('Add authorities to role')}
                                </Button>
                            </ButtonStrip>
                        </>
                    ) : (
                        <p className={styles.emptyText}>
                            {hasRolesBeyondReach
                                ? i18n.t(
                                      'There are no further roles you can add to this role. You can only add roles whose authorities you hold yourself.'
                                  )
                                : i18n.t(
                                      'This role already has the authorities of every other user role.'
                                  )}
                        </p>
                    )}
                </>
            )}
        </div>
    )
}
