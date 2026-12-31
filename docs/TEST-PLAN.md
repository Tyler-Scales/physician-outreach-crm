# Two-tenant portability test

**The question:** can an app from a public repository be installed in a Microsoft 365
tenant it was not built in, by following written steps, in under an hour?

If yes, the CriticalAccess.AI model holds: hospitals can share apps as source code.
If no, this test shows exactly which step breaks.

## What changed from the original idea

Microsoft's runtime cannot build directly from a public GitHub repository. Binding an
app to your own GitHub repository requires a GitHub Enterprise Cloud organization;
personal and ordinary organization repositories are not supported. So the path tested
here is: the public repository holds the source, and each tenant copies it into its own
platform-managed repository. Tenant-specific files (`ms.config.json`, `generated/`,
`src/data/bindings.ts`) never go back to the public repository.

## Setup

| | Tenant A | Tenant B |
|---|---|---|
| Purpose | Shake out the install steps | The timed test |
| Who | You, with Claude Code if useful | You or someone else, following INSTALL.md only |
| AI help allowed | Yes | No |

Tenant B needs: Copilot Managed Runtime available, permission to create apps, a
SharePoint site, and a licence to run apps for the tester.

## Run A: shake out

Follow `INSTALL.md` in Tenant A. Wherever a step fails or differs, fix the script or the
instruction itself, not just the local copy, and record it in `docs/TEST-LOG.md`.
`docs/CLAUDE-CODE-BRIEF.md` is a prompt for doing this with Claude Code.

Copy the fixes back to the public repository before Run B. Do not copy the
tenant-specific files.

## Run B: the timed install

Start a timer at step 1 of `INSTALL.md` in a fresh folder. Stop it when the checks below
pass on the deployed (live) app.

### Pass checks

1. The live URL opens and the header shows no "Sample data" note.
2. Add a physician. The row appears in the Outreach Physicians list.
3. Import `sample-data/referrals-example.csv`. "This week" ranks Dr. Ana Reyes first with
   "Referrals down" as a reason.
4. Log an outreach with a next step. Reload the page. It is still there.
5. A second user the app is shared with can open it and see the same data.
6. No file under `src/` was edited by hand except `src/data/bindings.ts` (written by
   `npm run wire`).

### Result

| Outcome | Meaning |
|---|---|
| All checks pass in under 60 minutes | The model works as designed |
| All checks pass, but slower | It works; the log shows which steps to script next |
| A check fails | The log names the step; decide whether it is fixable in the app or a platform limit |

## What this test will settle

These are the points that documentation alone could not confirm.

| # | Unknown | Settled by |
|---|---|---|
| 1 | `ms app init --repo native` accepts a project that came from another tenant | INSTALL step 4 |
| 2 | `ms app add data-source` accepts a site URL and list title without prompts | INSTALL step 5 |
| 3 | Generated service class names contain the list names, so `npm run wire` finds them | INSTALL step 5 |
| 4 | Generated services return rows keyed by SharePoint internal column names, with `ID` | Pass checks 2 to 4 |
| 5 | Whether `@microsoft/cmr-apps` has to be added to package.json by hand | INSTALL step 5 |
| 6 | The platform build accepts this project layout (`npm run build`, `dist/`, `index.html`) | INSTALL step 7 |
| 7 | The hosted app loads under the runtime's content security policy | Pass check 1 |
| 8 | Licensing and consent prompts a second user meets | Pass check 5 |
| 9 | The list-creation script works with the CLI for Microsoft 365 | INSTALL step 3 |

## Log

Record in `docs/TEST-LOG.md`: date, tenant, start and stop times per step, every
deviation from `INSTALL.md`, and the fix.
