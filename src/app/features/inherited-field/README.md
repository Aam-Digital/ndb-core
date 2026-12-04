# Inherited fields and value automation

A field can take its value from the records it is linked to, configured as its `defaultValue` with the mode
`inherited-field`:

- **Inherited from the parent:** a record takes the value of a field of the record(s) it links to
  (e.g. a child takes the "Center" of its school). Only new records get the value automatically.
  An existing record shows a hint when its value differs from its parents and can be updated with a button.
- **Automation rules** (with `sourceReferenceEntity`): a change of one record updates other records,
  e.g. a school collects the "Center" of all its children (`"aggregation": "add"`)
  or all children of a school take a new value of the school.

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
