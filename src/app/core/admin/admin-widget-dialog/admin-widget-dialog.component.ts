import {
  Component,
  computed,
  inject,
  ChangeDetectionStrategy,
  resource,
  signal,
  Signal,
} from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { map } from "rxjs/operators";
import {
  MAT_DIALOG_DATA,
  MatDialogRef,
  MatDialogModule,
} from "@angular/material/dialog";
import { MatButtonModule } from "@angular/material/button";
import { DynamicComponentConfig } from "../../config/dynamic-components/dynamic-component-config.interface";
import { DynamicComponentDirective } from "../../config/dynamic-components/dynamic-component.directive";
import { FormControl, FormsModule } from "@angular/forms";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatSelectModule } from "@angular/material/select";
import {
  MatExpansionPanel,
  MatExpansionPanelHeader,
  MatExpansionPanelTitle,
} from "@angular/material/expansion";
import { TranslatableText } from "../../config/multi-lingual-config";
import { TranslatableTextInputComponent } from "../../config/translatable-text-input/translatable-text-input.component";
import { resolveLocaleText } from "../../language/active-locale";
import { HintBoxComponent } from "../../common-components/hint-box/hint-box.component";
import { Logging } from "../../logging/logging.service";
import {
  LoadedRoles,
  RolePermissionsService,
} from "../admin-role-permissions/role-permissions.service";
import { RolesIncompleteHintComponent } from "../admin-role-permissions/roles-incomplete-hint/roles-incomplete-hint.component";

export interface AdminWidgetDialogData {
  widgetConfig: DynamicComponentConfig;
  settingsComponent: string;
  title: string;
}

/**
 * Generic dashboard widget editing dialog
 * that also displays a custom component for the specific widget type.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: "app-admin-widget-dialog",
  standalone: true,
  imports: [
    MatDialogModule,
    MatButtonModule,
    MatFormFieldModule,
    MatSelectModule,
    FormsModule,
    HintBoxComponent,
    RolesIncompleteHintComponent,
    DynamicComponentDirective,
    MatExpansionPanel,
    MatExpansionPanelHeader,
    MatExpansionPanelTitle,
    TranslatableTextInputComponent,
  ],
  templateUrl: "./admin-widget-dialog.component.html",
  styleUrls: ["./admin-widget-dialog.component.scss"],
})
export class AdminWidgetDialogComponent {
  settingsComponentConfig: DynamicComponentConfig;
  widgetConfigForm: FormControl;
  /** tracked as a signal, because the settings component may change validity after this view was checked */
  widgetConfigInvalid: Signal<boolean>;

  /** raw values, so that translations into other languages are kept on save */
  commonConfig: {
    subtitle?: TranslatableText;
    explanation?: TranslatableText;
  } = {};

  private readonly rolePermissions = inject(RolePermissionsService);

  dialogRef = inject(MatDialogRef<AdminWidgetDialogComponent>);
  data = inject(MAT_DIALOG_DATA) as AdminWidgetDialogData;

  /** user roles the widget is restricted to; empty = not restricted by role */
  readonly permittedUserRoles = signal<string[]>(
    this.data.widgetConfig.permittedUserRoles ?? [],
  );

  /** open the visibility section right away if the widget is already restricted */
  readonly visibilityInitiallyExpanded = this.permittedUserRoles().length > 0;

  private readonly loadedRoles = resource({
    loader: async (): Promise<LoadedRoles | undefined> => {
      try {
        return await this.rolePermissions.loadRoles();
      } catch (err) {
        Logging.error("Could not load user roles for dashboard widget", err);
        return undefined;
      }
    },
  });

  /**
   * All roles to choose from. Roles that are already configured stay listed,
   * even if the list of roles could not be loaded or no longer contains them,
   * so that the admin can see and remove them.
   * Each role is listed once, even if the config contains it twice.
   */
  readonly roleOptions = computed(() => {
    // value() throws while the resource is in an error state
    const loaded = this.loadedRoles.hasValue()
      ? (this.loadedRoles.value()?.roles ?? [])
      : [];
    const options = loaded
      .filter((role) => !role.isVirtual)
      .map((role) => role.name);
    return [...new Set([...options, ...this.permittedUserRoles()])];
  });
  readonly rolesLoadFailed = computed(
    () => this.loadedRoles.status() === "resolved" && !this.loadedRoles.value(),
  );
  /** the roles of the user account server are missing from the options */
  readonly rolesIncomplete = computed(
    () =>
      this.loadedRoles.hasValue() &&
      !!this.loadedRoles.value()?.authServerUnavailable,
  );

  constructor() {
    this.commonConfig.subtitle = this.data.widgetConfig.config?.subtitle;
    this.commonConfig.explanation = this.data.widgetConfig.config?.explanation;

    this.widgetConfigForm = new FormControl(this.data.widgetConfig.config);
    this.widgetConfigInvalid = toSignal(
      this.widgetConfigForm.statusChanges.pipe(
        map((status) => status === "INVALID"),
      ),
      { initialValue: this.widgetConfigForm.invalid },
    );
    this.settingsComponentConfig = {
      component: this.data.settingsComponent,
      config: {
        formControl: this.widgetConfigForm,
      },
    };
  }

  prettifyTitle(componentName: string): string {
    return componentName.replace(/([a-z])([A-Z])/g, "$1 $2");
  }

  onSave() {
    if (this.widgetConfigForm.invalid) {
      return;
    }
    const config: Record<string, unknown> = {
      ...(this.widgetConfigForm.value ?? {}),
    };

    for (const key of ["subtitle", "explanation"] as const) {
      if (hasText(this.commonConfig[key])) {
        config[key] = this.commonConfig[key];
      } else {
        delete config[key];
      }
    }

    const updatedConfig: DynamicComponentConfig = {
      ...this.data.widgetConfig,
      config,
    };
    if (this.permittedUserRoles().length > 0) {
      updatedConfig.permittedUserRoles = this.permittedUserRoles();
    } else {
      delete updatedConfig.permittedUserRoles;
    }
    this.dialogRef.close(updatedConfig);
  }

  onCancel() {
    this.dialogRef.close();
  }
}

/** whether a plain or multi-lingual text has any non-blank text in some language */
function hasText(value: TranslatableText | undefined): boolean {
  const text = resolveLocaleText(value);
  return typeof text === "string" && text.trim().length > 0;
}
