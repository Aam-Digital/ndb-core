import { describe, expect, it } from "vitest";
import { applyConfigMigrations } from "./config-migrations";

describe("applyConfigMigrations", () => {
  it("leaves a document with no legacy data unchanged", () => {
    const doc = { "entity:X": { label: "X", attributes: {} } };
    expect(applyConfigMigrations(doc)).toEqual(doc);
  });

  describe("migrateDashboardDefaultEntityType", () => {
    it.each([
      ["ChildrenCountDashboard", undefined, { entityType: "Child" }],
      ["EntityCountDashboard", {}, { entityType: "Child" }],
      [
        "NotesDashboard",
        { sinceDays: 28 },
        { sinceDays: 28, entityType: "Child" },
      ],
      [
        "EntityCountDashboard",
        { entityType: "School" },
        { entityType: "School" },
      ],
      ["NotesDashboard", { entityType: "School" }, { entityType: "School" }],
    ])(
      "sets the previously implicit Child entity of a %s widget unless one is configured (%j)",
      (component, config, expectedConfig) => {
        const old = { "view:": { component, config } };
        expect(applyConfigMigrations(old)).toEqual({
          "view:": { component, config: expectedConfig },
        });
      },
    );
  });

  describe("migrateEnumDisplayFullLengthOptionLabel", () => {
    it.each([
      [
        { additional: "status-options", displayFullLengthOptionLabel: true },
        {
          additional: {
            enumId: "status-options",
            displayFullLengthOptionLabel: true,
          },
        },
      ],
      [
        {
          additional: { enumId: "status-options" },
          displayFullLengthOptionLabel: true,
        },
        {
          additional: {
            enumId: "status-options",
            displayFullLengthOptionLabel: true,
          },
        },
      ],
      [
        { additional: "status-options", displayFullLengthOptionLabel: false },
        {
          additional: {
            enumId: "status-options",
            displayFullLengthOptionLabel: false,
          },
        },
      ],
    ])(
      "moves the display setting of a dropdown field into its options config (%j)",
      (field, expected) => {
        expect(
          applyConfigMigrations({
            "entity:X": { attributes: { status: field } },
          }),
        ).toEqual({ "entity:X": { attributes: { status: expected } } });
      },
    );

    it("keeps the setting on a field override that does not name the options set", () => {
      // an `additional` written here would replace the one of the field it overrides
      const view = {
        "view:x": {
          columns: [{ id: "status", displayFullLengthOptionLabel: true }],
        },
      };

      expect(applyConfigMigrations(view)).toEqual(view);
    });
  });
});
