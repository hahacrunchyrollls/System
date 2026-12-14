# Testing Summary — CoreSync

The automated end-to-end checks are defined in `scripts/e2e.mjs` and executed with:

```bash
npm run dev        # terminal 1
npm run test:e2e   # terminal 2
```

The script drives the real application in Chrome or Edge (via `playwright-core`), follows the
test cases below, and writes screenshots plus `artifacts/results.json`.

> **Status:** results in this file are filled in only after the checks are actually executed,
> consistent with the project instruction not to mark a test as passed before observing the
> real application output.

## Test cases

| Test ID | Feature | Test scenario | Expected result | Actual result | Pass / Fail | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| TC-001 | Registration | Submit valid required user details | User account is saved and the user reaches the dashboard | Pending execution | Pending | `artifacts/tc-001.png` |
| TC-002 | Registration | Submit with required fields blank | System prevents saving and identifies required fields | Pending execution | Pending | `artifacts/tc-002.png` |
| TC-003 | Login | Enter valid registered credentials | User is authenticated and redirected to the dashboard | Pending execution | Pending | `artifacts/tc-003.png` |
| TC-004 | Login | Enter incorrect username/password | Access is denied with an understandable error | Pending execution | Pending | `artifacts/tc-004.png` |
| TC-005 | Login | Leave username and password blank | Validation message appears; no authentication | Pending execution | Pending | `artifacts/tc-005.png` |
| TC-006 | Logout | Click logout while signed in | Session ends and user returns to the login page | Pending execution | Pending | `artifacts/tc-006.png` |
| TC-007 | Inventory CRUD | Add a valid material record | Record is stored and appears in the inventory list | Pending execution | Pending | `artifacts/tc-007.png` |
| TC-008 | Inventory CRUD | Update an existing material quantity | Changes are saved and displayed | Pending execution | Pending | `artifacts/tc-008.png` |
| TC-009 | Inventory CRUD | Delete an eligible material record | Record is deleted or deactivated per business rule | Pending execution | Pending | `artifacts/tc-009.png` |
| TC-010 | Inventory validation | Enter a negative quantity and omit the unit | System rejects invalid input with validation messages | Pending execution | Pending | `artifacts/tc-010.png` |
| TC-011 | Navigation | Open each module from the dashboard | Every module interface opens without broken navigation | Pending execution | Pending | `artifacts/tc-011.png` |
| TC-012 | Role access | Restricted role opens an unauthorized screen | System blocks the action or hides restricted controls | Pending execution | Pending | `artifacts/tc-012.png` |

## Business rules to confirm during the demonstration

These are enforced in code and can be shown interactively; they are not part of the automated
TC-001–TC-012 run:

- Business rule 18: maintenance/inspection equipment is not selectable for a new reservation.
- Business rule 20: the operator dropdown only lists available, qualified operators, and the
  server re-checks the selection.
- Business rule 21: inspection recording requires a linked receiving record.
- Business rule 22: replacement requests require a related order and a reason.
