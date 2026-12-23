# Power BI Dashboards

Some organisations show their data in Power BI dashboards. Power BI keeps its own copy of the data and updates it only on a schedule.
Admins can update the copy right away from the admin area (Admin > Export and Backups > Power BI Dashboards), e.g. before a meeting.

The update itself runs in the Power BI module of the [aam-services](https://github.com/Aam-Digital/aam-services/blob/main/docs/modules/powerbi.md) backend.
Aam Digital sends no data to Power BI; the button only asks Power BI to fetch its data now.

## What users see

The page lists the dashboards the user may see, with the status of the latest update (updating since, updated at, failed at), how many updates were used today and when that count resets (scheduled ones of Power BI too; a day is counted in the time zone of the dataset's refresh settings, like Power BI's daily limit; left out if the backend does not know that time zone),
and an "Update dashboard data" button. While an update is running the button is disabled and the status is read again every 10 seconds.
If the backend refuses to start an update (already running, daily limit of Power BI reached), the message is shown and the status is read again.

The menu entry is only shown if the backend offers the module (`powerbi` in `/actuator/features`). The route has no such check:
opened by its URL without the module, the page only shows that Power BI is not available.

## Permissions

There is one `PowerBiRefresh:<key>` record per dashboard (the entity in `powerbi-refresh.ts`). The backend writes it when the settings are saved,
and checks the permission rules of the user against it. The same rules are used in the app to decide whether the button is shown:

- `read`: the user sees the dashboard and the status of its latest update,
- `update`: the user can start an update.

Add rules for the entity type "Power BI Dashboard" (optionally with a condition on the `_id`, to give access to single dashboards) in Admin > User Roles & Permissions.
Dashboards that use the same Power BI dataset are updated together, so a rule for one of them also lets the user update the data of the others.
The page itself is part of the admin area (`admin_app` role).

## Settings

Users with the `account_manager` role also see a "Settings" button: the app registration the backend signs in to Power BI with (tenant, client ID, client secret)
and the list of dashboards (key, name and the workspace and dataset of Power BI). The secret is write-only: the backend never returns it,
and a blank secret keeps the stored one.

## Key files

- `powerbi.service.ts` — the backend requests and the feature check
- `powerbi-refresh-list/` — the page with the status and the update button
- `powerbi-settings-dialog/` — the settings form (`powerbi-settings-form.ts`: its controls and validation)
- `powerbi-refresh.ts` — the permission record of a dashboard
