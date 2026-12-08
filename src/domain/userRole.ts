import type { UserRole } from '../types/userRole'
import { AUTHORITY_ALL } from '../types/userRole'

/** Lets a user administer any user. */
export const AUTHORITY_USER_ADD = 'F_USER_ADD'
/** Lets a user administer only users in user groups they manage. */
export const AUTHORITY_USER_ADD_IN_GROUP = 'F_USER_ADD_WITHIN_MANAGED_GROUP'
/** Required to list and read users. */
export const AUTHORITY_USER_VIEW = 'F_USER_VIEW'
/** Either of these lets a user create or change user roles. */
export const USERROLE_ADD_AUTHORITIES = [
    'F_USERROLE_PRIVATE_ADD',
    'F_USERROLE_PUBLIC_ADD',
]
/** Longest user role name the server accepts. */
export const ROLE_NAME_MAX_LENGTH = 230
/** Longest user role description the server accepts. */
export const ROLE_DESCRIPTION_MAX_LENGTH = 255

const NO_ROLES: ReadonlySet<string> = new Set()

/**
 * A role is manageable by someone holding `heldAuthorities` when every
 * authority of the role is included in the held set (the DHIS2 user
 * management rule: you may only manage users with equal or fewer
 * privileges than yourself).
 *
 * DHIS2 also refuses a role that the holder holds themselves, unless the
 * system setting that lets users grant their own user roles
 * (`keyCanGrantOwnUserAuthorityGroups`) is on. Pass those roles' ids as
 * `ownRoleIds`; `ungrantableOwnRoleIds` builds the set.
 */
export const canManageRole = (
    heldAuthorities: ReadonlySet<string>,
    role: UserRole,
    ownRoleIds: ReadonlySet<string> = NO_ROLES
): boolean => {
    if (heldAuthorities.has(AUTHORITY_ALL)) {
        return true
    }
    if (ownRoleIds.has(role.id)) {
        return false
    }
    const roleAuthorities = role.authorities ?? []
    if (roleAuthorities.includes(AUTHORITY_ALL)) {
        return false
    }
    return roleAuthorities.every((authority) => heldAuthorities.has(authority))
}

/**
 * The roles that someone holding `roleIds` may not grant because they hold
 * them: all of them when the system does not let users grant their own
 * roles, none when it does. `canManageRole` exempts a superuser.
 */
export const ungrantableOwnRoleIds = (
    roleIds: Iterable<string>,
    canGrantOwnRoles: boolean
): ReadonlySet<string> => (canGrantOwnRoles ? NO_ROLES : new Set(roleIds))

/**
 * Whether a user holding `heldAuthorities` may grant `authorityId` — a
 * superuser (holder of `ALL`) implicitly holds every authority. Used to
 * limit the authority picker to the current user's own authorities.
 */
export const canGrantAuthority = (
    heldAuthorities: ReadonlySet<string>,
    authorityId: string
): boolean =>
    heldAuthorities.has(AUTHORITY_ALL) || heldAuthorities.has(authorityId)

/**
 * The authorities in `authorities` that a holder of `heldAuthorities` may
 * not grant, sorted. Empty for a superuser. Used to re-check, at submit
 * time, roles whose authorities changed after the picker was filled.
 */
export const ungrantableAuthorities = (
    heldAuthorities: ReadonlySet<string>,
    authorities: Iterable<string>
): string[] =>
    [...new Set(authorities)]
        .filter((authority) => !canGrantAuthority(heldAuthorities, authority))
        .sort((a, b) => a.localeCompare(b))

/** The authorities in `adding` that `current` does not have yet, sorted. */
export const newAuthorities = (
    current: Iterable<string>,
    adding: Iterable<string>
): string[] => {
    const have = new Set(current)
    return [...new Set(adding)]
        .filter((authority) => !have.has(authority))
        .sort((a, b) => a.localeCompare(b))
}

