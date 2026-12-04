import { CommonModule } from "@angular/common";
import { inject, NgModule } from "@angular/core";
import { AdminOverviewService } from "../../core/admin/admin-overview/admin-overview.service";
import { RouterService } from "../../core/config/dynamic-routing/router.service";
import { ViewConfig } from "../../core/config/dynamic-routing/view-config.interface";
import { EntityActionsMenuService } from "../../core/entity-details/entity-actions-menu/entity-actions-menu.service";
import { EntityDetailsConfig } from "../../core/entity-details/EntityDetailsConfig";
import { EntityListConfig } from "../../core/entity-list/EntityListConfig";
import { DefaultDatatype } from "../../core/entity/default-datatype/default.datatype";
import { Entity } from "../../core/entity/model/entity";
import { SessionSubject } from "../../core/session/auth/session-info";
import { ADMIN_APP_ROLE } from "../../core/permissions/permission-types";
import { AsyncComponent, ComponentRegistry } from "../../dynamic-components";
import { TemplateExportFileDatatype } from "./template-export-file-datatype/template-export-file.datatype";
import { TemplateExportService } from "./template-export-service/template-export.service";
import { TemplateExport } from "./template-export.entity";
import { getEntityRuntimeRoute } from "../../core/entity/entity-config.service";

/**
 * Manage template files with placeholders that can be used to render files for export of entities.
 */
@NgModule({
  declarations: [],
  imports: [CommonModule],
  providers: [
    {
      provide: DefaultDatatype,
      useClass: TemplateExportFileDatatype,
      multi: true,
    },
  ],
})
export class TemplateExportModule {
  static databaseEntities = [TemplateExport];

  constructor() {
    const components = inject(ComponentRegistry);
    const routerService = inject(RouterService);
    const adminOverviewService = inject(AdminOverviewService);
    const entityActionsMenuService = inject(EntityActionsMenuService);
    const templateExportService = inject(TemplateExportService);
    const sessionSubject = inject(SessionSubject);

    components.addAll(dynamicComponents);
    routerService.addRoutes(viewConfigs);

    entityActionsMenuService.registerActions([
      {
        action: "template-export",
        label: $localize`:entity context menu:Generate File`,
        icon: "print",
        tooltip: $localize`:entity context menu tooltip:Create a file based on a selected template.`,
        permission: "read",
        execute: async (e: Entity | Entity[]) =>
          templateExportService.generateFile(e),
        visible: async () => {
          const session = sessionSubject.value;
          if (!session) return false;
          // Show for admin users OR when export feature is enabled
          const isAdmin = session.roles.includes(ADMIN_APP_ROLE);
          const isExportEnabled =
            await templateExportService.isExportServerEnabled();
          return isAdmin || isExportEnabled;
        },
        availableFor: "all",
      },
    ]);

    adminOverviewService.addTemplateItems({
      label: $localize`:admin menu item:Export Templates`,
      link: getEntityRuntimeRoute(TemplateExport),
      subtitle: $localize`:admin menu item subtitle:Configure templates (as .docx files) to generate PDF or editable documents populated with dynamic data from your records.`,
    });
  }
}

const dynamicComponents: [string, AsyncComponent][] = [
  [
    "EditTemplateExportFile",
    () =>
      import("./template-export-file-datatype/edit-template-export-file.component").then(
        (c) => c.EditTemplateExportFileComponent,
      ),
  ],
  [
    "EditTemplateExportRelatedRecords",
    () =>
      import("./template-export-related-records/edit-template-export-related-records.component").then(
        (c) => c.EditTemplateExportRelatedRecordsComponent,
      ),
  ],
];

const viewConfigs: ViewConfig[] = [
  // List View
  {
    _id: "view:" + TemplateExport.route,
    component: "EntityList",
    config: {
      entityType: TemplateExport.ENTITY_TYPE,
      columns: ["title", "description", "applicableForEntityTypes"],
      filters: [{ id: "applicableForEntityTypes" }],
    } as EntityListConfig,
  },

  // Details View
  {
    _id: "view:" + TemplateExport.route + "/:id",
    component: "EntityDetails",
    config: {
      entityType: TemplateExport.ENTITY_TYPE,
      panels: [
        {
          components: [
            {
              component: "Form",
              config: {
                fieldGroups: [
                  {
                    fields: [
                      "title",
                      "description",
                      "applicableForEntityTypes",
                      "arrayReport",
                      "linkedRecordsLevels",
                      "relatedRecords",
                    ],
                  },
                  {
                    fields: [
                      {
                        id: "template_explanation",
                        viewComponent: "DisplayDescriptionOnly",
                        label: $localize`:TemplateExport:Upload a specially prepared template file here.
The file can contain placeholders that will be replaced with actual data when a file is generated for a selected record.
For example {d.name} will be replaced with the value in the "name" field of the given record.
See the documentation of the [carbone system](https://carbone.io/documentation.html#substitutions) for more information.

The placeholder keys must match the field "Field ID" of the record data structure in Aam Digital.
You can find this in the Admin UI form builder (Edit Data Structure -> Details View) and edit a specific field to view its details.

Fields that link to another record give access to the fields of that record (e.g. {d.school.name}). To also use the records that this record links to (e.g. {d.child.family.address}), set "Levels of Linked Records".
To list other records that link to the selected record (e.g. the sub-tasks of a task), add them under "Related Records to Include" and use the placeholder shown there.

In addition to the selected record, you can also use fields of the currently logged-in user's own record by prefixing them with "c.user." (e.g. {c.user.name}). This works both in the template file and in the file name pattern.

Template files can be in most office document formats (odt, docx, ods, xlsx, odp, pptx) or PDF.`,
                      },
                      "templateFile",
                      "targetFileName",
                    ],
                  },
                ],
              },
            },
          ],
        },
      ],
    } as EntityDetailsConfig,
  },
];
