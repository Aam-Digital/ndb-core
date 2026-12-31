import {
  AbstractControl,
  FormArray,
  FormControl,
  FormGroup,
  ValidationErrors,
  Validators,
} from "@angular/forms";
import { PowerBiDashboardSettings } from "../powerbi.service";

/** These have to match the validation of the backend. */
const DASHBOARD_KEY_PATTERN = /^[a-z0-9][a-z0-9-]{0,49}$/;
const ID_PATTERN = /^[A-Za-z0-9-]{1,64}$/;
export const POWERBI_MAX_DASHBOARDS = 100;
export const POWERBI_MAX_NAME_LENGTH = 100;

/** A control for an identifier of Power BI or Microsoft (tenant, client, workspace, dataset). */
export function idControl(value = "") {
  return new FormControl(value, {
    nonNullable: true,
    validators: [Validators.required, Validators.pattern(ID_PATTERN)],
  });
}

export function createDashboardGroup(dashboard?: PowerBiDashboardSettings) {
  return new FormGroup({
    key: new FormControl(dashboard?.key ?? "", {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.pattern(DASHBOARD_KEY_PATTERN),
        uniqueKey,
      ],
    }),
    name: new FormControl(dashboard?.name ?? "", {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.pattern(/\S/),
        Validators.maxLength(POWERBI_MAX_NAME_LENGTH),
      ],
    }),
    workspaceId: idControl(dashboard?.workspaceId),
    datasetId: idControl(dashboard?.datasetId),
  });
}

export type DashboardGroup = ReturnType<typeof createDashboardGroup>;

/**
 * The keys have to be unique (the backend rejects duplicates): the later one of two equal keys is invalid.
 * It depends on its siblings, so the dialog validates all keys again whenever the dashboards change.
 */
function uniqueKey(control: AbstractControl): ValidationErrors | null {
  const groups =
    (control.parent?.parent as FormArray<DashboardGroup> | null)?.controls ??
    [];
  const keys = groups.map((group) => group.controls.key.value);
  const index = groups.findIndex((group) => group.controls.key === control);
  return index >= 0 && keys.indexOf(keys[index]) !== index
    ? { duplicate: true }
    : null;
}
