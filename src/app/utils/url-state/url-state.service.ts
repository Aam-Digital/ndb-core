import { Location } from "@angular/common";
import { Injectable, inject, Signal } from "@angular/core";
import {
  takeUntilDestroyed,
  toObservable,
  toSignal,
} from "@angular/core/rxjs-interop";
import { ActivatedRoute, NavigationStart, Router } from "@angular/router";
import { debounce, distinctUntilChanged, filter, map, race, timer } from "rxjs";
import { getPathOfUrl } from "../utils";

/**
 * Service to persist and restore view state (filters, sort, selected tab, ...) via URL query params.
 *
 * The service does not know what a param means: each owner reads and writes its own keys.
 * To keep the keys of different owners apart:
 * - filters use the id of the filter, i.e. usually a field id chosen in the config
 *   (also used by links into a list, e.g. from dashboards)
 * - all other view state (sort, selected tab, ...) uses keys starting with "_" (e.g. `_sortBy`).
 *   Custom field ids cannot start with "_" (the admin UI does not allow it, and CouchDB reserves
 *   such top-level properties), so such a key never collides with a filter.
 *   Only the built-in `_id` and `_rev` start with "_": do not use these as keys of view state.
 */
@Injectable({ providedIn: "root" })
export class UrlStateService {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly location = inject(Location);

  /**
   * Update a query param in the URL (without reloading the page).
   */
  updateUrlParams(
    params: Record<string, string | null | undefined>,
    replaceUrl = true,
  ) {
    this.navigateWithParams(this.mergeUrlParams(params), replaceUrl);
  }

  /**
   * Keep a URL param in sync with a value that changes often, e.g. the text typed into a field.
   * The value is written once it has not changed for `debounceMs`, so that typing does not
   * navigate on every keystroke. An empty value removes the param.
   *
   * When the user leaves the page earlier (e.g. opens a record right after typing),
   * the value is written right away, into the history entry of the page,
   * so that it is restored when the user comes back.
   *
   * This only writes: read the value with {@link getUrlParam} when the view opens.
   * Call this in an injection context: it stops when that context is destroyed.
   */
  syncUrlParam(key: string, value: Signal<string>, debounceMs: number) {
    const leavePage$ = this.router.events.pipe(
      filter((event) => event instanceof NavigationStart),
      filter(
        (event) => getPathOfUrl(event.url) !== getPathOfUrl(this.router.url),
      ),
    );

    toObservable(value)
      .pipe(
        debounce(() => race(timer(debounceMs), leavePage$)),
        takeUntilDestroyed(),
      )
      .subscribe((newValue) => this.writeSyncedUrlParam(key, newValue));
  }

  private writeSyncedUrlParam(key: string, value: string) {
    if (value === (this.getUrlParam(key) ?? "")) {
      return;
    }

    const params = { [key]: value || null };
    const navigation = this.router.currentNavigation();
    if (!navigation) {
      this.updateUrlParams(params);
    } else if (navigation.trigger !== "popstate") {
      // A router navigation now would replace the one in progress (e.g. opening a record).
      // The browser still shows this page, so the value goes into its history entry directly.
      this.replaceUrlParamsInHistory(params);
    }
    // On Back or Forward the browser already shows the target page: leave its history entry alone.
  }

  /** Change the URL of the current history entry, without a router navigation. */
  private replaceUrlParamsInHistory(
    params: Record<string, string | null | undefined>,
  ) {
    const url = this.createUrlWithParams(this.mergeUrlParams(params));
    this.location.replaceState(url, "", this.location.getState());
  }

  /**
   * The current query params with the given changes (`null` or `""` removes a param),
   * without the longest param if the URL would get too long.
   */
  private mergeUrlParams(
    params: Record<string, string | null | undefined>,
  ): Record<string, string> {
    const MAX_URL_LENGTH = 2000;
    const queryParams = { ...this.route.snapshot.queryParams };
    for (const key of Object.keys(params)) {
      const value = params[key];
      if (value == null || value === "") {
        delete queryParams[key];
      } else {
        queryParams[key] = value;
      }
    }
    if (this.createUrlWithParams(queryParams).length > MAX_URL_LENGTH) {
      let longestKey: string | null = null;
      let maxLength = 0;
      Object.keys(queryParams).forEach((key) => {
        if (queryParams[key] && queryParams[key].length > maxLength) {
          longestKey = key;
          maxLength = queryParams[key].length;
        }
      });
      if (longestKey) {
        delete queryParams[longestKey];
      } else {
        // fallback: remove the last added param
        const lastKey = Object.keys(params)[Object.keys(params).length - 1];
        delete queryParams[lastKey];
      }
    }
    return queryParams;
  }

  private createUrlWithParams(queryParams: Record<string, string>): string {
    return this.router
      .createUrlTree([], {
        relativeTo: this.route,
        queryParams,
        queryParamsHandling: "merge",
      })
      .toString();
  }

  /**
   * Helper to navigate with given query params and replaceUrl option.
   */
  private navigateWithParams(
    queryParams: Record<string, any>,
    replaceUrl: boolean,
  ): Promise<boolean> {
    return this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      ...(replaceUrl ? { replaceUrl: true } : {}),
    });
  }

  /**
   * Get a query param value from the URL.
   */
  getUrlParam(key: string): string | null {
    return this.route.snapshot.queryParamMap.get(key);
  }

  /**
   * A query param value from the URL that follows changes of the URL,
   * e.g. when the user goes back or forward in the browser history.
   * Call this in an injection context: it stops following the URL when that context is destroyed.
   */
  watchUrlParam(key: string): Signal<string | null> {
    return toSignal(
      this.route.queryParamMap.pipe(
        map((params) => params.get(key)),
        distinctUntilChanged(),
      ),
      { initialValue: this.getUrlParam(key) },
    );
  }

  /**
   * Get all query params from the URL.
   */
  getAllUrlParams(): Record<string, string> {
    return { ...this.route.snapshot.queryParams };
  }

  /**
   * Remove the given query params from the URL.
   * @returns resolves once the URL is updated, e.g. before reloading the page
   */
  removeUrlParams(keys: string[], replaceUrl = true): Promise<boolean> {
    const queryParams = this.getAllUrlParams();
    for (const key of keys) {
      delete queryParams[key];
    }
    return this.navigateWithParams(queryParams, replaceUrl);
  }
}
