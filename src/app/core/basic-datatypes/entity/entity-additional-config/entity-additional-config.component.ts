import { Component, inject, input, OnInit, signal } from "@angular/core";
import { FormControl, ReactiveFormsModule } from "@angular/forms";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatTooltipModule } from "@angular/material/tooltip";
import {
  MatSlideToggleModule,
  MatSlideToggleChange,
} from "@angular/material/slide-toggle";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { DynamicComponent } from "#src/app/core/config/dynamic-components/dynamic-component.decorator";
import { AdditionalConfigComponent } from "#src/app/core/admin/admin-entity-details/admin-entity-field/configure-field-additional/additional-config";
import { EntityTypeSelectComponent } from "#src/app/core/entity/entity-type-select/entity-type-select.component";
import { EntityRegistry } from "#src/app/core/entity/database-entity.decorator";
import { ConfirmationDialogService } from "#src/app/core/common-components/confirmation-dialog/confirmation-dialog.service";
import { YesNoButtons } from "#src/app/core/common-components/confirmation-dialog/confirmation-dialog/confirmation-dialog.component";
import { Logging } from "#src/app/core/logging/logging.service";

/** the record type(s) a link field offers, as held in its `additional` */
type LinkTarget = string | string[];

/**
 * Settings of an "entity" field: which type of records users can select and link to with it,
 * held in the field's `additional`.
 *
 * One record type is the normal case (`additional` is its id). An "advanced mode" offers
 * several types to mix in the same dropdown, and stores them as a list.
 */
@DynamicComponent("EntityAdditionalConfig")
@Component({
  selector: "app-entity-additional-config",
  imports: [
    ReactiveFormsModule,
    MatFormFieldModule,
    MatTooltipModule,
    MatSlideToggleModule,
    FontAwesomeModule,
    EntityTypeSelectComponent,
  ],
  template: `
    <mat-form-field>
      <mat-label>
        <span i18n> Type Details (target record type)</span>
        <fa-icon
          icon="question-circle"
          matTooltip="Select from which type of records the user can select and link to with this field."
          i18n-matTooltip
        ></fa-icon>
      </mat-label>
      <app-entity-type-select
        [formControl]="formControl()"
        [multi]="multiSelect()"
      ></app-entity-type-select>

      <mat-hint>
        <mat-slide-toggle
          [checked]="multiSelect()"
          [disabled]="formControl().disabled"
          (change)="setMultiSelect($event)"
          matTooltip="Check this to allow more than one record *type* to choose from. For example, configuring this field so that users can select either Participants or Organizations from the same dropdown list."
          i18n-matTooltip
          i18n
        >
          Advanced mode (mix multiple target record types)
        </mat-slide-toggle>
      </mat-hint>
    </mat-form-field>
  `,

  styles: `
    :host {
      display: block;
    }

    mat-form-field {
      width: 100%;
      max-width: 864px;
    }
  `,
})
export class EntityAdditionalConfigComponent
  implements AdditionalConfigComponent<LinkTarget>, OnInit
{
  private readonly entityRegistry = inject(EntityRegistry);
  private readonly confirmationDialog = inject(ConfirmationDialogService);

  readonly formControl = input.required<FormControl<LinkTarget | null>>();

  /** whether several record types can be mixed, which stores them as a list */
  protected readonly multiSelect = signal(false);

  ngOnInit() {
    const configured = this.formControl().value;

    this.multiSelect.set(Array.isArray(configured));

    // a record type that no longer exists cannot be offered, so it is dropped -
    // only then, to not touch `additional` (and what is derived from it) for nothing
    if (Array.isArray(configured)) {
      const known = configured.filter((type) =>
        this.entityRegistry.isUserFacing(type),
      );
      if (known.length < configured.length) {
        this.formControl().setValue(known);
      }
    } else if (configured && !this.entityRegistry.isUserFacing(configured)) {
      this.formControl().setValue(null);
    }
  }

  protected setMultiSelect(change: MatSlideToggleChange) {
    this.switchSelectionMode(change).catch((error) =>
      Logging.error(
        "Failed to switch the selection mode of a link field",
        error,
      ),
    );
  }

  private async switchSelectionMode(change: MatSlideToggleChange) {
    if (this.multiSelect() === change.checked) {
      return;
    }
    const configured = this.formControl().value;

    if (change.checked) {
      this.multiSelect.set(true);
      this.formControl().setValue(configured ? [configured as string] : []);
      return;
    }

    // switching back to one record type keeps it, but several of them cannot be kept
    if (!Array.isArray(configured) || configured.length <= 1) {
      this.multiSelect.set(false);
      this.formControl().setValue(
        Array.isArray(configured) ? (configured[0] ?? null) : null,
      );
      return;
    }

    const confirmed = await this.confirmationDialog.getConfirmation(
      $localize`:Entity field config switch mode title:Switch to single selection?`,
      $localize`:Entity field config switch mode body:You selected multiple target record types. Switching to single selection will clear this selection. Continue?`,
      YesNoButtons,
    );

    if (confirmed) {
      this.multiSelect.set(false);
      this.formControl().setValue(null);
    } else {
      // cancelled: the toggle has moved itself already, so put it back
      change.source.checked = true;
    }
  }
}
