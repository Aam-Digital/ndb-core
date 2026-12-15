import { inject } from "@angular/core";
import { Routes } from "@angular/router";
import { UnsavedChangesService } from "../entity-details/form/unsaved-changes.service";
import { RoutedViewComponent } from "../ui/routed-view/routed-view.component";
import { AdminOverviewComponent } from "./admin-overview/admin-overview.component";
import { ConflictResolutionListComponent } from "../../features/conflict-resolution/conflict-resolution-list/conflict-resolution-list.component";
import { UserRoleGuard } from "../permissions/permission-guard/user-role.guard";
import { EntityPermissionGuard } from "../permissions/permission-guard/entity-permission.guard";
import { SetupWizardComponent } from "./setup-wizard/setup-wizard.component";
import { AdminMenuComponent } from "./admin-menu/admin-menu.component";
import { AdminRolesListComponent } from "./admin-role-permissions/roles-list/admin-roles-list.component";
import { AdminRoleDetailsComponent } from "./admin-role-permissions/role-details/admin-role-details.component";
import { SubscriptionInfoComponent } from "./subscription-info/subscription-info.component";
import { AdvancedFeaturesComponent } from "./advanced-features/advanced-features.component";
import { DataPrivacyComponent } from "./data-privacy/data-privacy.component";
import { UserListComponent } from "../user/user-list/user-list.component";
import { AdminPrimaryActionComponent } from "./admin-primary-action/admin-primary-action.component";
import { AdminAiAgentComponent } from "./admin-ai-agent/admin-ai-agent.component";
import { AdminConfigCleanupComponent } from "./config-cleanup/admin-config-cleanup.component";
import { ADMIN_APP_ROLE } from "../permissions/permission-types";
import { ApiClientListComponent } from "../../features/api-client/api-client-list/api-client-list.component";
import { PowerBiRefreshListComponent } from "../../features/powerbi/powerbi-refresh-list/powerbi-refresh-list.component";
import { UserAdminService } from "../user/user-admin-service/user-admin.service";

const ROLE_MANAGEMENT_ROLES = ["account_manager", ADMIN_APP_ROLE];

export const adminRoutes: Routes = [
  {
    path: "",
    component: AdminOverviewComponent,
    canActivate: [UserRoleGuard],
    data: {
      permittedUserRoles: [ADMIN_APP_ROLE],
    },
  },
  {
    path: "setup-wizard",
    component: SetupWizardComponent,
    data: {
      entityType: "Config",
      requiredPermissionOperation: "update",
    },
    canActivate: [EntityPermissionGuard],
  },
  {
    path: "menu",
    component: AdminMenuComponent,
  },
  {
    path: "primary-action",
    component: AdminPrimaryActionComponent,
  },
  {
    path: "user-roles",
    component: AdminRolesListComponent,
    canActivate: [UserRoleGuard],
    data: {
      permittedUserRoles: ROLE_MANAGEMENT_ROLES,
    },
  },
  {
    path: "user-roles/new",
    component: AdminRoleDetailsComponent,
    canActivate: [UserRoleGuard],
    canDeactivate: [() => inject(UnsavedChangesService).checkUnsavedChanges()],
    data: {
      permittedUserRoles: ROLE_MANAGEMENT_ROLES,
      newRole: true,
    },
  },
  {
    path: "user-roles/:role",
    component: AdminRoleDetailsComponent,
    canActivate: [UserRoleGuard],
    canDeactivate: [() => inject(UnsavedChangesService).checkUnsavedChanges()],
    data: {
      permittedUserRoles: ROLE_MANAGEMENT_ROLES,
    },
  },
  {
    path: "user-list",
    component: UserListComponent,
    canActivate: [UserRoleGuard],
    data: {
      permittedUserRoles: [ADMIN_APP_ROLE],
    },
  },
  {
    path: "api-clients",
    component: ApiClientListComponent,
    canActivate: [UserRoleGuard],
    data: {
      allRequiredUserRoles: [
        ADMIN_APP_ROLE,
        UserAdminService.ACCOUNT_MANAGER_ROLE,
      ],
    },
  },
  {
    path: "powerbi",
    component: PowerBiRefreshListComponent,
    canActivate: [UserRoleGuard],
    data: {
      permittedUserRoles: [ADMIN_APP_ROLE],
    },
  },
  {
    path: "subscription-info",
    component: SubscriptionInfoComponent,
    canActivate: [UserRoleGuard],
    data: {
      permittedUserRoles: [ADMIN_APP_ROLE],
    },
  },
  {
    path: "advanced-features",
    component: AdvancedFeaturesComponent,
    canActivate: [UserRoleGuard],
    data: {
      permittedUserRoles: [ADMIN_APP_ROLE],
    },
  },
  {
    path: "data-privacy",
    component: DataPrivacyComponent,
    canActivate: [UserRoleGuard],
    data: {
      permittedUserRoles: [ADMIN_APP_ROLE],
    },
  },
  {
    path: "entity",
    component: RoutedViewComponent,
    data: {
      component: "AdminEntityTypes",
      entityType: "Config",
      requiredPermissionOperation: "update",
    },
    canActivate: [EntityPermissionGuard],
  },
  {
    path: "entity/:entityType",
    component: RoutedViewComponent,
    data: {
      component: "AdminEntity",
      entityType: "Config",
      requiredPermissionOperation: "update",
    },
    canActivate: [EntityPermissionGuard],
  },
  {
    path: "dashboard/:dashboardViewId",
    component: RoutedViewComponent,
    data: {
      component: "AdminDashboard",
      entityType: "Config",
      requiredPermissionOperation: "update",
    },
    canActivate: [EntityPermissionGuard],
  },
  {
    path: "matching",
    component: RoutedViewComponent,
    data: {
      component: "AdminMatchingEntities",
      entityType: "Config",
      requiredPermissionOperation: "update",
    },
    canActivate: [EntityPermissionGuard],
  },

  {
    path: "site-settings",
    component: RoutedViewComponent,
    data: {
      component: "EntityDetails",
      config: {
        entityType: "SiteSettings",
        id: "global",
        panels: [
          {
            title: $localize`Site Settings`,
            components: [
              {
                component: "Form",
                config: {
                  fieldGroups: [
                    { fields: ["logo", "favicon"] },
                    {
                      fields: [
                        "siteName",
                        "hideSiteNameInToolbar",
                        "availableLocales",
                        "defaultLanguage",
                        "dateFormat",
                      ],
                    },
                    { fields: ["primary", "secondary", "error", "font"] },
                  ],
                },
              },
            ],
          },
        ],
      },
      requiredPermissionOperation: "update",
    },
    canActivate: [EntityPermissionGuard],
  },
  {
    path: "conflicts",
    component: ConflictResolutionListComponent,
    canActivate: [UserRoleGuard],
    data: {
      permittedUserRoles: [ADMIN_APP_ROLE],
    },
  },
  {
    path: "ai-agent",
    component: AdminAiAgentComponent,
    canActivate: [UserRoleGuard],
    data: {
      permittedUserRoles: [ADMIN_APP_ROLE],
    },
  },
  {
    path: "config-cleanup",
    component: AdminConfigCleanupComponent,
    canActivate: [UserRoleGuard],
    data: {
      permittedUserRoles: [ADMIN_APP_ROLE],
    },
  },
];
