import { Injectable, inject } from "@angular/core";
import { DatabaseRule } from "../permission-types";
import { PermissionEnforcerService } from "./permission-enforcer.service";
import { Entity, EntityConstructor } from "../../entity/model/entity";
import { EntityMapperService } from "../../entity/entity-mapper/entity-mapper.service";
import { LOCATION_TOKEN, LOCAL_STORAGE_TOKEN } from "../../../utils/di-tokens";
import { AnalyticsService } from "../../analytics/analytics.service";
import { EntityAbility } from "../ability/entity-ability";
import { EntityRegistry } from "../../entity/database-entity.decorator";
import { ConfigService } from "../../config/config.service";
import { firstValueFrom } from "rxjs";
import { SessionSubject } from "../../session/auth/session-info";
import { DatabaseResolverService } from "../../database/database-resolver.service";
import { Logging } from "../../logging/logging.service";

/**
 * Checks whether the relevant rules for the current user changed and reacts
 * accordingly. Used for session types with a local database (`synced`/`local`/
 * `mock`) - see {@link PermissionEnforcerService}.
 *
 * **`indexeddb` adapter (PouchDB 8+):**
 * Scans locally-cached entities of restricted types and purges any that the
 * current CASL rules deny reading. Immediately updates the UI without a page
 * reload. Also calls `resetSync()` so the next sync cycle can receive a
 * `lostPermissions` list from the replication proxy for any remaining docs
 * that haven't been synced yet.
 * Entities with a change that never reached the server are kept, because this
 * device has the only copy. The sync informs the user if the server refuses them.
 *
 * **Legacy `idb` adapter (PouchDB < 8, purge not supported):**
 * Falls back to the classic behaviour — if any inaccessible entity is found
 * locally, calls `destroyDatabases()` + `location.reload()` to force a clean
 * re-sync.
 */
@Injectable()
export class LocalPermissionEnforcerService extends PermissionEnforcerService {
  private readonly localStorage = inject(LOCAL_STORAGE_TOKEN);
  private readonly sessionInfo = inject(SessionSubject);
  private readonly ability = inject(EntityAbility);
  private readonly entityMapper = inject(EntityMapperService);
  private readonly dbResolver = inject(DatabaseResolverService);
  private readonly analyticsService = inject(AnalyticsService);
  private readonly entities = inject(EntityRegistry);
  private readonly location = inject<Location>(LOCATION_TOKEN);
  private readonly configService = inject(ConfigService);

  async enforcePermissionsOnLocalData(
    userRules: DatabaseRule[],
  ): Promise<void> {
    Logging.debug(
      "Checking for updated permissions [PermissionEnforcerService]",
    );

    const userRulesString = JSON.stringify(userRules);
    if (!this.sessionInfo.value || !this.userRulesChanged(userRulesString)) {
      return;
    }

    if (this.dbResolver.isIndexedDbAdapterSupported()) {
      // indexeddb adapter: purge inaccessible entities locally first (immediate UI update),
      // then reset sync so the server-side lostPermissions flow also runs.
      Logging.debug(
        "Detected changed permissions for user. Purging inaccessible entities and resetting sync ...",
      );
      this.analyticsService.eventTrack(
        "re-sync triggered due to changed permissions",
        { category: "Migration" },
      );
      const subjects = this.getSubjectsWithReadRestrictions(userRules);
      // First pass: purge immediately so the UI updates without waiting for sync.
      if (!(await this.purgeEntitiesWithoutPermissions(subjects))) {
        return;
      }
      // Sync so the server can also process access changes and provide lostPermissions.
      // NOTE: the sync may temporarily re-add entities that were purged above if the
      // concurrent push (user entity change) hasn't been processed by the server yet.
      if (!(await this.resetSync())) {
        return;
      }
      // Second pass: purge any entities that were re-synced before the server
      // processed the access change (handles push/pull race condition).
      if (!(await this.purgeEntitiesWithoutPermissions(subjects))) {
        return;
      }
    } else {
      // Legacy idb adapter: purge() not available — fall back to destroy + reload when needed.
      const subjects = this.getSubjectsWithReadRestrictions(userRules);
      if (await this.dbHasEntitiesWithoutPermissions(subjects)) {
        // deleting ALL local data (incl. possibly unsynced docs) - log for traceability of possible data loss
        Logging.warn(
          "Detected changed permissions for user. Destroying local db due to lost permissions ...",
        );
        this.analyticsService.eventTrack(
          "destroying local db due to lost permissions",
          { category: "Migration" },
        );
        await this.dbResolver.destroyDatabases();
        this.location.reload();
      } else {
        Logging.debug(
          "Detected changed permissions for user. Resetting sync ...",
        );
        if (!(await this.resetSync())) {
          return;
        }
      }
    }

    // update stored rules to check for future changes
    this.localStorage.setItem(this.getUserStorageKey(), userRulesString);
  }

