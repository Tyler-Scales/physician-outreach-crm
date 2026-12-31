# Brief for Claude Code: Run A (shake-out install)

Paste this into Claude Code, started in this project folder. Microsoft's plugin is
optional but helps: `/plugin marketplace add microsoft/Copilot-Managed-Runtime`, then
`/plugin install copilot-managed-runtime@Copilot-Managed-Runtime`.

---

You are installing this app, Physician Outreach, into my Microsoft 365 tenant on Copilot
Managed Runtime. This is Run A of the test in `docs/TEST-PLAN.md`. Read `README.md`,
`INSTALL.md` and `docs/TEST-PLAN.md` first.

The goal is not only a working install. It is to make `INSTALL.md` and the scripts in
`scripts/` correct, so that someone can repeat the install in a different tenant with no
AI help.

Rules:

1. Follow `INSTALL.md` step by step with the `ms` CLI. Do not use the plugin's create-app
   skill to scaffold a new app; this project already exists and must be registered with
   `ms app init`.
2. Ask me for the SharePoint site URL and the account to sign in with. Confirm the
   active tenant with `ms auth status` before creating anything.
3. When a step fails or behaves differently from the instructions, fix the cause in the
   script or in `INSTALL.md`, then continue. Add a row to `docs/TEST-LOG.md` for every
   deviation, including steps marked "(unverified)" that turned out fine.
4. After `ms app add data-source`, open the generated service and model files and compare
   them with `src/data/sharepointStore.ts`: method names, the result shape, the ID field,
   and the column names in returned rows. Correct `sharepointStore.ts` and its tests if
   they differ. Keep the storage interface in `src/data/store.ts` unchanged.
5. Keep tenant-specific values out of everything that goes back to the public repository:
   no tenant IDs, site URLs, app IDs or account names in `src/`, `scripts/`, or the docs.
6. Use only invented data. Never put patient information in the lists.
7. Run `npm test` and `npm run build` before every commit.
8. Stop and ask me before `ms app deploy` and before `ms app share`.

When the pass checks in `docs/TEST-PLAN.md` succeed, give me: the list of files that
changed and must be copied back to the public repository, the rows added to
`docs/TEST-LOG.md`, and the answer to each numbered unknown in the test plan.
