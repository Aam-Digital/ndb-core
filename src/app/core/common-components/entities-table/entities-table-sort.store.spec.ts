import { DateDatatype } from "../../basic-datatypes/date/date.datatype";
import { EntityDatatype } from "../../basic-datatypes/entity/entity.datatype";
import { DefaultDatatype } from "../../entity/default-datatype/default.datatype";
import { toFormFieldConfig } from "../entity-form/FormConfig";
import {
  applySortingRules,
  inferDefaultSort,
} from "./entities-table-sort.store";

describe("applySortingRules", () => {
  it("marks non-sortable field types", () => {
    const columns = applySortingRules(
      [
        toFormFieldConfig({
          id: "children",
          dataType: EntityDatatype.dataType,
        }),
        toFormFieldConfig({ id: "tags", isArray: true, dataType: "string" }),
        toFormFieldConfig({
          id: "age",
          viewComponent: "DisplayAge",
          dataType: "number",
        }),
      ],
      () => new DefaultDatatype(),
    );

    expect(columns.find((c) => c.id === "children")?.noSorting).toBe(true);
    expect(columns.find((c) => c.id === "tags")?.noSorting).toBe(true);
    expect(columns.find((c) => c.id === "age")?.noSorting).toBe(undefined);
  });

  it("allows array sorting when the datatype provides custom sort logic", () => {
    const customSortDatatype = new DefaultDatatype();
    customSortDatatype.sortValue = (values: unknown[]) => values.length;

    const [column] = applySortingRules(
      [toFormFieldConfig({ id: "tags", isArray: true, dataType: "custom" })],
      () => customSortDatatype,
    );

    expect(column.noSorting).toBeUndefined();
  });
});

describe("inferDefaultSort", () => {
  it("infers default sort from first sortable column", () => {
    const columns = applySortingRules(
      [
        toFormFieldConfig({
          id: "children",
          dataType: EntityDatatype.dataType,
        }),
        toFormFieldConfig({ id: "name", dataType: "string" }),
      ],
      () => new DefaultDatatype(),
    );
    const sort = inferDefaultSort(
      ["children", "name"],
      columns,
      () => undefined,
    );
    expect(sort).toEqual({ active: "name", direction: "asc" });
  });

  it.each([
    ["date", new DateDatatype()],
    [
      "another datatype that sorts descending",
      Object.assign(new DefaultDatatype(), { defaultSortDirection: "desc" }),
    ],
  ])(
    "uses descending default sort for %s columns",
    (_description, datatype) => {
      const columns = [toFormFieldConfig({ id: "created" })];
      const sort = inferDefaultSort(["created"], columns, () => datatype);
      expect(sort).toEqual({ active: "created", direction: "desc" });
    },
  );
});
