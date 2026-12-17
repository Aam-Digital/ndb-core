import { Component, DestroyRef, inject, input, OnInit } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { FormControl, ReactiveFormsModule } from "@angular/forms";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatTooltipModule } from "@angular/material/tooltip";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { DynamicComponent } from "#src/app/core/config/dynamic-components/dynamic-component.decorator";
import { AdditionalConfigComponent } from "#src/app/core/admin/admin-entity-details/admin-entity-field/configure-field-additional/additional-config";
import { EntityTypeSelectComponent } from "#src/app/core/entity/entity-type-select/entity-type-select.component";
import { EntityRegistry } from "#src/app/core/entity/database-entity.decorator";
import { asArray } from "#src/app/utils/asArray";

/** the `additional` of an attendance field: the config of its embedded fields */
interface AttendanceAdditional {
  participant?: {
    dataType?: string;
    additional?: string | string[];
    validators?: Record<string, unknown>;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

/**
 * Settings of an "attendance" field: which types of records can be added as participants.
 *
 * They are one part of the field's `additional`, which holds the config of all its embedded
 * fields, so the rest of that config is kept as it is (it can only be written in the JSON config).
 */
@DynamicComponent("AttendanceAdditionalConfig")
@Component({
  selector: "app-attendance-additional-config",
  imports: [
    ReactiveFormsModule,
    MatFormFieldModule,
    MatTooltipModule,
    FontAwesomeModule,
    EntityTypeSelectComponent,
  ],
  template: `
    <mat-form-field>
      <mat-label>
        <span i18n> Type Details (participant record types)</span>
        <fa-icon
          icon="question-circle"
          matTooltip="Select which types of records can be added as participants for attendance tracking."
          i18n-matTooltip
        ></fa-icon>
      </mat-label>
      <app-entity-type-select
        [formControl]="participantTypes"
        [multi]="true"
      ></app-entity-type-select>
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
export class AttendanceAdditionalConfigComponent
  implements AdditionalConfigComponent<AttendanceAdditional>, OnInit
{
  private readonly entityRegistry = inject(EntityRegistry);
  private readonly destroyRef = inject(DestroyRef);

  readonly formControl = input.required<FormControl<AttendanceAdditional>>();

  /** the participant types, which are only one part of the whole `additional` */
  readonly participantTypes = new FormControl<string[]>([]);

  ngOnInit() {
    const configured = asArray(
      this.formControl().value?.participant?.additional ?? [],
    );
    // a record type that no longer exists cannot be a participant, so it is dropped
    const types = configured.filter((type) =>
      this.entityRegistry.isUserFacing(type),
    );

    // only when one was dropped, to not touch `additional` (and what is derived from it) for nothing
    if (types.length > 0 && types.length < configured.length) {
      this.formControl().setValue(this.withParticipantTypes(types));
    }
    // not emitted: `additional` already holds these types, with the rest of its config
    this.participantTypes.setValue(types, { emitEvent: false });

    this.participantTypes.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((selected) =>
        this.formControl().setValue(this.withParticipantTypes(selected)),
      );
  }

  /**
   * The field's `additional` with the given participant types,
   * keeping the other config of its embedded fields.
   */
  private withParticipantTypes(types: string[]): AttendanceAdditional | null {
    if (!types || types.length === 0) {
      return null;
    }

    const previous = this.formControl().value;
    const base =
      typeof previous === "object" && !Array.isArray(previous)
        ? previous
        : undefined;
    const { validators, ...participant } = base?.participant ?? {};
    const { selectionCondition, ...otherValidators } = validators ?? {};
    const sameTypes =
      JSON.stringify(asArray(participant.additional ?? [])) ===
      JSON.stringify(types);
    const keptValidators = {
      ...otherValidators,
      // a selection filter refers to fields of the previous participant types
      ...(sameTypes && selectionCondition ? { selectionCondition } : {}),
    };

    return {
      ...base,
      participant: {
        ...participant,
        dataType: "entity",
        additional: types,
        ...(Object.keys(keptValidators).length > 0
          ? { validators: keptValidators }
          : {}),
      },
    };
  }
}
