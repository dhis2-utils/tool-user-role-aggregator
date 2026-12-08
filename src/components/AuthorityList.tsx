import i18n from '@dhis2/d2-i18n'
import { Button } from '@dhis2/ui'
import React, { useMemo, useState } from 'react'
import type { SystemAuthority } from '@/types/userRole'

const PREVIEW_COUNT = 5

/**
 * A lookup from authority id to its display name. Authorities the system
 * does not know are shown by their id.
 */
export const useAuthorityNames = (
    systemAuthorities: SystemAuthority[] | undefined
) =>
    useMemo(() => {
        const names = new Map(
            (systemAuthorities ?? []).map((a) => [a.id, a.name])
        )
        return (id: string) => names.get(id) ?? id
    }, [systemAuthorities])

/**
 * Authority names, comma-separated. Long lists show the first few and a
 * button that shows the rest.
 */
export const AuthorityList = ({
    ids,
    nameOf,
}: {
    ids: string[]
    nameOf: (id: string) => string
}) => {
    const [expanded, setExpanded] = useState(false)
    const shown = expanded ? ids : ids.slice(0, PREVIEW_COUNT)
    const hidden = ids.length - shown.length

    return (
        <>
            {shown.map((id) => nameOf(id)).join(', ')}
            {hidden > 0 && (
                <Button small secondary onClick={() => setExpanded(true)}>
                    {i18n.t('show {{n}} more', { n: hidden })}
                </Button>
            )}
        </>
    )
}
