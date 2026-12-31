# Install Physician Outreach in a Microsoft 365 tenant

About 45 minutes the first time. You need to be able to create a SharePoint list and to
create apps on Copilot Managed Runtime in the tenant.

> Steps marked **(unverified)** follow Microsoft's documentation but have not yet been run
> against a live tenant. If one behaves differently, note it in `docs/TEST-LOG.md`.

## Before you start

| Need | Check |
|---|---|
| Node.js 24.11 or later | `node --version` |
| Git 2.27 or later, with Git Credential Manager | `git --version`, `git credential-manager --version` |
| Copilot Managed Runtime CLI | `npm install -g @microsoft/cmr-cli`, then `ms --version` |
| CLI for Microsoft 365 (only for step 3, option A) | `npm install -g @pnp/cli-microsoft365` |
| A SharePoint site for the lists | Its URL, such as `https://contoso.sharepoint.com/sites/outreach` |
| A licence to run apps | Each person who opens the app needs Power Apps Premium, or to be covered by a Copilot Credits spending policy that includes Copilot Managed Runtime. A Microsoft 365 Copilot licence alone does not cover it. |

## 1. Get the code

Download the repository as a ZIP and unzip it, or clone it. Then, in the project folder:

```bash
npm install
node scripts/prepare-tenant.mjs
```

The second command removes the public repository's history and stops ignoring the files
that belong to your tenant, so the runtime can attach its own repository.

## 2. Sign in

```bash
ms auth login --account you@yourhospital.org
ms auth status
```

A browser opens for sign-in. Check that the active account is in the right tenant.

## 3. Create the lists

**Option A, scripted (unverified).**

```bash
m365 setup      # first time in this tenant only
m365 login
node scripts/create-lists.mjs --site https://contoso.sharepoint.com/sites/outreach
```

Add `--dry-run` to see the commands first. Running it twice is safe.

**Option B, by hand.** In the SharePoint site, create three blank lists and add the
columns below as "Single line of text" unless noted. Type the column names exactly, with
no spaces, so SharePoint's internal names match.

| List | Columns |
|---|---|
| Outreach Physicians | PhysicianKey, NPI, Specialty, Practice, City, Phone, Email, Status, Owner |
| Outreach Referrals | PhysicianKey, Month, ReferralCount (Number, 0 decimals) |
| Outreach Activities | PhysicianKey, ActivityDate, ActivityType, Notes (Multiple lines, plain text), NextStep, NextStepDate, LoggedBy |

Give the people who will use the app edit access to the site.

## 4. Register the app in your tenant

```bash
ms app init --display-name "Physician Outreach" --repo native
```

This creates the app record and a platform-managed repository, and writes
`ms.config.json`. **(unverified for a project copied from another tenant.)**

## 5. Connect the three lists

```bash
SITE=https://contoso.sharepoint.com/sites/outreach
ms app add data-source --connector shared_sharepointonline --as table --dataset "$SITE" --table "Outreach Physicians"
ms app add data-source --connector shared_sharepointonline --as table --dataset "$SITE" --table "Outreach Referrals"
ms app add data-source --connector shared_sharepointonline --as table --dataset "$SITE" --table "Outreach Activities"
```

**(unverified: the exact values `--dataset` and `--table` accept.)** If a command
rejects them, run `ms app add data-source --connector shared_sharepointonline` and choose
the site and list from the prompts.

Then connect the app to what was generated:

```bash
npm install @microsoft/cmr-apps     # only if it is not already in package.json
npm run wire
```

`npm run wire` should print the three lists and the generated service for each.

## 6. Check it locally

```bash
npm run build
ms app dev
```

Open the Local Play URL from the terminal in the browser profile signed in to your tenant.
The "Sample data" note in the header should be gone. Add a physician, then confirm the row
appears in the Outreach Physicians list.

## 7. Publish

```bash
git add .
git commit -m "Install Physician Outreach"
git push
ms app build
ms app play --mode preview     # check the hosted preview
ms app deploy                  # prints the live URL
```

## 8. Share it

```bash
ms app share liaison@yourhospital.org,ceo@yourhospital.org
```

Make sure those people are covered by a licence to run apps (see the table above), and
have edit access to the SharePoint site.

## 9. Load your referrals

In the app, open **Import referrals** and upload counts by physician and month.
`sample-data/referrals-example.csv` shows the format. Counts only, no patient columns.

## Updating later

Download the new release, copy its `src/` folder over yours, keep your `ms.config.json`,
`generated/` and `src/data/bindings.ts`, then repeat step 7.
