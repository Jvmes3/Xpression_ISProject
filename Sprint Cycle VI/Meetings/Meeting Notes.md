# Meeting notes — Sprint Cycle VI

Scrum Master: Clemenceau Senatus

These notes are the two meetings for the last sprint. Attendees listed for each meeting are the four team members.

## Dec 1, 2026 — Sprint planning

| Field | Value |
| --- | --- |
| Sprint | Cycle VI — finish the functional requirements |
| Attendees | Clemenceau Senatus; Leeyand Blot Jr; Jacob Fitchett; James Henson |
| Purpose | Finish every role so the application can be presented |

### Agenda

1. List the requirements that Cycle V still showed as not completed
2. Keep the same database and the same five sign-in roles
3. Assign the remaining work
4. Plan the final demonstration

### Decisions

1. **Scrum Master:** Clemenceau Senatus.
2. **The site stays in `Sprint Cycle VI`.** It continues the Cycle V screens and the MySQL database named `xpression`.
3. **Nothing in the functional requirements stays as a note.** Messages, notifications, follows, portfolio featuring and archiving, review requests, nominations, invitations, feedback replies, and the administrator tools all write to the database.
4. **Writing, Visual art, and Music stay the three media types.** Extra categories are genres and tags. Those three names cannot be removed.
5. **The video is a recording of the running site.** It is stored in `Demonstration` or linked from `Demonstration/VIDEO.md`.

### Action items

| Owner | Action | Status |
| --- | --- | --- |
| Clemenceau Senatus | Scrum Master, creator portfolio, follows, and feedback replies | Done |
| Jacob Fitchett | Administrator accounts, roles, categories, content, settings, and reports | Done |
| James Henson | Mentor requests, nominations, and messages | Done |
| Leeyand Blot Jr | Talent scout invitations and opportunity updates | Done |

## Dec 8, 2026 — Finish check

| Field | Value |
| --- | --- |
| Sprint | Cycle VI — finish the functional requirements |
| Attendees | Clemenceau Senatus; Leeyand Blot Jr; Jacob Fitchett; James Henson |
| Purpose | Confirm each role can complete its requirements on the running site |

### Agenda

1. Sign in as each of the five roles
2. Run one write for each remaining requirement
3. Refuse an invalid submission
4. Read the new rows back from MySQL

### Decisions

1. **A mentor accepts or declines a waiting review request.** Feedback is saved only after the request is accepted.
2. **A moderator’s approval features the piece.** A decline leaves it off the featured feed unless another nomination was already approved.
3. **Messages follow the roles.** A mentor can write to a creator or another mentor. A talent scout can write to a creator. A creator can reply in that conversation.
4. **An administrator cannot change their own role or status.** The last active administrator cannot be moved to another role. An account that already published work stays a Creator.
5. **Closing comments or turning GIFs off takes effect on the next comment.** A removed post stays off the feed until an administrator shows it again.

### Action items

| Owner | Action | Status |
| --- | --- | --- |
| All | Pull `Sprint Cycle VI` and run it with the steps in `README.md` | Not yet |
| Jacob Fitchett | Collect the demonstration video into `Demonstration` | Not yet |
