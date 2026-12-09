import { Entity } from "../../entity/model/entity";
import { FilterSelectionOption, SelectableFilter } from "./filters";
import { referenceIdCondition } from "../../entity/default-datatype/default.datatype";

export class EntityFilter<T extends Entity> extends SelectableFilter<T> {
  /**
   * @param filterEntities the records to offer, by their name
   * @param unknownIds further linked ids to offer, by the id itself, as no record is loaded for them
   */
  constructor(
    name: string,
    label: string,
    filterEntities: Entity[],
    unknownIds: string[] = [],
  ) {
    const options: FilterSelectionOption<T>[] = [
      ...filterEntities.map((e) => ({ id: e.getId(), label: e.toString() })),
      ...unknownIds.map((id) => ({ id, label: id })),
    ]
      .sort((a, b) => a.label.localeCompare(b.label))
      .map(({ id, label }) => ({
        key: id,
        label,
        filter: referenceIdCondition(name, [id]),
      }));
    super(name, options, label);
  }
}