/** Union of the authorities of every given role. */
export const aggregateAuthorities = (roles: UserRole[]): Set<string> =>
    new Set(roles.flatMap((role) => role.authorities ?? []))

/**
 * Whether the holder can administer users at all. Without one of these
 * authorities, "which roles can this set manage" has no meaning: the holder
 * cannot administer anybody, however many other authorities they have.
 */
export const canAdministerUsers = (
    heldAuthorities: ReadonlySet<string>
): boolean =>
    heldAuthorities.has(AUTHORITY_ALL) ||
    heldAuthorities.has(AUTHORITY_USER_ADD) ||
    heldAuthorities.has(AUTHORITY_USER_ADD_IN_GROUP)

/** Whether a single role confers user administration. Drives the picker badge. */
export const isUserAdminRole = (role: UserRole): boolean =>
    canAdministerUsers(new Set(role.authorities ?? []))

/** The role's authorities the holder lacks, sorted for stable display. */
export const missingAuthorities = (
    heldAuthorities: ReadonlySet<string>,
    role: UserRole
): string[] => {
    if (heldAuthorities.has(AUTHORITY_ALL)) {
        return []
    }
    return (role.authorities ?? [])
        .filter((authority) => !heldAuthorities.has(authority))
        .sort((a, b) => a.localeCompare(b))
}

export interface BlockedRole {
    role: UserRole
    missing: string[]
    /** The holder holds this role and may not grant their own roles. */
    ownRole: boolean
}

export interface ManageabilityReport {
    /** False when the set holds no user-administration authority. */
    canAdminister: boolean
    /** True when administration is confined to managed user groups. */
    limitedToManagedGroups: boolean
    manageable: UserRole[]
    blocked: BlockedRole[]
}

/**
 * Which of `allRoles` a holder of `heldAuthorities` may manage. When the
 * holder cannot administer users at all, both lists are empty — listing
 * roles would imply an ability that does not exist.
 */
export const manageabilityReport = (
    heldAuthorities: ReadonlySet<string>,
    allRoles: UserRole[],
    ownRoleIds: ReadonlySet<string> = NO_ROLES
): ManageabilityReport => {
    const canAdminister = canAdministerUsers(heldAuthorities)
    const limitedToManagedGroups =
        heldAuthorities.has(AUTHORITY_USER_ADD_IN_GROUP) &&
        !heldAuthorities.has(AUTHORITY_USER_ADD) &&
        !heldAuthorities.has(AUTHORITY_ALL)

    if (!canAdminister) {
        return {
            canAdminister,
            limitedToManagedGroups,
            manageable: [],
            blocked: [],
        }
    }

    const manageable: UserRole[] = []
    const blocked: BlockedRole[] = []
    for (const role of allRoles) {
        if (canManageRole(heldAuthorities, role, ownRoleIds)) {
            manageable.push(role)
        } else {
            blocked.push({
                role,
                missing: missingAuthorities(heldAuthorities, role),
                ownRole: ownRoleIds.has(role.id),
            })
        }
    }
    // Closest first: a role missing one authority is the easiest to bring
    // within reach. Ties keep the incoming (name) order; sort is stable.
    blocked.sort((a, b) => a.missing.length - b.missing.length)
    return { canAdminister, limitedToManagedGroups, manageable, blocked }
}

/**
 * `format(shown, hiddenCount)` with as many of `names` as fit in
 * `maxLength` characters, so that a generated description never exceeds
 * what the server accepts. Names left out are counted in `hiddenCount`.
 */
export const fitNameList = (
    names: string[],
    format: (shown: string, hiddenCount: number) => string,
    maxLength: number = ROLE_DESCRIPTION_MAX_LENGTH
): string => {
    for (let count = names.length; count > 0; count -= 1) {
        const text = format(
            names.slice(0, count).join(', '),
            names.length - count
        )
        if (text.length <= maxLength) {
            return text
        }
    }
    return format('', names.length).slice(0, maxLength)
}
