---
title: Filling a field automatically from a linked record (inheritance)
category: administration
status: draft
description: Let a field take its value from a record that is linked in another field, e.g. the center of a child from the school they attend.
---

Some information belongs to a place, a group or an organization and not to each person: for example the center that a school belongs to. With inheritance, a field takes its value from a record that is linked in another field of the same record, so users do not have to enter it again and the values stay consistent. You can still manually overwrite this inherited value for any special case.

As an example, we use a "Child" record type that links to a "School" record. The school belongs to a center, and each child takes this center over from their school. The menu entries and field names in your system depend on how it was set up.

## Before you start

The record type needs a field that links to the other record, here the field "Linked School" of the "Child" record type. If you still have to create it, see [Adding a new field to a profile form](https://chatwoot.help/hc/aam-digital/articles/1726480259-adding-a-new-field-to-a-profile-form) and select the type "link to another record".

![The details view in the Admin UI, with the link field "Linked School" and the field "Center"](linked-school-field.png)

## Setting up inheritance

1. Open the Admin UI for the record type: open the list of records, click the three-dot menu in the top right and select **Configure Data Structure**.
2. Open the **Details View & Fields** section and hover the field that should be filled automatically (here: "Center").
3. Click **Edit Field** and open the **Advanced Options**.
4. Under **Default Value**, click the third icon next to the dropdown ("inherit from a linked record"), then choose the option for your link field from the dropdown. It names the record type and the link field, here: from "School" linked in field "Linked School".

   ![The Advanced Options of the field "Center", with the link field selected as the Default Value](inheritance-default-value.png)

5. Click **Configure** next to it. In the dialog, open the dropdown **Source value field (of School)** and select the field of the linked record to take the value from (here: "Center" of the school), then click **Save**.

   ![The dialog to select the source value field of the linked record](inheritance-configure-dialog.png)

6. Click **Apply** to close the field dialog, then **Save** on the Admin page.

Repeat these steps for every field that should be filled from the linked record.

If the dropdown shows "No inheritance options available", the record type has no field that links to another record yet.

## How it works for your users

- **New records:** when a user selects the linked record (e.g. the school), the fields fill in automatically.
- **Existing records:** records that were saved before are not recalculated. If the value of a record differs from the linked record, a hint shows next to the field, and a click on it replaces the value with the inherited one.
- **When the linked record changes:** if the value changes in the linked record (e.g. the center of a school), the app offers to update the records linked to it in the dialog **Update related records**. Nothing changes until you confirm.

## Good to know:

- Dropdown fields only take over a value that is one of their own options. Use the same list of options in both fields, otherwise the value is shown as an invalid option.
- If you change the type of a field later (e.g. from a dropdown to a link to another record), the values already saved in existing records are not converted. Update the selected value in those records manually.
- You need the permission to edit the data structure (Admin UI) to set this up.
- This fills a field from the record **linked in the same record**. To update the linked records themselves when a field changes, see the article "Automated updates to a field based on the linked entity".
