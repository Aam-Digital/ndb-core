import { Location } from "@angular/common";
import { signal, WritableSignal } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import {
  DefaultUrlSerializer,
  Event,
  NavigationStart,
  Router,
  UrlTree,
} from "@angular/router";
import { Subject } from "rxjs";
import { UrlStateService } from "#src/app/utils/url-state/url-state.service";
import { MockedTestingModule } from "../../../../utils/mocked-testing.module";
import { TestEntity } from "../../../../utils/test-utils/TestEntity";
import { InMemoryDataSource } from "../data-source/in-memory-data-source";
import {
  FREE_TEXT_URL_UPDATE_DELAY_MS,
  FreeTextFilterComponent,
} from "./free-text-filter.component";

describe("FreeTextFilterComponent", () => {
  let fixture: ComponentFixture<FreeTextFilterComponent>;
  let dataSource: InMemoryDataSource<TestEntity>;
  let urlState: {
    getUrlParam: ReturnType<typeof vi.fn>;
    updateUrlParams: ReturnType<typeof vi.fn>;
  };
  type NavigationTrigger = NavigationStart["navigationTrigger"];
  /** the router of the list page, with navigations started only by the tests */
  let router: {
    events: Subject<Event>;
    url: string;
    currentNavigation: WritableSignal<{ trigger: NavigationTrigger } | null>;
    parseUrl: (url: string) => UrlTree;
  };

  function createComponent(searchTextInUrl: string | null = null) {
    router = {
      events: new Subject(),
      url: "/event?team=abc",
      currentNavigation: signal(null),
      parseUrl: (url) => new DefaultUrlSerializer().parse(url),
    };
    urlState = {
      getUrlParam: vi
        .fn()
        .mockImplementation((key) =>
          key === "_search" ? searchTextInUrl : null,
        ),
      updateUrlParams: vi.fn(),
    };
    TestBed.configureTestingModule({
      imports: [FreeTextFilterComponent, MockedTestingModule.withState()],
      providers: [{ provide: UrlStateService, useValue: urlState }],
    });
    // only for the component: the app's routing needs the real router
    TestBed.overrideComponent(FreeTextFilterComponent, {
      add: { providers: [{ provide: Router, useValue: router }] },
    });
    dataSource = TestBed.runInInjectionContext(
      () => new InMemoryDataSource<TestEntity>(),
    );
    fixture = TestBed.createComponent(FreeTextFilterComponent);
    fixture.componentRef.setInput("dataSource", dataSource);
    fixture.detectChanges();
  }

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("restores the search text from the URL without writing it back", async () => {
    createComponent("Alipore");
    await vi.advanceTimersByTimeAsync(FREE_TEXT_URL_UPDATE_DELAY_MS);

    expect(dataSource.searchText()).toBe("Alipore");
    expect(urlState.updateUrlParams).not.toHaveBeenCalled();
  });

  it("writes the search text to the URL once typing pauses", async () => {
    createComponent();

    dataSource.searchText.set("Ali");
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(FREE_TEXT_URL_UPDATE_DELAY_MS / 2);
    dataSource.searchText.set("Alipore");
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(FREE_TEXT_URL_UPDATE_DELAY_MS);

    expect(urlState.updateUrlParams).toHaveBeenCalledTimes(1);
    expect(urlState.updateUrlParams).toHaveBeenCalledWith({
      _search: "Alipore",
    });
  });

  it("removes the URL param when the search text is cleared", async () => {
    createComponent("Alipore");

    dataSource.searchText.set("");
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(FREE_TEXT_URL_UPDATE_DELAY_MS);

    expect(urlState.updateUrlParams).toHaveBeenCalledWith({ _search: null });
  });

  describe("when the user leaves the list before the delay has passed", () => {
    let replaceState: ReturnType<typeof vi.spyOn>;

    beforeEach(async () => {
      createComponent();
      const location = TestBed.inject(Location);
      replaceState = vi.spyOn(location, "replaceState").mockReturnValue();
      vi.spyOn(location, "getState").mockReturnValue({ navigationId: 3 });
      dataSource.searchText.set("Ali");
      fixture.detectChanges();
      // let the new search text reach the debounce
      await vi.advanceTimersByTimeAsync(0);
    });

    function startNavigationTo(
      url: string,
      trigger: NavigationTrigger = "imperative",
    ) {
      router.currentNavigation.set({ trigger });
      router.events.next(new NavigationStart(1, url, trigger));
    }

    it("keeps the search text in the history entry of the list, without starting a navigation", async () => {
      startNavigationTo("/event/123");
      await vi.advanceTimersByTimeAsync(FREE_TEXT_URL_UPDATE_DELAY_MS);

      expect(replaceState).toHaveBeenCalledTimes(1);
      expect(replaceState).toHaveBeenCalledWith(
        "/event?team=abc&_search=Ali",
        "",
        { navigationId: 3 },
      );
      // a navigation would replace the one to the record
      expect(urlState.updateUrlParams).not.toHaveBeenCalled();
    });

    it("does not touch the history of the page the user goes back to", async () => {
      startNavigationTo("/dashboard", "popstate");
      await vi.advanceTimersByTimeAsync(FREE_TEXT_URL_UPDATE_DELAY_MS);

      expect(replaceState).not.toHaveBeenCalled();
      expect(urlState.updateUrlParams).not.toHaveBeenCalled();
    });

    it("writes the search text after the delay on a change of the same page", async () => {
      startNavigationTo("/event?team=xyz");
      router.currentNavigation.set(null);
      await vi.advanceTimersByTimeAsync(FREE_TEXT_URL_UPDATE_DELAY_MS);

      expect(replaceState).not.toHaveBeenCalled();
      expect(urlState.updateUrlParams).toHaveBeenCalledWith({ _search: "Ali" });
    });
  });
});
