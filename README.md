# Physician Outreach

A referral-based outreach tracker for rural hospitals. It shows which referring physicians to
see this week and why, using monthly referral counts and the outreach your team logs.

It runs inside your own Microsoft 365 tenant on Copilot Managed Runtime and keeps its data in
three SharePoint lists. There is no separate server to run.

![The This week page, showing invented physicians ranked by who needs attention](docs/images/this-week.png)

*Every physician and practice shown is invented.*

**Contents:** [Status](#status) · [What it does](#what-it-does) · [How it fits together](#how-it-fits-together) ·
[Try it](#try-it-with-sample-data) · [Install](#install-in-your-tenant) · [Import referrals](#import-referrals) ·
[Ranking](#how-the-ranking-works) · [Export visits](#export-visits) · [Teams agent](#log-outreach-from-teams) ·
[Privacy](#privacy-and-access) · [Limits](#known-limits) · [Development](#development)

## Status

**Early test build.** As of January 2027 it has been run in one Microsoft 365 tenant, by one
person, with made-up data. It has not been used by a working outreach team.

| Worked in that tenant | Not tested yet |
|---|---|
| Importing pasted referral counts on the live app | Uploading a file with the Choose File button |
| The weekly ranking on the live app | Importing the same month twice |
| The visit export on the live app, with one visit in the lists | A large export |
| Logging a visit in the app, run locally against the live lists | Logging a visit from the deployed app |
| Finding physicians, showing recent outreach and saving visits in Teams | Saving from Teams since the agent's instructions were last revised |
| | A second user, someone without edit access, and a phone |

The timed install in a second tenant, described in [docs/TEST-PLAN.md](docs/TEST-PLAN.md), has not
been done. Install steps that are still unconfirmed are marked in [INSTALL.md](INSTALL.md).

## What it does

- **This week.** A ranked list of physicians who need attention, each with the reason: referrals
  falling, a follow-up due, a long gap since the last contact, or a new referrer.
- **Physicians.** A searchable directory with 12-month referral totals and last contact.
- **Physician detail.** Twelve months of referrals, outreach history, and a form to log a visit,
  call, email, lunch or event with a next step.
- **Import referrals.** Paste or upload referral counts by physician and month.
- **Export visits.** Download everything your team has logged as one CSV file.
- **Teams agent (optional).** Log outreach by sending a chat message.

## How it fits together

```text
Referral counts (CSV) ──> Physician Outreach app ──┐
                                                   ├──> SharePoint lists
Teams chat ──> Copilot Studio agent ──> 3 flows ───┘
```

The app and the agent use the same lists, so a visit logged in Teams shows in the app after a refresh.

| List | Holds |
|---|---|
| Outreach Physicians | One row per physician: name, NPI, specialty, practice, town, contact, status, owner |
| Outreach Referrals | One row per physician per month: a referral count |
| Outreach Activities | One row per logged outreach: date, type, notes, next step, who logged it |

The columns are defined in [lists.schema.json](lists.schema.json). Each one is plain text or a number.

## Try it with sample data

You need [Node.js](https://nodejs.org). No Microsoft account is needed for this step.

```bash
git clone https://github.com/Tyler-Scales/physician-outreach-crm.git
cd physician-outreach-crm
npm install
npm run dev
```

Open `http://localhost:3000`. Until it is connected to a tenant, the app shows invented physicians
and practices, and changes are lost on reload.

## Install in your tenant

Follow [INSTALL.md](INSTALL.md). In short:

1. Download the code and prepare it for your tenant.
2. Create the three SharePoint lists.
3. Register the app and connect it to the lists.
4. Check it on your computer, then deploy it.
5. Share it, and load your referral counts.

You need:

- Permission to create a SharePoint list and to create apps on Copilot Managed Runtime.
- For each person who opens the app, a licence or spending policy that covers it. A Microsoft 365
  Copilot licence alone does not. INSTALL.md has the details.
- For each person who uses the app, edit access to the SharePoint site.

## Import referrals

The file needs a header line and these columns:

| Column | Needed | Notes |
|---|---|---|
| `Physician` or `NPI` | Yes | NPI is matched first when the directory has it |
| `Month` or `Date` | Yes | Such as `2026-11`, `11/2026` or `Nov 2026` |
| `Referrals` or `Count` | No | Without it, each line counts as one referral |
| `Specialty`, `Practice`, `City` | No | Used when a new physician is added |

```csv
Physician,NPI,Month,Referrals,Specialty,Practice
Dr. Ana Reyes,,2026-10,12,Family Medicine,Reyes Family Practice
Dr. Ana Reyes,,2026-11,7,Family Medicine,Reyes Family Practice
```

The app shows what it found before anything is saved. Importing a month again is designed to replace
that month's count. A longer example is in [sample-data/referrals-example.csv](sample-data/referrals-example.csv).

## How the ranking works

Trends compare the latest three months of imported data with the three months before.

| Signal | Points |
|---|---|
| Referrals down more than 20% (and at least 3 in the earlier period) | 4 per referral lost, up to 60 |
| Open follow-up that is overdue, due within 7 days, or has no date | 30 |
| No outreach ever logged, or none in more than 90 days | 20 |
| No outreach in 61 to 90 days | 10 |
| New referrer (none before the latest three months, 2 or more since) | 15 |
| Top 10% by 12-month volume with no contact in more than 60 days | 10 |
| Referrals up 25% or more (and at least 3 in the earlier period) | 5 |

The points for time since last contact apply only to physicians with referrals in the last 12 months.

Physicians scoring 30 or more are listed first as needing attention this week. A next step stays
open until a newer activity is logged for that physician. Inactive physicians are left off. The
rules are in [src/domain/scoring.ts](src/domain/scoring.ts), so you can change them.

## Export visits

On the **Physicians** page, choose **Export visits**. The file is named `physician-visits-` and the date.

- It includes every visit, call, email, lunch and event for all physicians, newest first. The search
  box does not limit it.
- It reads the lists again first, so entries just logged in Teams are included.
- The columns are Date, Type, Physician, NPI, Specialty, Practice, City, Notes, Next step,
  Next step date and Logged by.
- Text that a spreadsheet would run as a formula gets a leading apostrophe.

The file contains your team's notes. Store and share it as carefully as the lists.

## Log outreach from Teams

The optional agent lets a liaison send a message such as "Saw Dr. Lee yesterday, she wants the new
imaging schedule by Friday". It finds the physician, shows the entry, and saves it after the liaison
confirms. It cannot add physicians, import counts, or change or delete past entries.

Set it up with [teams-agent/SETUP.md](teams-agent/SETUP.md), then run the cases in
[teams-agent/TEST-CASES.md](teams-agent/TEST-CASES.md). It needs Copilot Studio with Copilot Credits
set up. Its dates use US Eastern time unless you change the formula.

## Privacy and access

**No patient information.** The app works from counts by physician and month. It never needs patient
names, record numbers, dates of birth or diagnoses.

- The import refuses files whose column headings look like patient information. It checks headings
  only, not the contents of each cell.
- Notes are not checked. Do not type patient details into them.
- The Teams agent is told to leave patient details out, but an AI can miss some, and chats may be kept
  in transcripts. Ask your compliance team to approve the agent first.

**Access.** SharePoint permissions decide who can read and change the lists. Anyone with edit access to
the site can see and change every row.

## Known limits

- Keep each list under 5,000 rows. For referrals, that is about 400 physicians with 12 months of history.
- The app cannot change or delete logged outreach. Do that in the Outreach Activities list.
- Referral counts are imported by hand. There is no direct connection to an EHR.

## Development

```bash
npm test           # run the automated tests
npm run build      # type-check and build into dist/
```

| Folder | Holds |
|---|---|
| `src/domain` | Ranking, CSV reading, physician matching and export |
| `src/data` | The SharePoint adapter and the sample data |
| `src/ui` | The pages |
| `scripts` | Tenant setup: prepare the code, create the lists, connect them |
| `teams-agent` | The Teams agent's instructions, formulas, setup steps and test cases |
| `tests` | Automated tests |

To report a problem or suggest a change, [open an issue](https://github.com/Tyler-Scales/physician-outreach-crm/issues).
Never include patient information, real physician details or your tenant's addresses.

## Licence

MIT. See [LICENSE](LICENSE).
