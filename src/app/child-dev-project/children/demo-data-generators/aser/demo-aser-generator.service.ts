import { DemoEntityStore } from "#src/app/core/demo-data/generic/demo-entity-store";
import { GenericDemoDataEngine } from "#src/app/core/demo-data/generic/generic-demo-data-engine";
import { admissionDateOf } from "#src/app/core/demo-data/participant-dates";
import { DemoDataGenerator } from "../../../../core/demo-data/demo-data-generator";
import { inject, Injectable } from "@angular/core";
import { faker } from "../../../../core/demo-data/faker";
import { mathLevels, readingLevels } from "./skill-levels";
import { WarningLevel } from "../../../warning-level";
import { Entity } from "../../../../core/entity/model/entity";
import { createEntityOfType } from "../../../../core/demo-data/create-entity-of-type";
import { ConfigurableEnumValue } from "app/core/basic-datatypes/configurable-enum/configurable-enum.types";

/**
 * Generate ASER results every 12 months for each Child until passing.
 * Builds upon the generated demo Child entities.
 */
@Injectable()
export class DemoAserGeneratorService extends DemoDataGenerator<Entity> {
  private readonly demoEntities = inject(DemoEntityStore);
  private readonly engine = inject(GenericDemoDataEngine);

  override requiredEntityTypes = ["Aser", "Child"];
  protected override createdEntityTypes = ["Aser"];

  /**
   * This function returns a provider object to be used in an Angular Module configuration:
   *   `providers: [DemoAserGeneratorService.provider()]`
   */
  static provider() {
    return [
      { provide: DemoAserGeneratorService, useClass: DemoAserGeneratorService },
    ];
  }

  public generateEntities(): Entity[] {
    const data = [];

    for (const child of this.demoEntities.get("Child")) {
      data.push(...this.generateAserResultsForChild(child));
    }

    return data;
  }

  private generateAserResultsForChild(child: Entity): Entity[] {
    const data = [];

    let date = new Date(admissionDateOf(child).getTime());
    let previousResult = createEntityOfType("Aser");
    // only some use cases record a mother tongue, and only some have a field for it
    const motherTongue = child["motherTongue"];
    const firstLanguage =
      typeof motherTongue === "string" ? motherTongue.toLowerCase() : undefined;
    do {
      const aserResult = createEntityOfType("Aser");
      aserResult.child = child.getId();
      aserResult.date = date;
      aserResult.math = this.selectNextSkillLevel(
        mathLevels.slice(1),
        previousResult.math,
      );
      aserResult.english = this.selectNextSkillLevel(
        readingLevels.slice(1),
        previousResult.english,
      );
      if (firstLanguage && aserResult.getSchema().has(firstLanguage)) {
        aserResult[firstLanguage] = this.selectNextSkillLevel(
          readingLevels.slice(1),
          previousResult[firstLanguage],
        );
      }

      // whatever else this use case configured on the type
      this.engine.fillRemainingFields(aserResult, aserResult.getType());
      data.push(aserResult);

      date = new Date(date.getFullYear() + 1, 2, 1);
      previousResult = aserResult;
    } while (
      date < faker.getEarlierDateOrToday(child["dropoutDate"]) &&
      previousResult.getWarningLevel() !== WarningLevel.OK
    );

    return data;
  }

  /**
   * Randomly select the next Aser level for a skill based on the previous result.
   * @param skillRange The array of skill levels for the desired subject (mathLevels or readingLevels)
   * @param previousSkillLevel The string indicating the level from the previous test for this subject
   */
  private selectNextSkillLevel<T extends ConfigurableEnumValue>(
    skillRange: T[],
    previousSkillLevel: T,
  ): T {
    const previousSkillLevelIndex = skillRange.indexOf(previousSkillLevel);

    let nextSkillLevelIndex;
    const random = faker.number.int(100);
    if (random < 20) {
      nextSkillLevelIndex = previousSkillLevelIndex;
    } else if (random < 90) {
      nextSkillLevelIndex = previousSkillLevelIndex + 1;
    } else {
      nextSkillLevelIndex = previousSkillLevelIndex + 2;
    }

    return skillRange[this.trimToValidIndex(nextSkillLevelIndex, skillRange)];
  }

  /**
   * Convert the given number to a valid index of the array by capping it to a range of [0, array.lenght -1]
   * @param index
   * @param array
   */
  private trimToValidIndex(index: number, array: any[]) {
    if (index < 0) {
      return 0;
    }
    return Math.min(index, array.length - 1);
  }
}
