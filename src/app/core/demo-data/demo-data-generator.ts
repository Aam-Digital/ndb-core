import { Entity } from "../entity/model/entity";
import { EntityRegistry } from "../entity/database-entity.decorator";
import { Logging } from "../logging/logging.service";
import { inject, Injectable } from "@angular/core";

/**
 * Abstract base class for demo data generator backup.
 *
 * For usage refer to the How-To Guides:
 * - [How to Generate Demo Data]{@link /additional-documentation/how-to-guides/generate-demo-data.html}
 */
@Injectable()
export abstract class DemoDataGenerator<T extends Entity> {
  /** internally used array of the generated entities */
  protected _entities: T[];

  /**
   * Override this property to specify the entity types that are required for this generator.
   * If some of the required entity types are not available, the generator will not run.
   * @protected
   */
  protected requiredEntityTypes: string[] = [];

  protected readonly entityRegistry = inject(EntityRegistry);

  /**
   * Entity types this generator creates itself, where that is not simply every type it
   * requires - a generator that builds upon another type requires it without creating it.
   */
  protected createdEntityTypes?: string[];

  /**
   * Entity types the generic engine leaves to this generator.
   * A generator that cannot run owns nothing, so the engine fills those types generically -
   * an override that computes its types has to keep that canGenerate check.
   */
  get ownedEntityTypes(): string[] {
    if (!this.canGenerate) {
      return [];
    }
    return this.createdEntityTypes ?? this.requiredEntityTypes;
  }

  /** whether the use case has every type this generator builds upon */
  protected get canGenerate(): boolean {
    return this.requiredEntityTypes.every((e) => this.entityRegistry.has(e));
  }

  /**
   * generated demo entities
   */
  get entities() {
    if (!this.canGenerate) {
      Logging.debug(
        "Skipping demo data generation because required entity types are not configured",
        this.requiredEntityTypes,
      );
      return [];
    }

    if (!this._entities) {
      this._entities = this.generateEntities();
    }
    return this._entities;
  }

  /**
   * Generate new demo entities.
   */
  protected abstract generateEntities(): T[];

  /**
   * Remove all previously generated entities.
   */
  reset() {
    delete this._entities;
  }
}
