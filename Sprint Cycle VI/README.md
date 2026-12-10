# Sprint Cycle VI — the finished application

Scrum Master: Clemenceau Senatus

This is the last sprint. Sprint Cycle VI keeps the Cycle V site and finishes the functional requirements that were still notes: messages, notifications, follows, featuring and archiving, review requests, featured nominations, invitations, feedback replies, and the administrator tools for accounts, roles, categories, content, settings, and reports.

Repository: https://github.com/Jvmes3/Xpression_ISProject.git

## 1. Stop the Sprint Cycle V site

1. Click the terminal where Sprint Cycle V is running.
2. Press `Ctrl+C`.

Both folders use port 3000.

## 2. Open the Sprint Cycle VI folder

The commands below run in `Sprint Cycle VI`, the folder that contains this file and `package.json`.

```text
cd "C:\Users\New User\Desktop\Xpression-Spring-Cycle-2\Xpression_ISProject\Sprint Cycle VI"
```

Change that path if the project lives somewhere else.

## 3. Use the database from the earlier sprints

Sprint Cycle VI does not replace the tables. If `xpression` is already loaded, go to step 4. The site adds the Cycle VI columns and the message table the first time a page opens.

If the database is missing, run the Cycle III scripts first, then the Cycle IV and Cycle V scripts, from their own folders. Then run this folder’s script:

```text
cmd /c "`"C:\Program Files\MySQL\MySQL Server 9.5\bin\mysql.exe`" -u root --default-character-set=utf8mb4 < sql\01-finish.sql"
```

If root has a password, add `-p` after `-u root`.

## 4. Create the local settings file

```text
copy .env.example .env.local
```

The copy uses `mysql://root@localhost:3306/xpression`. If root has a password, put that password in `DATABASE_URL` before you continue.

## 5. Install and start the site

```text
npm.cmd install
npm.cmd run dev
```

Open the address the terminal prints. It is often `http://localhost:3000`.

## Default sample accounts

| Role | Name | User | Password |
| --- | --- | --- | --- |
| Creator | Amara Cole | amara.cole@xpression.example | Xpression1! |
| Creator | Luis Ortega | luis.ortega@xpression.example | Xpression1! |
| Creator | Nia Brooks | nia.brooks@xpression.example | Xpression1! |
| Creator | Jordan Lee | jordan.lee@xpression.example | Xpression1! |
| Creative Mentor | Elena Voss | elena.voss@xpression.example | Xpression1! |
| Talent Scout | Marcus Hale | marcus.hale@xpression.example | Xpression1! |
| Moderator | Priya Shah | priya.shah@xpression.example | Xpression1! |
| Administrator | Ada Lowe | ada.lowe@xpression.example | Xpression1! |

These eight accounts are part of the application. The first time the site runs, it adds them to sign-in and, when the `xpression` database is available, adds any of these rows that are missing. A new computer can sign in with this table. Accounts someone creates on one computer stay on that computer.

Jordan Lee is suspended in a database that already has that sample row. Activate that account from the administrator desk before signing in as Jordan.

## 6. What each role can do

Creator: publish writing, visual art, or music. Choose Entertaining, Educational, Personal, or Experimental. Writing needs a description or a document. Visual art needs a picture. Music needs a link, and a SoundCloud link plays on the piece. The post is on the profile. From the profile, feature or archive a post, and edit the title and description from the piece. Browse and filter the feed, comment, add a GIF when GIFs are allowed, follow creators, save posts, report a post or comment, read feedback, and reply once to each mentor note. Accept or decline an invitation from Notifications.

Creative mentor: discover work by media type and by Entertaining, Educational, Personal, or Experimental. Accept or decline a review request, then write strengths, improvements, and a recommendation on the piece’s Feedbacks tab. Replies under that note stay ordinary comments. Nominate a piece you have liked, saved, or commented on. Message a creator or another mentor. Report a post or comment. Each role has Review history. The tabs match that role: a creator sees posts, comments, requests, replies, saved work, follows, invitations, messages, and reports. A mentor sees comments, feedback, nominations, requests, and messages. A talent scout sees opportunities, invitations, messages, saved work, and follows. A moderator sees cases, warnings, nomination decisions, and reports. An administrator sees account changes, application decisions, generated reports, and later role, category, content, and settings actions.

Talent scout: search creators, open a profile, save a creator’s work, and follow a creator. Send a private message from Contact a creator. Create an opportunity, update it, close it, and invite one or more creators. Responses shows who was invited and whether they accepted or declined.

Community moderator: review reported posts, comments, and GIFs, and keep, hide, or remove the work. Warn or restrict a reported user. Open and update a moderation case, including escalating it. Approve or decline a featured nomination. Escalate a help ticket to an administrator.

Administrator: search accounts and activate, deactivate, suspend, or ban someone else. A deactivated, suspended, or banned account cannot sign in. Assign one of the five roles. Approve mentor and talent scout applications. Add, rename, turn off, or merge categories. Writing, Visual art, and Music stay available. Show, hide, or remove a post. Review escalated cases and tickets. Save the comment, GIF, upload, and moderation settings. Generate a text report and download it.

## 7. Show the rows in MySQL

```text
cmd /c "`"C:\Program Files\MySQL\MySQL Server 9.5\bin\mysql.exe`" -u root --default-character-set=utf8mb4 -e ""USE xpression; SELECT account_id, name, role, status FROM account; SELECT work_id, title, featured, archived, removed FROM creative_work; SELECT request_id, status FROM review_request; SELECT nomination_id, status FROM nomination; SELECT invitation_id, status FROM invitation; SELECT message_id, sender_id, recipient_id FROM direct_message; SELECT name, value FROM platform_setting;"""
```

## 8. Demonstration video

Record the video from the running site. Store the file at `Demonstration/Sprint Cycle VI Demonstration.mp4`. If the file is too large for GitHub, put a link the instructor can open in `Demonstration/VIDEO.md` instead.

## 9. Stop the site

Press `Ctrl+C` in the terminal that is running `npm.cmd run dev`.
