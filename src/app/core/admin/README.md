# Core Module: Admin

The Admin UI lets administrators change the config of their system: record types and their fields, views, roles and more.
This page describes how the admin page of a record type (`AdminEntityComponent`, `/admin/entity/:id`) handles changes.

## Apply, Save and Cancel

Changes on this page are made in two steps:

1. **Apply** in a dialog (e.g. `AdminEntityFieldComponent`) only changes the schema of the entity type in memory,
   through `AdminEntityService.updateSchemaField()`. This also notifies other components (`entitySchemaUpdated`).
2. **Save** of the page writes everything to the config in one step (`AdminEntityService.setAndSaveEntityConfig()`),
   **Cancel** restores the schemas as they were when the page was opened.

**Do not save the config from a dialog or section within the page.** Every saved config is loaded again and
`EntityConfigService.setupEntitiesFromConfig()` then resets the fields of all entity types to their saved version,
so all other changes that the admin has not saved yet would be lost without a message.

### Changing other entity types from the page

Some parts of the page also edit another entity type, e.g. the columns of a related-entities section or the target field
of an [inheritance rule](../../features/inherited-field/README.md). Register that type after changing its schema,
so that the page saves or restores it together with its own type (`registerRelatedEntityForSave()`):

- a child component emits it through an output (see `relatedEntityModified` of `AdminEntityDetailsComponent`)
- a dialog or a component within one, which has no output to the page, uses `AdminEntityService.relatedEntityModified.next(entityType)`

Some editors outside of this page open the same field dialog to change a field for one view only (`overwriteLocally`,
e.g. the public form editor). No page saves other entity types there, so do not offer to edit them.
