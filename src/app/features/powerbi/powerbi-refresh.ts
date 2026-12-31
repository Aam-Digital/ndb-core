import { DatabaseEntity } from "#src/app/core/entity/database-entity.decorator";
import { DatabaseField } from "#src/app/core/entity/database-field.decorator";
import { Entity } from "#src/app/core/entity/model/entity";

/**
 * The permission anchor of one Power BI dashboard (key = the id part after `PowerBiRefresh:`).
 *
 * The backend writes one record per configured dashboard when the Power BI settings are saved.
 * Users with the `read` permission on it see the dashboard and its update status,
 * users with the `update` permission can start an update of its data.
 */
@DatabaseEntity("PowerBiRefresh")
export class PowerBiRefresh extends Entity {
  static override label = $localize`Power BI Dashboard`;
  static override labelPlural = $localize`Power BI Dashboards`;
  static override toStringAttributes = ["name"];
  static override isInternalEntity = true;

  @DatabaseField({ label: $localize`Name` })
  name: string;
}
