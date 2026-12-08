# Review findings, 8 December 2026

Scope: code review, security review, UX review, conformance with [reference-tool-conventions](https://github.com/dhis2-utils/reference-tool-conventions) (including Ultracite), and functional tests on DHIS2 2.40, 2.41, 2.42 and 2.43. Reviewed at commit `fa23194` (version 1.1.0). Functional results are in [UI-TEST-RESULTS.md](UI-TEST-RESULTS.md).

The two HIGH findings and M1 are fixed on this branch. The fixes are verified end to end on all four versions. The other findings are recommendations and are not implemented.

## Summary

| ID  | Severity | Finding                                                                   | Status      |
| --- | -------- | ------------------------------------------------------------------------- | ----------- |
| H1  | HIGH     | The access checks ignore the rule that users cannot grant their own roles | Fixed       |
| H2  | HIGH     | Create fails when the generated description passes 255 characters         | Fixed       |
| M1  | MEDIUM   | Update offers roles that DHIS2 2.41+ refuses to save                      | Fixed       |
| M2  | MEDIUM   | The e2e oracle copied the app's rule instead of asking the server         | Fixed       |
| M3  | MEDIUM   | Update replaces the whole role object (lost-update race)                  | Recommended |
| M4  | MEDIUM   | Obsolete authorities block management but are not explained               | Recommended |
| M5  | MEDIUM   | No preview of the authorities a create or update grants                   | Recommended |
| L1  | LOW      | No author in the manifest (NAMING.md)                                     | Fixed       |
| L2  | LOW      | Workflow comments differ from the templates                               | Fixed       |
| L3  | LOW      | Dead code                                                                 | Recommended |
| L4  | LOW      | **Cannot manage** is sorted by name, not by how close a role is           | Recommended |

## HIGH

### H1. The access checks ignore the rule that users cannot grant their own roles

DHIS2 refuses to let a user without `ALL` assign a role that the user holds, unless the system setting `keyCanGrantOwnUserAuthorityGroups` is on (`User.canIssueUserRole` in dhis2-core). The setting is off in a new database. It is off in the Laos HMIS demo databases and on in the Sierra Leone ones.

`canManageRole` (`src/domain/userRole.ts`) checked authorities only. So **Role combination** and **Look up user** listed the checked roles themselves under **Can manage**, which is the tool's core verdict, and it was wrong on every system with the default setting.

Verified on 2.40.12, 2.41.11, 2.42.7.1 and 2.43.3: a user holding role M (with Add/Update User) cannot create a user with role M while the setting is off (409), can when it is on, and can always assign another role with the same authorities.

Fix: `canManageRole` and `manageabilityReport` take the ids of the holder's own roles. `useCanGrantOwnRoles` reads the setting (readable by any user, checked on 2.40). The report shows these roles under **Cannot manage** with the reason "own role, and this system does not let users grant roles they hold". Unit tests and the e2e test `manager-server-agrees` cover it.

The **Create new role** picker is unchanged: it builds a new role that the user does not hold, so the rule does not apply there.

### H2. Create fails when the generated description passes 255 characters

`CreateRolePage.tsx` writes "Admin role for managing users with roles: " plus every chosen role name into the description. DHIS2 accepts at most 255 characters (`Maximum length of property description is 255`, 409, verified on all four versions). With five roles of ordinary length, creation failed. The role name (limit 230) had no client-side limit either.

Fix: `fitNameList` names as many roles as fit and adds "and N more". The name field rejects more than 230 characters. The e2e test `create-many-roles-*` creates a role from five roles.

## MEDIUM

### M1. Update offers roles that DHIS2 2.41+ refuses to save

**Update existing role** listed every user admin role. For a user without `ALL`, DHIS2 2.41, 2.42 and 2.43 refuse to save a role with authorities the user does not hold (409, "User … is not allowed to grant users access to user role …"). The user only found out after submitting. DHIS2 2.40.12 accepts the save, so there a user admin could extend roles above their own level.

Fix: the page lists only user admin roles whose authorities the user holds, with a hint. Editing a role that the user holds is allowed on all versions (verified), so the own-role rule is not applied here. The e2e test `manager-update-offers-reachable-roles` covers it.

### M2. The e2e oracle copied the app's rule instead of asking the server

`manageable()` in `e2e/suite.py` restated `canManageRole`. The suite therefore passed on all versions with H1 present. The suite now turns the own-role setting off for the run (and restores it), and `manager-server-agrees` compares the app's verdict with what the server lets the user do. Run against the unfixed 1.1.0 bundle on 2.41, the extended suite fails 7 tests. With the fixes, it passes.

### M3. Update replaces the whole role object

`useAddAuthoritiesToRole` reads the role with `fields=:owner` and sends it back with `PUT`. A change made by someone else in between is lost (the user documentation lists this). A JSON Patch (`PATCH /api/userRoles/{id}`, `Content-Type: application/json-patch+json`, `[{"op": "add", "path": "/authorities/-", "value": …}]`) adds authorities without touching the rest. It returned 200 on all four versions; the probe did not re-read the result (see UI-TEST-RESULTS.md). Recommended for the next version, with a test that re-reads the role.

### M4. Obsolete authorities block management but are not explained

Roles in the demo databases hold authorities that no longer exist, such as `M_dhis-web-maintenance-user` and `M_dhis-web-light`. DHIS2 still requires them, so they block management, but the report shows them as raw codes among real authorities. A user without `ALL` can never hold them. Suggest: mark authorities that are not in `/api/authorities` as "obsolete, remove from the role" in the report. This also fits data-quality work on user roles.

### M5. No preview of what a create or update grants

The update changes every user who holds the role, but the page does not show which authorities will be added. The create page shows only the warning when the role cannot administer users. Suggest a line before the button: "N authorities will be added: …", using `MissingAuthorities`-style folding.

## LOW

- **L1.** `d2.config.js` had no `author`, so the manifest had no `developer` and App Management showed no author. Added `HISP Centre - University of Oslo` (NAMING.md, "Author and icon").
- **L2.** The `--ignore-scripts` comment in `ci.yml` and `release.yml` differed from the templates. Synced; the only remaining diff is the template line that is stripped on copy.
- **L3.** Dead code: the `<a>` fallback in `SidenavLink` (`src/components/sidebar/sidenav/Sidenav.tsx`) is never used, and `types/global.d.ts` declares styled-jsx props that nothing uses.
- **L4.** **Cannot manage** is sorted by name. Sorting by the number of missing authorities would put the roles that are almost manageable first.

## Security

- No `dangerouslySetInnerHTML`, no `eval`. Text with `escapeValue: false` is rendered by React as text, so it is not an injection path.
- Page guards are client-side only; the server enforces the same authorities. Submit-time re-checks (`fetchRoleAuthorities`, `ungrantableAuthorities`) stop a role from granting more than the user holds, also when a role changed after the page loaded.
- Observation on DHIS2 core, not the app: on 2.40.12 a user with **Add/Update Public User Role** can add authorities they do not hold to any role (verified: a role gained `F_SQLVIEW_PUBLIC_ADD` from a user without it). 2.41.11 and later refuse this. The app never sends such a change, and since M1 does not offer it.

## Conformance with reference-tool-conventions

Checked against `conventions.yaml` (version 2) and the markdown, at the main branch of reference-tool-conventions on 8 December 2026.

| Check                                                                                  | Result                  |
| -------------------------------------------------------------------------------------- | ----------------------- |
| Lint templates (`oxlint.config.mts`, `oxfmt.config.mts`, `.claude/` hook and settings) | Identical to templates  |
| `AGENTS.md` house-style section                                                        | Identical to template   |
| `package.json` scripts and devDependencies (Ultracite 8.0.1, oxlint, oxfmt)            | As required             |
| `pnpm run lint`, `ultracite doctor`                                                    | Pass (doctor 8/8)       |
| Workflows, action SHAs, permissions, install flags, no cache in release                | Pass after L2           |
| Icon `public/dhis2-app-icon.png`                                                       | sha256 matches          |
| Author in manifest                                                                     | Pass after L1           |
| App key equals repo name, display name, description                                    | Pass                    |
| README header, developer topics, link to `docs/user/`                                  | Pass                    |
| `docs/user/` files, anchors, required sections                                         | Pass                    |
| `e2e/run.sh` contract, `e2e/README.md` warning, `.sonarcloud.properties`               | Pass                    |
| Team-internal dev tooling strings                                                      | None found              |
| e2e passes on the last three majors                                                    | Pass (2.41, 2.42, 2.43) |

The lint check catches real problems: a deliberate `any`, `debugger` and non-null assertion in a scratch file all failed it. The i18n extraction test caught a new key with a colon during this review.

## Claims investigated and rejected

- "The update PUT fails with 500": a probe script error (the payload was JSON-encoded twice), not the app. The app's update succeeds on all versions.
- "Editing a role you hold is refused when users cannot grant their own roles": not so. The setting applies to assigning roles to users, not to editing roles (verified 2.41–2.43).
