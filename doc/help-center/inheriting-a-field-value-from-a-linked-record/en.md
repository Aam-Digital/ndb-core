---
title: Filling a field automatically from a linked record (inheritance)
category: administration
status: draft
description: Let a field take its value from a record that is linked in another field, e.g. a village and district from the hamlet a person lives in.
---

Some information belongs to a place, a group or an organization and not to each person: for example the village and district of a hamlet, or the center of a school. With inheritance, a field takes its value from a record that is linked in another field of the same record, so users do not have to enter it again and the values stay consistent.

As an example, we use a "Participant" record type that links to a "Hamlet" record. The hamlet knows its village and district, and each participant takes them over from their hamlet. The menu entries and field names in your system depend on how it was set up.

## Setting up inheritance

Before you start, the record type needs a field that links to the other record (here: "Hamlet"). See the article "Adding a new field to a profile form" if you still have to create it.

1. Open the Admin UI for the record type: open the list of records, click the three-dot menu in the top right and select **Configure Data Structure**.
2. Open the **Details View & Fields** section and click the field that should be filled automatically (e.g. "Village").
3. Click **Edit Field** and open the **Advanced Options**.
4. Under **Default Value**, click the third icon next to the dropdown (the paper plane, "inherit from a linked record"), then choose the option for your link field from the dropdown. It names the link field and the record type it links to, for example the field "Linked School" and the record type "School".
5. Click **Configure** next to it. In the dialog, select the **Source value field**: the field of the linked record to take the value from (e.g. "Village" of the hamlet), and click **Save**.
6. Click **Apply** to close the field dialog, then **Save** on the Admin page.

Repeat these steps for every field that should be filled from the linked record (e.g. "District").

If the dropdown shows "No inheritance options available", the record type has no field that links to another record yet.

## How it works for your users

- **New records:** when a user selects the linked record (e.g. the hamlet), the fields fill in automatically. The user can still change them by hand.
- **Existing records:** records that were saved before are not recalculated. If the value of a record differs from the linked record, a hint shows next to the field, and a click on it replaces the value with the inherited one.
- **When the linked record changes:** if the value changes in the linked record (e.g. the district of a hamlet), the app offers to update the records linked to it in the dialog **Update related records**. Nothing changes until you confirm.

## Good to know:

- Dropdown fields only take over a value that is one of their own options. Use the same list of options in both fields, otherwise the value is shown as an invalid option.
- If you change the type of a field later (e.g. from a dropdown to a link to another record), the values already saved in existing records are not converted. Update the selected value in those records manually.
- You need the permission to edit the data structure (Admin UI) to set this up.
- This fills a field from the record **linked in the same record**. To update the linked records themselves when a field changes, see the article "Automated updates to a field based on the linked entity".
