/*
 *     This file is part of ndb-core.
 *
 *     ndb-core is free software: you can redistribute it and/or modify
 *     it under the terms of the GNU General Public License as published by
 *     the Free Software Foundation, either version 3 of the License, or
 *     (at your option) any later version.
 *
 *     ndb-core is distributed in the hope that it will be useful,
 *     but WITHOUT ANY WARRANTY; without even the implied warranty of
 *     MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 *     GNU General Public License for more details.
 *
 *     You should have received a copy of the GNU General Public License
 *     along with ndb-core.  If not, see <http://www.gnu.org/licenses/>.
 */

import { DefaultDatatype } from "../../entity/default-datatype/default.datatype";
import { Injectable } from "@angular/core";
import { Entity, EntityConstructor } from "../../entity/model/entity";
import { EntitySchemaField } from "../../entity/schema/entity-schema-field";
import moment from "moment";
import { Logging } from "../../logging/logging.service";

/**
 * Datatype for the EntitySchemaService transforming values to Date instances.
 *
 * This type is automatically used if you annotate a class's property that has the TypeScript type "Date"
 * ensuring that even if values in the database might be some kind of date string they will be cast to Date instances.
 *
 * For example:
 *
 * `@DatabaseField() myDate: Date; // will be a valid Date even if the database previously had "2020-01-15" as string`
 */
@Injectable()
export class DateDatatype<DBFormat = string> extends DefaultDatatype<
  Date,
  DBFormat
> {
  static override dataType = "date";
  static override readonly storedFormat = "serialized";

  override defaultSortDirection = "desc" as const;

  // currently not shown to users in Admin UI, as this is not supported well with timezones and UI
  // static override label: string = $localize`:datatype-label:date (with time)`;

  /** @override Detects the first `date` or `date-only` field in the entity schema. */
  static override detectFieldInEntity(
    entityOrType: Entity | EntityConstructor,
  ): string | undefined {
    return DefaultDatatype.detectFieldInEntity(entityOrType, [
      DateDatatype.dataType,
      "date-only",
    ]);
  }

  /** Detect all `date` or `date-only` fields in the entity schema. */
  static override detectAllFieldsInEntity(
    entityOrType: Entity | EntityConstructor,
  ): { fieldId: string; schemaField: EntitySchemaField }[] {
    return DefaultDatatype.detectAllFieldsInEntity(entityOrType, [
      DateDatatype.dataType,
      "date-only",
    ]);
  }

  override viewComponent = "DisplayDate";
  override editComponent = "EditDate";

  /** a date is a UTC timestamp, so the day becomes its first or last moment in local time */
  override toStoredDayBound(day: string, atEndOfDay: boolean): string {
    if (atEndOfDay) {
      return moment(day).endOf("day").toISOString();
    }
    // a date stored without time ("YYYY-MM-DD") counts as midnight UTC but sorts right before that timestamp,
    // so where the day starts at midnight UTC, only the day itself as bound treats it like in memory
    const startOfDay = moment(day).startOf("day").toISOString();
    return startOfDay === `${day}T00:00:00.000Z` ? day : startOfDay;
  }

  /** a date is a timestamp, so a day becomes its start in local time, like the matching compares it */
  override toStoredDay(day: string): string {
    return moment(day).toISOString();
  }

  override transformToDatabaseFormat(value: Date) {
    return value as any;
  }

  override transformToObjectFormat(
    value,
    schemaField: EntitySchemaField,
    parent: any,
  ) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      Logging.debug(
        `failed to convert data '${value}' to Date object for ${parent?._id}`,
      );
      return undefined;
    }
    return date;
  }

  override importConfigComponent = "DateImportConfig";
  override importConfigDialog = "DateImportDialog";

  override async importMapFunction(
    val: any,
    schemaField?: EntitySchemaField | undefined,
    additional?: any,
  ) {
    const date = moment(val, additional, true);
    if (date.isValid()) {
      return date.toDate();
    } else {
      return undefined;
    }
  }

  override async anonymize(value: Date): Promise<Date> {
    // normalize to 01.06. of the year, which has less statistical distortion than 01.01.
    // (roughly half the dates before anonymization will be earlier and half will be later)
    return new Date(value.getFullYear(), 6, 1);
  }
}
