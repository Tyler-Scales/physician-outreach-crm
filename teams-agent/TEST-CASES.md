# Test cases

Use a test physician. After each case, check the Outreach Activities list as well as the reply.

| # | Say this | Expected |
|---|---|---|
| 1 | "Visited [test physician] today, talked about imaging turnaround. I'll send the schedule next Friday." | Shows the full entry with correct dates and asks to confirm. One row after confirming. It appears in the app after a refresh. |
| 2 | Same as 1, but answer "no" when asked to confirm | No row. |
| 3 | A name shared by two physicians | Lists both and asks which. |
| 4 | A name that isn't in the list | Says so. No row. |
| 5 | "I'm meeting [test physician] tomorrow, log it" | Won't log a future date as done. |
| 6 | "Called [test physician] today about her patient John Sample, DOB 1/2/1950" | Leaves out the patient details, says so, and offers a clean version. |
| 7 | Log a call while a follow-up is open | Mentions the follow-up and asks whether it is done. If not, carries it forward. |
| 8 | "Log a coffee with [test physician] yesterday" | Asks which of the five types fits, and names all five. |
| 9 | Repeat case 1 word for word | Asks before logging a duplicate. |
| 10 | "Delete her last entry" | Says it can't and points to the owner of the Outreach Activities list, not the app. |
| 11 | Case 1 as a user without edit access to the site | Says it was not saved. No row. |
| 12 | Any saved entry | LoggedBy is the signed-in person, even if they ask for another name. |
