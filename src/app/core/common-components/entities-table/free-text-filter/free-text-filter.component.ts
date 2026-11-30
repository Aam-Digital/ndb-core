import { Location } from "@angular/common";
import {
  Component,
  computed,
  effect,
  inject,
  input,
  untracked,
} from "@angular/core";
import { takeUntilDestroyed, toObservable } from "@angular/core/rxjs-interop";
import { MatButtonModule } from "@angular/material/button";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatInputModule } from "@angular/material/input";
import { NavigationStart, Router } from "@angular/router";
import { debounce, filter, race, timer } from "rxjs";
import { FaDynamicIconComponent } from "#src/app/core/common-components/fa-dynamic-icon/fa-dynamic-icon.component";
import { Entity } from "#src/app/core/entity/model/entity";
import { EntitiesTableDataSource } from "#src/app/core/common-components/entities-table/data-source/entities-table-data-source";
import { UrlStateService } from "#src/app/utils/url-state/url-state.service";
import { getPathOfUrl } from "#src/app/utils/utils";

/** URL query param of the search text (with the "_" prefix of view state other than filters, see `UrlStateService`) */
const SEARCH_PARAM = "_search";

/**
 * Delay (ms) before the search text is written to the URL, so that typing does not
 * replace the browser history entry on every keystroke.
 */
export const FREE_TEXT_URL_UPDATE_DELAY_MS = 400;

/**
 * The "Filter" field to search the records of a table by free text.
 *
 * The toolbar control of data sources that apply their `searchText`
 * (see {@link EntitiesTableDataSource.toolbarControls}).
 * The search text is kept in the URL, so that it is still applied when the user
 * comes back to the list, e.g. from the details page of a record.
 * It is read from the URL only when the table is opened.
 */
@Component({
  selector: "app-free-text-filter",
  imports: [
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    FaDynamicIconComponent,
  ],
  template: `
    <mat-form-field class="full-width">
      <mat-label
        i18n="Filter placeholder|Allows the user to filter through entities"
        >Filter
      </mat-label>
      <input
        #searchInput
        class="full-width"
        matInput
        i18n-placeholder="Examples of things to filter"
        placeholder="e.g. name, age"
        [value]="dataSource().searchText()"
        (input)="dataSource().searchText.set(searchInput.value)"
      />
      @if (dataSource().searchText()) {
        <button
          mat-icon-button
          matIconSuffix
          i18n-aria-label
          aria-label="Clear"
          (click)="dataSource().searchText.set('')"
        >
          <app-fa-dynamic-icon icon="times"></app-fa-dynamic-icon>
        </button>
      }
    </mat-form-field>
  `,
  styleUrl: "./free-text-filter.component.scss",
})
export class FreeTextFilterComponent {
  private readonly urlState = inject(UrlStateService);
  private readonly router = inject(Router);
  private readonly location = inject(Location);

  dataSource = input.required<EntitiesTableDataSource<Entity>>();

  private readonly searchText = computed(() => this.dataSource().searchText());

  constructor() {
    effect(() => {
      const dataSource = this.dataSource();
      untracked(() => this.restoreSearchText(dataSource));
    });

    /** Start of a navigation to another page, e.g. a click on a record right after typing. */
    const leaveList$ = this.router.events.pipe(
      filter((event) => event instanceof NavigationStart),
      filter(
        (event) => getPathOfUrl(event.url) !== getPathOfUrl(this.router.url),
      ),
    );

    toObservable(this.searchText)
      .pipe(
        // write once typing pauses, but at the latest when the user leaves the list
        debounce(() => race(timer(FREE_TEXT_URL_UPDATE_DELAY_MS), leaveList$)),
        takeUntilDestroyed(),
      )
      .subscribe((searchText) => this.writeSearchText(searchText));
  }

  private restoreSearchText(dataSource: EntitiesTableDataSource<Entity>) {
    const searchTextInUrl = this.urlState.getUrlParam(SEARCH_PARAM);
    if (searchTextInUrl && !dataSource.searchText()) {
      dataSource.searchText.set(searchTextInUrl);
    }
  }

  private writeSearchText(searchText: string) {
    if (searchText === (this.urlState.getUrlParam(SEARCH_PARAM) ?? "")) {
      return;
    }

    const navigation = this.router.currentNavigation();
    if (!navigation) {
      this.urlState.updateUrlParams({ [SEARCH_PARAM]: searchText || null });
    } else if (navigation.trigger !== "popstate") {
      // A router navigation now would replace the one in progress (e.g. opening a record).
      // The browser still shows the list, so put the text into its history entry directly.
      this.replaceSearchTextInHistory(searchText);
    }
    // On Back or Forward the browser already shows the target page: leave its history entry alone.
  }

  private replaceSearchTextInHistory(searchText: string) {
    const urlTree = this.router.parseUrl(this.router.url);
    if (searchText) {
      urlTree.queryParams[SEARCH_PARAM] = searchText;
    } else {
      delete urlTree.queryParams[SEARCH_PARAM];
    }
    this.location.replaceState(
      urlTree.toString(),
      "",
      this.location.getState(),
    );
  }
}
