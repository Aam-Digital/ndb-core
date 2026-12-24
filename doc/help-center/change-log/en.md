---
title: Viewing the change history of records (Change Log)
category: general
status: draft
description: See who created, edited or deleted a record, and find deleted records.
position: 180
id: 111827
---

Aam Digital can keep a **Change Log** of your records: who created, edited or deleted a record, when, and which values changed. You can view the history of a single record, and administrators can browse all changes, which also helps to find a deleted record.

> **Note:** The Change Log has to be switched on for your system. If you see "This feature is currently not enabled for your system.", contact your system administrator.

## See the history of one record

1. Open the record, for example a participant's profile.
2. Click **⋮** (**More actions**) in the top corner of the record.
3. Select **View change log**.

![Change Log dialog of a record with one change expanded](change-log-record-dialog.png)

The dialog shows who **Created** the record and who **Last updated** it, and below a list of changes, newest first. Each entry shows the action (**Created**, **Updated** or **Deleted**), who made it and when. Click an entry to see each changed **Field** with its value **Before** and **After**.

Files have their own entries: **File uploaded**, **File replaced** or **File removed**, with the type and size of the file. The old file itself cannot be opened from the Change Log.

Good to know:

- Only changes already synced to the server are shown.
- **Initial snapshot** shows the record when the Change Log was switched on. Earlier edits are not recorded.
- Linking this record to another one (e.g. adding a note) appears in the Change Log of the other record.

## See all changes and find deleted records (administrators)

1. In the main menu, open **Admin** > **Admin Overview**.
2. Open the section **Export and Backups**.
3. Click **Change Log**.

![Change Log page in the admin area listing changes across all records](change-log-admin-list.png)

The table lists all changes, newest first: **When**, **Record type**, **Record**, **Action**, **Changed by** and **Changed fields**. Narrow it down with the filters **Record type**, **Action**, **Changed by**, **Date range** (e.g. **Last month**) and **Related record** (enter a record ID such as `Child:123`).

**Tip:** In any record list, click **⋮** next to the title and select **Change Log** to see the changes of that record type only.

To find a deleted record:

1. Set **Action** to **Deleted**.
2. Look for the record: instead of its name it shows "not available" with its record ID, and "record removed".
3. Click the row to see the full history of that record before it was deleted.

![Change Log filtered to deleted records](change-log-deleted-records.png)

**Can a deleted record be restored?** Not from the Change Log. Right after deleting, you can click **Undo** in the message at the bottom of the screen (it disappears after a few seconds). Later, contact your system administrator.

## Who can see the Change Log?

Only users whose role allows reading the change data (usually administrators) see the detailed history and the Change Log page. Other users still see **Created** and **Last updated** in the record's dialog.
