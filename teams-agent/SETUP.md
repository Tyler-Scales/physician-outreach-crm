# Teams agent: log outreach by chatting

A liaison messages the agent in Teams, for example "Saw Dr. Lee yesterday, she wants the new
imaging schedule by Friday". The agent finds the physician, shows the entry, and saves it to
the **Outreach Activities** list after the liaison confirms. The app reads the same list.

    Teams chat -> Copilot Studio agent -> 3 flows -> SharePoint lists <- Physician Outreach app

> **Run in one tenant so far**, by one person with made-up data, as of January 2027. Finding
> physicians, showing recent outreach and saving visits worked in Teams. The instructions were
> revised after the last saved visit, and the revised version has only been tested up to the
> confirmation step. Not tested yet: a second person, someone without edit access, and Teams on a
> phone. Menu names may differ. Install it in the same tenant as the lists: for a hospital, the hospital's own.

## Before you start

- The three lists exist (see `../INSTALL.md`) and liaisons can edit items in them.
- You can create agents in Copilot Studio, and a Copilot Credits purchasing option is set up.
  Chats can use credits, depending on each liaison's licence. Check Microsoft's current guide.
- IT allows the SharePoint connector and publishing agents to Teams.

## 1. Create the agent

1. In Copilot Studio, create an agent named **Physician Outreach**.
2. Paste `instructions.txt` into **Instructions**. Then replace the text in square brackets: delete
   it, type `/Power` in its place, choose **Power Fx** and paste the formula from
   `today-eastern.fx.txt`. Without it the agent uses UTC, so entries logged in the evening get the
   next day's date. The formula is for US Eastern time: change it if needed.
3. Turn off web search and general knowledge. Add no knowledge sources.
4. Set authentication to **Authenticate with Microsoft**.

## 2. Create the three flows

Add each as a tool that is an agent flow. The trigger is **When an agent calls the flow** and the
last step is **Respond to the agent**. All inputs and outputs are **Text**. Rename the trigger
inputs exactly as shown. In expressions, pick inputs from the dynamic content list: the names
in `<angle brackets>` below stand for those.

### Find physician
Description: *Finds physicians in the outreach list by part of their name. Returns their keys.*

| Step | Setting |
|---|---|
| Input | `SearchText` |
| SharePoint **Get items** | Outreach Physicians, Top Count 5000 |
| **Filter array** on `value` | `contains(toLower(coalesce(item()?['Title'],'')), toLower(trim(<SearchText>)))` equals `true` |
| **Select** | `key`: `if(empty(item()?['PhysicianKey']), string(item()?['ID']), item()?['PhysicianKey'])`; `name`: Title; `practice`: Practice; `city`: City; `status`: Status |
| Respond | `Matches`: `string(take(body('Select'), 10))` |

### Get recent outreach
Description: *Returns a physician's latest outreach entries, newest first, including the open follow-up.*

| Step | Setting |
|---|---|
| Input | `PhysicianKey` |
| SharePoint **Get items** | Outreach Activities. Filter Query: `PhysicianKey eq '` + expression `replace(<PhysicianKey>, '''', '''''')` + `'`. Order By: `ActivityDate desc, ID desc`. Top Count 5 |
| **Select** | `date`: ActivityDate; `type`: ActivityType; `notes`: Notes; `nextStep`: NextStep; `nextStepDate`: NextStepDate; `loggedBy`: LoggedBy |
| Respond | `Entries`: `string(body('Select'))` |

### Log outreach
Description: *Saves one confirmed outreach activity. Use only after the user has confirmed the entry.*

Inputs: `PhysicianKey`, `ActivityType`, `ActivityDate`, `Notes`, `NextStep`, `NextStepDate`, `LoggedBy`.
Make `Notes`, `NextStep` and `NextStepDate` optional, or let the agent send blank text.

The formulas are in `log-outreach.expressions.json`. They refer to the inputs as `text`, `text_1`
to `text_6`, so add the inputs in the order above.

1. SharePoint **Get items** on Outreach Physicians. Filter Query: the `physicianFilterQuery` formula. Top Count 1. Keep the step name **Get items**.
2. **Condition**: the `isValid` formula is equal to the formula `true`. It checks the physician, the
   type (`createArray('Visit','Call','Email','Lunch','Event')`), the dates and that there is a note or
   next step, so a mistake by the agent is not saved. It uses US Eastern time: change it if needed.
3. **If yes:** SharePoint **Create item** in Outreach Activities, with one `createItem` formula per
   column, then Respond with `Result` = `Saved`. `example-row.json` shows a finished row.
4. **If no:** Respond with `Result` = `Not saved: check the physician, type, dates and notes.`

A badly formed date makes the flow fail instead. Nothing is saved, and the agent says so.

A physician whose `PhysicianKey` is blank can be found but not logged. The app always fills it
in, so this only affects rows typed straight into SharePoint. Fill in the key there first.

## 3. Set the safety options on the tools

- **Log outreach:** set **Ask the end user before running** to **Yes**.
- **Log outreach > Inputs > LoggedBy:** do not let the AI fill this in. Set it to the formula `System.User.DisplayName`.
- **Credentials:** use the **end user's** credentials, so liaisons can only do what their own
  SharePoint access allows. One user reported these failing in Teams in July 2026. If that
  happens, the maker's credentials also work, but then anyone who can open the agent can write to
  the list, so share the agent with named liaisons only.

## 4. Test, then publish

1. Run every case in `TEST-CASES.md` in the test pane, on a test physician.
2. Publish, add the **Teams** channel, and share it with one liaison.
3. Repeat cases 1, 2 and 6 in Teams on a phone.
4. Then share it with the rest of the team.

## Patient information

The agent is told to refuse patient information, but an AI can miss some. Chats may also be kept
in transcripts even when nothing is saved to the list. Train liaisons not to type it, and ask the
hospital's compliance team to approve the agent and its transcript settings first.
