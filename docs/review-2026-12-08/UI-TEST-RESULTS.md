# Functional test results, 8 December 2026

The tests ran on throwaway instances, one per version, with demo databases: the Sierra Leone demo on 2.40 and 2.42, and the Laos HMIS demo on 2.41 and 2.43. The suite is `e2e/run.sh` (contract version 1). It ran as a user with the ALL authority, and seeded its own roles and users. Each run installed the built bundle and uninstalled it at the end. Every run left no seeded objects and restored the system setting.

| DHIS2    | Database     | Own-role setting | 1.1.0, suite before this review | Fixed build, extended suite |
| -------- | ------------ | ---------------- | ------------------------------- | --------------------------- |
| 2.40.12  | Sierra Leone | on               | 40 pass, 1 skip                 | 45 pass, 1 skip             |
| 2.41.11  | Laos         | off              | 40 pass, 1 skip                 | 45 pass, 1 skip             |
| 2.42.7.1 | Sierra Leone | on               | not run                         | 46 pass                     |
| 2.43.3   | Laos         | off              | not run                         | 46 pass                     |

The skip is `global-shell-url-sync`, which needs the global shell of 2.42 and later. A run takes 30–40 seconds.

The extended suite against the unfixed 1.1.0 bundle on 2.41.11: 38 pass, 7 fail, 1 skip. The failures are the bugs fixed in this review: `create-many-roles-succeeds` and `create-many-roles-description-fits` (H2, and the 409 in `superuser-no-http-errors`), `lookup-report-matches`, `manager-combination-admin` and `manager-server-agrees` (H1), and `manager-update-offers-reachable-roles` (M1).

## Tests added

| Test id                                 | Checks                                                                                                            |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `create-many-roles-succeeds`            | A role made from five roles is created                                                                            |
| `create-many-roles-description-fits`    | Its description is at most 255 characters and counts the roles left out                                           |
| `manager-server-agrees`                 | The check's verdict on the manager's own role and on another role matches what the server lets the manager assign |
| `manager-update-offers-reachable-roles` | Update lists the manager's own admin role, not one with authorities the manager lacks                             |
| `cleanup-restore-setting`               | The own-role setting is back to its value before the run                                                          |

`lookup-report-matches` and `manager-combination-*` now expect the own-role rule.

## Server behaviour checked with API probes

Probed with a throwaway user that holds Add/Update User and Add/Update Public User Role, but not ALL.

| Behaviour                                                               | 2.40.12 | 2.41.11     | 2.42.7.1    | 2.43.3      |
| ----------------------------------------------------------------------- | ------- | ----------- | ----------- | ----------- |
| Assign own role, setting off                                            | refused | refused     | refused     | refused     |
| Assign own role, setting on                                             | allowed | allowed     | allowed     | allowed     |
| Assign another role with the same authorities                           | allowed | allowed     | allowed     | allowed     |
| Edit a role with authorities the user lacks                             | allowed | refused     | refused     | refused     |
| Edit a role the user holds (setting off or on)                          | allowed | allowed     | allowed     | allowed     |
| JSON Patch `add /authorities/-` on a user role (status only)            | 200     | 200         | 200         | 200         |
| Role description longer than 255 characters                             | refused | refused     | refused     | refused     |
| Non-admin user reads `systemSettings/keyCanGrantOwnUserAuthorityGroups` | allowed | not checked | not checked | not checked |

## Environment notes

Two runs were disturbed by memory pressure on the test host, not by the app: a browser page crash on 2.40, and a server restart on 2.41 in the middle of a run. Both reruns passed.
