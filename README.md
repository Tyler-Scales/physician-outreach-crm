# Physician Outreach

A small referral-based outreach tracker for rural hospitals. It ranks which referring
physicians to see this week, using monthly referral counts and the outreach your team logs.

It runs inside your own Microsoft 365 tenant on Copilot Managed Runtime and keeps its data
in three SharePoint lists. There is no server to run and no vendor holding your data.

**Status: first test build.** The app, its rules and its SharePoint adapter are tested
against stand-ins. It has not yet been installed on a live tenant. `docs/TEST-PLAN.md`
describes the two-tenant test that will confirm it, and lists what is still unverified.

## What it does

- **This week.** A ranked list of physicians who need attention, each with the reason:
  referrals falling, a follow-up due, a long gap since the last contact, a new referrer.
- **Physicians.** A searchable directory with 12-month referral totals and last contact.
- **Physician detail.** Twelve months of referrals, outreach history, and a form to log a
  visit, call, email, lunch or event with a next step.
- **Export visits.** On the Physicians page, download every logged visit, call, email, lunch and event as a CSV file.
- **Import referrals.** Paste or upload a CSV of referral counts by physician and month.

## No patient information

The app works from **counts by physician and month**. It never needs patient names, record
numbers, dates of birth or diagnoses, and the import refuses files with columns that look
like them. Do not type patient details into outreach notes.

## How the ranking works

Trends compare the latest three months of imported data with the three months before.

| Signal | Points |
|---|---|
| Referrals down 20% or more (and at least 3 in the earlier period) | 4 per referral lost, up to 60 |
| Open follow-up that is overdue or due within 7 days | 30 |
| No outreach ever logged, or none in more than 90 days | 20 |
| No outreach in 61 to 90 days | 10 |
| New referrer (none before the latest three months, 2 or more since) | 15 |
| Top 10% by 12-month volume with no contact in more than 60 days | 10 |
| Referrals up 25% or more | 5 |

Physicians scoring 30 or more are listed first as needing attention this week. A next step
stays open until a newer activity is logged for that physician. Inactive physicians are
left off. The rules live in `src/domain/scoring.ts` and are easy to change.

## Try it with sample data

```bash
npm install
npm run dev        # http://localhost:3000
```

Until it is connected to a tenant, the app shows invented physicians and practices, and
changes are lost on reload.

## Install in your tenant

See [INSTALL.md](INSTALL.md).

## Data

Three SharePoint lists, defined in `lists.schema.json`:

| List | Holds |
|---|---|
| Outreach Physicians | One row per physician: name, NPI, specialty, practice, town, contact, status, owner |
| Outreach Referrals | One row per physician per month: a referral count |
| Outreach Activities | One row per logged outreach: date, type, notes, next step |

Every column is plain text or a number. Each list should stay under 5,000 rows, which is
about 400 physicians with 12 months of referral history.

## Development

```bash
npm test           # rules, CSV reader, physician matching, SharePoint adapter
npm run build      # type-check and production build into dist/
```

## Licence

MIT. See [LICENSE](LICENSE).
