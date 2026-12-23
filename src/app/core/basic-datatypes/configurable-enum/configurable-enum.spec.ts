import {
  ConfigurableEnum,
  InvalidEnumOptionException,
} from "./configurable-enum";
import {
  ConfigurableEnumValue,
  normalizeEnumAdditional,
} from "./configurable-enum.types";

describe("ConfigurableEnum", () => {
  let sampleValues: ConfigurableEnumValue[];
  let testEnum: ConfigurableEnum;

  beforeEach(async () => {
    sampleValues = [
      { id: "1", label: "one" },
      { id: "2", label: "two" },
    ];
    testEnum = new ConfigurableEnum("test-enum");
    testEnum.values = JSON.parse(JSON.stringify(sampleValues));
  });

  it("should add option from value object", () => {
    const newOption: ConfigurableEnumValue = {
      id: "3",
      label: "three",
      color: "red",
    };
    const returnedOption = testEnum.addOption(newOption);
    expect(returnedOption).toEqual(newOption);
    expect(testEnum.values).toContain(newOption);
    expect(testEnum.values.length).toBe(sampleValues.length + 1);
  });

  it("should add option from string", () => {
    const newOption: string = "three";
    const returnedOption = testEnum.addOption(newOption);
    expect(returnedOption.label).toEqual(newOption);
    expect(testEnum.values).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "three", label: "three" }),
      ]),
    );
    expect(testEnum.values.length).toBe(sampleValues.length + 1);
  });

  it("should generate a normalized id without special characters", () => {
    const newOption: string = "Some Option (with) special! chars";
    const returnedOption = testEnum.addOption(newOption);
    expect(returnedOption.label).toEqual(newOption);
    expect(returnedOption.id).toEqual("someOptionWithSpecialChars");
  });

  it("should throw for option consisting only of special characters", () => {
    expect(() => testEnum.addOption("!@#$%")).toThrowError(
      InvalidEnumOptionException,
    );
    expect(testEnum.values).toEqual(sampleValues);
  });

  it("should not add option for empty values", () => {
    testEnum.addOption("");
    testEnum.addOption(undefined);
    expect(testEnum.values).toEqual(sampleValues);
  });

  it("should not add option for duplicate label", () => {
    expect(() => testEnum.addOption(sampleValues[0].label)).toThrowError();
    expect(testEnum.values).toEqual(sampleValues);
  });

  it("should adapt generated id if duplicate", () => {
    const newOption: string = "1"; // already exists as id in sampleValues (but with different label)
    const returnedOption = testEnum.addOption(newOption);

    expect(returnedOption.label).toEqual(newOption);
    expect(returnedOption.id).toEqual("1_");
    expect(testEnum.values).toContain(returnedOption);
    expect(testEnum.values.length).toBe(sampleValues.length + 1);
  });
});

describe("normalizeEnumAdditional", () => {
  it.each([
    [undefined, undefined],
    [null, undefined],
    ["", undefined],
    ["status-options", { enumId: "status-options" }],
    [
      { enumId: "status-options", displayFullLengthOptionLabel: true },
      { enumId: "status-options", displayFullLengthOptionLabel: true },
    ],
  ])(
    "reads the settings of a dropdown field configured as %j",
    (additional, expected) => {
      expect(normalizeEnumAdditional(additional)).toEqual(expected);
    },
  );
});
