import { Location } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  ContentChild,
  TemplateRef,
  ViewChild,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
} from "@angular/core";
import { MatButton } from "@angular/material/button";
import { MatListItem, MatNavList } from "@angular/material/list";
import { ActivatedRoute } from "@angular/router";
import { AdminNoteDetailsComponent } from "../../../child-dev-project/notes/admin-note-details/admin-note-details.component";
import { BetaFeatureComponent } from "../../../features/coming-soon/beta-feature/beta-feature.component";
import { EntityTypeLabelPipe } from "../../common-components/entity-type-label/entity-type-label.pipe";
import { ViewTitleComponent } from "../../common-components/view-title/view-title.component";
import { ConfigService } from "../../config/config.service";
import { DynamicComponentConfig } from "../../config/dynamic-components/dynamic-component-config.interface";
import { RawConfig } from "../../config/multi-lingual-config";
import { EntityRegistry } from "../../entity/database-entity.decorator";
import { EntityActionsService } from "../../entity/entity-actions/entity-actions.service";
import { EntityConfig } from "../../entity/entity-config";
import { EntityConfigService } from "../../entity/entity-config.service";
import { EntityConstructor } from "../../entity/model/entity";
import { EntitySchemaField } from "../../entity/schema/entity-schema-field";
import { AdminEntityDetailsComponent } from "../admin-entity-details/admin-entity-details/admin-entity-details.component";
import { AdminEntityListComponent } from "../admin-entity-list/admin-entity-list.component";
import { AdminEntityService } from "../admin-entity.service";
import { AdminEntityLinkedRecordsComponent } from "./admin-entity-linked-records/admin-entity-linked-records.component";
import { AdminEntitySectionsService } from "./admin-entity-sections.service";
import { AdminEntityGeneralSettingsComponent } from "./admin-entity-general-settings/admin-entity-general-settings.component";
import { takeUntilDestroyed, toSignal } from "@angular/core/rxjs-interop";

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-admin-entity",
  imports: [
    EntityTypeLabelPipe,
    MatButton,
    ViewTitleComponent,
    AdminEntityListComponent,
    MatNavList,
    MatListItem,
    AdminEntityDetailsComponent,
    AdminEntityGeneralSettingsComponent,
    BetaFeatureComponent,
    AdminEntityLinkedRecordsComponent,
    AdminNoteDetailsComponent,
  ],
  templateUrl: "./admin-entity.component.html",
  styleUrl: "./admin-entity.component.scss",
})
export class AdminEntityComponent {
  private entities = inject(EntityRegistry);
  private configService = inject(ConfigService);
  private location = inject(Location);
  private adminEntityService = inject(AdminEntityService);
  private entityConfigService = inject(EntityConfigService);
  private entityActionsService = inject(EntityActionsService);
  private routes = inject(ActivatedRoute);
  private readonly queryParams = toSignal(this.routes.queryParams, {
    initialValue: {},
  });

  entityType = input.required<string>();
  entityConstructor = computed(() => this.entities.get(this.entityType()));

  /** copies of the schema fields of all entity types, to restore the edited types on cancel */
  private readonly originalSchemas = new Map<
    EntityConstructor,
    [string, EntitySchemaField][]
  >();

  /**
   * Other entity types that have been modified in memory from this page (e.g. through the panel config dialog).
   * They are saved when the main Save button is clicked and restored on cancel.
   */
  private readonly modifiedRelatedEntities = new Set<EntityConstructor>();

  configDetailsView = linkedSignal(() =>
    this.loadViewConfig(this.entityConstructor(), "details"),
  );
  configListView = linkedSignal(() =>
    this.loadViewConfig(this.entityConstructor(), "list"),
  );
  configEntitySettings = linkedSignal(() =>
    this.getEntitySettingsFromConstructor(this.entityConstructor()),
  );

  /** sections registered by feature modules, shown after the built-in ones */
  protected readonly sections = inject(AdminEntitySectionsService).sections;

  /** "details", "list", "general" or the id of one of the `sections` */
  protected mode = linkedSignal<string>(
    () => this.queryParams()["mode"] ?? "details",
  );

  protected readonly activeSection = computed(() =>
    this.sections.find((section) => section.id === this.mode()),
  );

  @ViewChild(AdminEntityGeneralSettingsComponent)
  generalSettingsComponent?: AdminEntityGeneralSettingsComponent;

  @ContentChild(TemplateRef) templateRef: TemplateRef<any>;

