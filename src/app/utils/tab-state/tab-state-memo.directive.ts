import { NavigationEnd, Router } from "@angular/router";
import { MatTab, MatTabGroup } from "@angular/material/tabs";
import {
  AfterContentChecked,
  ChangeDetectorRef,
  contentChildren,
  Directive,
  DoCheck,
  Input,
  OnInit,
  inject,
} from "@angular/core";
import { UntilDestroy, untilDestroyed } from "@ngneat/until-destroy";
import { ViewComponentContext } from "../../core/ui/abstract-view/view-component-context";
import { filter, startWith } from "rxjs/operators";
import { UrlStateService } from "#src/app/utils/url-state/url-state.service";

/**
 * Memorizes the current state of a `TabGroup` (i.e. which tab currently is selected)
 * in the URL and sets the initial value to a value that was previously set.
 *
 * This enables navigation throughout the app while memorizing the state a tab was in
 * Usage (only the directive is required, the rest is automatic):
 * ```
 * <mat-tab-group appTabStateMemo>
 *   ...
 * </mat-tab-group>
 * ```
 *
 * Navigating to another page without a tab index in the URL starts on the first tab,
 * also if the router reuses the component (e.g. "go to details" of another record
 * of the same type from a popup on a details page).
 *
 * When tab groups are nested within the same route (e.g. an entity-details tab
 * group containing a component that itself uses a tab group), each must use a
 * distinct `tabIndexKey`. Otherwise they share the same query param and reset
 * each other on every navigation.
 *
 * Tabs rendered only later (e.g. once the record of a details page is loaded)
 * still open on the tab from the URL.
 *
 * The key starts with "_" like all URL state other than filters (see {@link UrlStateService}),
 * so a list on the same page does not treat the selected tab as a filter value.
 */
@UntilDestroy()
@Directive({
  selector: "[appTabStateMemo]",
  // eslint-disable-next-line @angular-eslint/prefer-standalone
  standalone: false,
})
export class TabStateMemoDirective
  implements OnInit, DoCheck, AfterContentChecked
{
  private router = inject(Router);
  private readonly urlState = inject(UrlStateService);
  private tab = inject(MatTabGroup);
  private cdr = inject(ChangeDetectorRef);
  private viewContext = inject(ViewComponentContext, { optional: true });
  private readonly tabs = contentChildren(MatTab, { descendants: true });

  /**
   * The tab index from the URL, until the tab group has tabs to apply it to.
   * Without tabs, MatTabGroup discards the index and later starts on the first tab.
   */
  private pendingTabIndex: number | null = null;

  /**
   * The query param key under which this tab group's selected index is stored.
   * Override this for tab groups nested within another tab group on the same
   * route so they don't clobber each other's state.
   * Start it with "_", like all URL state other than filters (see {@link UrlStateService}).
   */
  @Input() tabIndexKey = "_tabIndex";

  ngOnInit() {
    if (this.viewContext?.isDialog) {
      // does not apply if opened in popup
      return;
    }

    // The router updates its url before it creates the components of a navigation,
    // so this already is the path of the page this tab group is created for.
    let currentPath = this.getPath(this.router.url);

    // React to NavigationEnd (not just snapshot) so that navigating to
    // ?_tabIndex=N while already on this page also updates the tab.
    // startWith(null) covers the initial load synchronously.
    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationEnd),
        startWith(null),
        untilDestroyed(this),
      )
      .subscribe((navigationEvent: NavigationEnd | null) => {
        const tabIndexParam = this.urlState.getUrlParam(this.tabIndexKey);
        let potentialNextTabIndex = parseInt(tabIndexParam, 10);

        const previousPath = currentPath;
        if (navigationEvent) {
          currentPath = this.getPath(navigationEvent.urlAfterRedirects);
        }
        if (tabIndexParam === null && currentPath !== previousPath) {
          // The router reuses this component for another page of the same route
          // (e.g. the details of another record): start on the first tab
          // instead of keeping the tab of the previous page.
          potentialNextTabIndex = 0;
        }
        if (
          !Number.isNaN(potentialNextTabIndex) &&
          this.tab.selectedIndex !== potentialNextTabIndex
        ) {
          this.tab.selectedIndex = potentialNextTabIndex;
          this.pendingTabIndex = potentialNextTabIndex;
          // Trigger change detection so MatTabGroup actually applies the switch.
          // Without this, an in-app navigation that only changes the tabIndex
          // query param updates the URL but not the visible tab (OnPush parents).
          this.cdr.markForCheck();

          if (navigationEvent === null) {
            this.notifyInitialSelectedIndex();
          }
        }
      });
    this.tab.selectedIndexChange
      .pipe(untilDestroyed(this))
      .subscribe((next) => this.updateURLQueryParams(next));
  }

  ngDoCheck() {
    // Runs before MatTabGroup checks its tabs, so the tabs rendered in this
    // change detection run open with the index from the URL.
    if (this.pendingTabIndex !== null) {
      this.tab.selectedIndex = this.pendingTabIndex;
    }
  }

  ngAfterContentChecked() {
    if (this.tabs().length > 0) {
      this.pendingTabIndex = null;
    }
  }

  /**
   * MatTabGroup does not emit `selectedIndexChange` for the very first index it applies,
   * so a parent binding `[(selectedIndex)]` would not learn about the tab restored from the URL.
   * Emit it like MatTabGroup does for later changes: in a microtask, after the current
   * change detection run, with the index the tab group actually applied (clamped to its tabs).
   */
  private notifyInitialSelectedIndex() {
    void Promise.resolve().then(() => {
      const appliedIndex = this.tab.selectedIndex;
      if (appliedIndex !== null && appliedIndex >= 0) {
        this.tab.selectedIndexChange.emit(appliedIndex);
      }
    });
  }

  // Update the URL
  private updateURLQueryParams(value: number) {
    if (this.viewContext?.isDialog) {
      // does not apply if opened in popup
      return;
    }
    if (this.urlState.getUrlParam(this.tabIndexKey) === String(value)) {
      // URL already holds this state (e.g. the index was just restored from it)
      return;
    }

    this.urlState.updateUrlParams({ [this.tabIndexKey]: String(value) });
  }

  /** The path of a URL, without query params and fragment. */
  private getPath(url: string): string {
    const urlTree = this.router.parseUrl(url);
    urlTree.queryParams = {};
    urlTree.fragment = null;
    return this.router.serializeUrl(urlTree);
  }
}
