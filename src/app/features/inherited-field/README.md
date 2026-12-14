# Inherited fields and value automation

A field can take its value from the records it is linked to, configured as its `defaultValue` with the mode
`inherited-field`:

- **Inherited from the parent:** a record takes the value of a field of the record(s) it links to
  (e.g. a child takes the "Center" of its school). A new record gets the value as its default.
  When the value of the parent changes, the records linking to it are offered the update in the dialog below.
  An existing record that links to another parent is not recalculated: it shows a hint when its value differs
  from its parents and can be updated with a button.
- **Automation rules** (with `sourceReferenceEntity`): a change of one record updates the records it links to,
  e.g. a school collects the "Center" of all its children (`"aggregation": "add"`).
  With `"copyToNewRecords": true`, a new record also starts with the value of this field of the record it links to
  (e.g. a new sub-action starts with the schools of its parent action):
  - only for rules between records of the same type, whose reference field links only that type;
  - it is a one-time copy: the field is compared with the parent only until the record is saved;
  - later changes of the parent are not passed on to it.

## When related records are updated

After a change is saved, `AutomatedFieldUpdateConfigService` finds the records that the rules affect and shows them in
the "Update related records" dialog for review. Nothing is changed without the user's confirmation.

| Action            | Records passed to the value automation                                                                                                         |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Saving a form     | the saved record                                                                                                                               |
| Bulk edit         | all edited records, in one dialog                                                                                                              |
| Merging records   | the kept record, the records whose link moved to it, and the discarded record (shown as "removed", so its values are taken out of its parents) |
| Importing records | the created and updated records and the records changed by the link actions of the import                                                      |

For an import, new records already get their inherited values before saving (as in a form), and the preview shows them.
Undoing the import also reverts the updates of related records, unless they were changed again in the meantime.

Not covered yet:

- Deleting a record does not update its related records.
- Records that a merge moves to the kept record keep their own inherited values (only the "not in sync" hint shows),
  they do not take the values of the kept record.
- An import that fails partway does not update the related records of the records it saved.

## Why the update is not part of `EntityMapperService`

Calling the value automation after each save looks like it could live in `EntityMapperService.save`, so that no code
saving records needs to remember it. It stays an explicit call (`applyRulesToChanges`) because:

- it needs the state of the record before the change, which `save` does not have (every save would need an extra read);
- it shows a dialog, which a core data service should not depend on, and bulk edit, merge and import need one dialog
  for many records, not one per record;
- records are also saved by sync, demo data and the automation itself, which must not start it.

A hook in the mapper becomes an option once the update can be applied without a dialog.
