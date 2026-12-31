import { inject, Injectable, signal } from "@angular/core";
import { isEqual } from "lodash-es";
import { LOCAL_STORAGE_TOKEN } from "#src/app/utils/di-tokens";
import { Logging } from "../logging/logging.service";

/**
 * The records of which the server refused the latest local change (missing permissions),
 * so that the change only exists on this device.
 *
 * The server's answer is only received once, as the sync does not send the same change again.
 * Therefore the ids are kept in the localStorage, separately for each local database.
 * Other tabs change them as well, so they are read again before each update.
 */
@Injectable({ providedIn: "root" })
export class RefusedRecordsStore {
  private static readonly STORAGE_KEY_PREFIX = "REFUSED_RECORDS_";

  private readonly localStorage = inject(LOCAL_STORAGE_TOKEN);
  private storageKey?: string;

  private readonly _ids = signal<string[]>([], { equal: isEqual });
  readonly ids = this._ids.asReadonly();

  private readonly _hasUnseen = signal(false);
  /** Whether changes were refused that the user has not been informed about yet. */
  readonly hasUnseen = this._hasUnseen.asReadonly();

  /**
   * Switch to the refused records of the given local database.
   */
  load(dbName: string) {
    this.storageKey = RefusedRecordsStore.STORAGE_KEY_PREFIX + dbName;
    this._hasUnseen.set(false);
    this._ids.set(this.readStoredIds());
  }

  /** Remember records of which the server refused a change. */
  add(ids: string[]) {
    if (ids.length === 0) {
      return;
    }
    this.store([...new Set([...this.readStoredIds(), ...ids])]);
    this._hasUnseen.set(true);
  }

  /** Forget records that are no longer refused or no longer exist on this device. */
  remove(ids: string[]) {
    const stored = this.readStoredIds();
    const remaining = stored.filter((id) => !ids.includes(id));
    if (remaining.length < stored.length) {
      this.store(remaining);
    } else {
      // still show what another tab changed
      this._ids.set(stored);
    }
  }

  markAsSeen() {
    this._hasUnseen.set(false);
  }

  clear() {
    this._hasUnseen.set(false);
    this.store([]);
  }

  private store(ids: string[]) {
    this._ids.set(ids);
    if (!this.storageKey) {
      return;
    }
    try {
      if (ids.length > 0) {
        this.localStorage.setItem(this.storageKey, JSON.stringify(ids));
      } else {
        this.localStorage.removeItem(this.storageKey);
      }
    } catch (err) {
      // still shown until the app is reloaded, and no reason to fail the sync
      Logging.warn("Could not store the refused records", err);
    }
  }

  private readStoredIds(): string[] {
    if (!this.storageKey) {
      return this._ids();
    }
    try {
      return JSON.parse(this.localStorage.getItem(this.storageKey)) ?? [];
    } catch (err) {
      Logging.debug("Could not parse the stored refused records", err);
      return [];
    }
  }
}