  /**
   * Re-sync all data, so that the server can process the changed access, too.
   *
   * A failed sync is not logged again here: the database already reported it,
   * according to its cause (see `SyncedPouchDatabase.sync()`). Letting it
   * propagate instead reported it a second time, as an unhandled error without
   * any of that context, because the rules are applied in the background
   * where nobody awaits the result.
   *
   * @returns whether the sync succeeded. If not, the caller must not store the
   *   rules as enforced, so that the next check retries the enforcement.
   */
  private async resetSync(): Promise<boolean> {
    try {
      await this.dbResolver.resetSync();
      return true;
    } catch (err) {
      Logging.debug(
        "Re-sync for changed permissions failed, retrying with the next check",
        err,
      );
      return false;
    }
  }

  getLastEnforcedRules(): DatabaseRule[] | undefined {
    if (!this.sessionInfo.value) {
      return undefined;
    }

    const storedRules = this.localStorage.getItem(this.getUserStorageKey());
    if (!storedRules) {
      return undefined;
    }

    try {
      return JSON.parse(storedRules);
    } catch (err) {
      Logging.debug("Could not parse stored permission rules", err);
      return undefined;
    }
  }

  private userRulesChanged(newRules: string): boolean {
    const storedRules = this.localStorage.getItem(this.getUserStorageKey());
    return storedRules !== newRules;
  }

  private getUserStorageKey() {
    return `${this.sessionInfo.value.id}-${PermissionEnforcerService.LOCALSTORAGE_KEY}`;
  }

  private getSubjectsWithReadRestrictions(
    rules: DatabaseRule[],
  ): EntityConstructor[] {
    const subjects = new Set<string>(this.entities.keys());
    rules
      .filter((rule) => this.isReadRule(rule))
      .forEach((rule) => this.collectSubjectsFromRule(rule, subjects));

    return (
      [...subjects]
        .map((subj) => this.entities.get(subj))
        // TODO: there is some problem doing this for NotificationEvents (but those are not relevant for permissions anyway)
        .filter((subj) => !!subj && subj.DATABASE === Entity.DATABASE)
    );
  }

  private collectSubjectsFromRule(rule: DatabaseRule, subjects: Set<string>) {
    const relevantSubjects = this.getRelevantSubjects(rule);
    if (rule.inverted || rule.conditions) {
      // Add subject if the rule can prevent someone from having access
      relevantSubjects.forEach((subject) => subjects.add(subject));
    } else {
      // Remove subject if rule gives access
      relevantSubjects.forEach((subject) => subjects.delete(subject));
    }
  }

  private isReadRule(rule: DatabaseRule): boolean {
    return (
      rule.action === "read" ||
      rule.action.includes("read") ||
      rule.action === "manage"
    );
  }

  private getRelevantSubjects(rule: DatabaseRule): string[] {
    let subjects: string[];
    if (rule.subject === "all") {
      subjects = [...this.entities.keys()];
    } else if (Array.isArray(rule.subject)) {
      subjects = rule.subject;
    } else {
      subjects = [rule.subject];
    }
    // Only return valid entities
    return subjects.filter((sub) => this.entities.has(sub));
  }

  /**
   * @returns whether the inaccessible entities could be checked. If not, nothing more is purged and
   *   the caller must not store the rules as enforced, so that the next check retries it.
   */
  private async purgeEntitiesWithoutPermissions(
    subjects: EntityConstructor[],
  ): Promise<boolean> {
    // wait for config service to be ready before using the entity mapper
    await firstValueFrom(this.configService.configUpdates);
    const db = this.dbResolver.getDatabase();
    let purgedCount = 0;
    for (const subject of subjects) {
      const inaccessibleIds = (await this.entityMapper.loadType(subject))
        .filter((entity) => this.ability.cannot("read", entity))
        .map((entity) => entity.getId());

      let unsentIds: string[];
      try {
        unsentIds = await db.findUnsentIds(inaccessibleIds);
      } catch (err) {
        Logging.debug(
          "Could not check for unsent changes before purging, retrying with the next check",
          err,
        );
        return false;
      }

      for (const id of inaccessibleIds) {
        if (unsentIds.includes(id)) {
          continue;
        }
        try {
          await db.purge(id);
          purgedCount++;
          Logging.debug(`Purged locally inaccessible entity: ${id}`);
        } catch (err) {
          Logging.warn(`Error trying to purge entity`, id, err);
        }
      }
    }

    if (purgedCount > 0) {
      // the expected outcome of changed permission rules (a failed purge is reported above)
      Logging.debug(
        "Purged local entities that current permission rules deny reading",
        { count: purgedCount },
      );
    }
    return true;
  }

  private async dbHasEntitiesWithoutPermissions(
    subjects: EntityConstructor[],
  ): Promise<boolean> {
    // wait for config service to be ready before using the entity mapper
    await firstValueFrom(this.configService.configUpdates);
    for (const subject of subjects) {
      const entities = await this.entityMapper.loadType(subject);
      if (entities.some((entity) => this.ability.cannot("read", entity))) {
        return true;
      }
    }
    return false;
  }
}
