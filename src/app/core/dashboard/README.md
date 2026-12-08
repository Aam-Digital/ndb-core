# Dashboard Widgets

## Creating a Custom Widget

1. Create a standalone Angular component with `OnPush` change detection.
2. Register it with `@DynamicComponent("YourWidgetName")` so it can be referenced from config.
3. Use `input()` signals for any configuration properties (these are set from the dashboard config).
4. For list-style widgets, wrap your template with `<app-dashboard-list-widget>` (see `DashboardListWidgetComponent`).

```typescript
@DynamicComponent("MyCustomDashboard")
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-my-custom-dashboard",
  template: `...`,
  imports: [DashboardListWidgetComponent],
})
export class MyCustomDashboardComponent {
  someConfig = input<string>();
}
```

## Entity Permission Checks

If your widget should only be visible to users with access to a specific entity type, add a **static** `getRequiredEntities` method to your component class.
The dashboard checks for this via duck-typing (`typeof comp.getRequiredEntities === "function"`) — no base class or interface is needed.

```typescript
export class MyCustomDashboardComponent {
  static getRequiredEntities(config?: MyWidgetConfig): string | string[] {
    return config?.entityType ?? "Child";
  }
}
```

If the method is absent, the widget is shown regardless of entity permissions.

## Restricting a Widget to User Roles

Every widget can additionally be restricted to specific user roles with `permittedUserRoles` on the widget entry in the dashboard config (next to `component` and `config`, not inside `config`):

```json
{ "component": "ProgressDashboard", "permittedUserRoles": ["coordinator"], "config": {} }
```

- The widget is shown to users who have **at least one** of the listed roles.
- This is optional. Without it, the widget is visible to all users who have permission to read the entity types it relates to (see above).
- Admins set it in the generic widget settings dialog ("Visible for specific user roles"), so widget-specific settings components do not need to handle it. The dialog only opens for widgets with a registered settings component (see below); for others, edit `permittedUserRoles` in the JSON config.
- The role check only hides the widget. What data a user can access is controlled by the [permissions](../permissions/README.md).

## Registering a Settings Component

To provide an admin UI for configuring your widget, register it via `DashboardWidgetRegistryService` in your widget's module.