  constructor() {
    // store a copy of the original entity schemas immediately (computed signals are lazy),
    // of all types because related types are only registered after they were modified
    effect(() => {
      for (const entityType of [
        this.entityConstructor(),
        ...this.entities.values(),
      ]) {
        this.originalSchemas.set(
          entityType,
          JSON.parse(JSON.stringify(Array.from(entityType.schema.entries()))),
        );
      }
    });

    this.adminEntityService.relatedEntityModified
      .pipe(takeUntilDestroyed())
      .subscribe((entityType) => this.registerRelatedEntityForSave(entityType));
  }

  private getEntitySettingsFromConstructor(
    entityCtr: EntityConstructor,
  ): EntityConfig {
    // labels come from the raw config (not the resolved constructor statics)
    // so that all configured languages remain editable
    const rawConfig = this.entityConfigService.getRawEntityConfig(entityCtr);
    const config: RawConfig<EntityConfig> = {
      label: rawConfig?.label ?? entityCtr.label,
      labelPlural: rawConfig?.labelPlural ?? entityCtr.labelPlural,
      icon: entityCtr.icon,
      color: entityCtr.color,
      toStringAttributes: [...entityCtr.toStringAttributes],
      hasPII: entityCtr.hasPII,
      enableUserAccounts: entityCtr.enableUserAccounts,
    };

    // Only include toBlockDetailsAttributes if it has meaningful values
    if (
      entityCtr.toBlockDetailsAttributes &&
      (entityCtr.toBlockDetailsAttributes.title ||
        entityCtr.toBlockDetailsAttributes.image ||
        (entityCtr.toBlockDetailsAttributes.fields &&
          entityCtr.toBlockDetailsAttributes.fields.length > 0))
    ) {
      config.toBlockDetailsAttributes = entityCtr.toBlockDetailsAttributes;
    }

    // the general settings editor keeps the other languages of these texts intact,
    // but still declares them as plain strings
    return config as EntityConfig;
  }

  private loadViewConfig(
    entityType: EntityConstructor,
    viewType: "details" | "list",
  ): DynamicComponentConfig {
    const viewId =
      viewType === "details"
        ? EntityConfigService.getDetailsViewId(entityType)
        : EntityConfigService.getListViewId(entityType);
    // raw, because this editor saves the view config back to the config
    // document - resolving here would drop all other languages
    const viewConfig =
      this.configService.getRawConfig<DynamicComponentConfig>(viewId);

    if (!viewConfig) {
      // return default view config
      if (viewType === "details") {
        return {
          component: "EntityDetails",
          config: { entityType: this.entityType(), panels: [] },
        };
      } else {
        return {
          component: "EntityList",
          config: { entityType: this.entityType() },
        };
      }
    }

    // `getRawConfig` hands back the config document's own object - edit a copy
    const editableConfig: DynamicComponentConfig = JSON.parse(
      JSON.stringify(viewConfig),
    );

    editableConfig.config = editableConfig.config ?? {
      entityType: this.entityType(),
    };

    // cleanup note details config, which should not have an entity instance assigned
    if (
      editableConfig.config.entity &&
      editableConfig.component === "NoteDetails"
    ) {
      delete editableConfig.config.entity;
    }
    return editableConfig;
  }

  cancel() {
    for (const entityType of [
      this.entityConstructor(),
      ...this.modifiedRelatedEntities,
    ]) {
      entityType.schema = new Map(this.originalSchemas.get(entityType));
    }
    this.location.back();
  }

  async save() {
    if (
      this.generalSettingsComponent &&
      !this.generalSettingsComponent.isFormValid()
    ) {
      return;
    }

    // Save the main entity configuration along with all related entities in a single transaction
    const result = await this.adminEntityService.setAndSaveEntityConfig(
      this.entityConstructor(),
      this.configEntitySettings(),
      this.configListView(),
      this.configDetailsView(),
      Array.from(this.modifiedRelatedEntities),
    );

    this.entityActionsService.showSnackbarConfirmationWithUndo(
      $localize`:Save config confirmation message:Configuration updated`,
      [result.previous],
    );

    this.location.back();
  }

  /**
   * Register a related entity as modified, so its schema will be saved when the main Save button is clicked (and restored on cancel).
   * Child components call this through their outputs, dialogs through `AdminEntityService.relatedEntityModified`.
   */
  registerRelatedEntityForSave(entityConstructor: EntityConstructor): void {
    this.modifiedRelatedEntities.add(entityConstructor);
  }
}
