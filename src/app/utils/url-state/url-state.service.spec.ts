import { Location } from "@angular/common";
import { signal, WritableSignal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import {
  ActivatedRoute,
  Event,
  NavigationStart,
  Router,
} from "@angular/router";
import { Subject } from "rxjs";
import { UrlStateService } from "./url-state.service";
import type { Mock } from "vitest";

type NavigationTrigger = NavigationStart["navigationTrigger"];

type RouterMock = {
  navigate: Mock;
  createUrlTree: Mock;
  events: Subject<Event>;
  url: string;
  currentNavigation: WritableSignal<{ trigger: NavigationTrigger } | null>;
};

type UrlTreeLike = {
  root: object;
  queryParams: Record<string, string>;
  fragment: string | null;
  queryParamMap: null;
  toString: () => string;
};

type QueryParamMapMock = {
  get: (key: string) => string | null;
};

type ActivatedRouteSnapshotStub = {
  queryParams: Record<string, string>;
  readonly queryParamMap: QueryParamMapMock;
};

describe("UrlStateService", () => {
  let service: UrlStateService;
  let routerSpy: RouterMock;
  let activatedRouteStub: { snapshot: ActivatedRouteSnapshotStub };
  let queryParamMapMock: QueryParamMapMock;

  beforeEach(() => {
    routerSpy = {
      navigate: vi.fn().mockName("Router.navigate"),
      createUrlTree: vi.fn().mockName("Router.createUrlTree"),
      events: new Subject(),
      url: "/",
      currentNavigation: signal(null),
    };
    // Default: createUrlTree returns a minimal UrlTree-like object
    routerSpy.createUrlTree.mockReturnValue({
      root: {},
      queryParams: {},
      fragment: null,
      queryParamMap: null,
      toString: () => "/?foo=bar",
    } satisfies UrlTreeLike);
    queryParamMapMock = { get: (_: string) => null };
    activatedRouteStub = {
      snapshot: {
        queryParams: {},
        get queryParamMap() {
          return queryParamMapMock;
        },
      },
    };

    TestBed.configureTestingModule({
      providers: [
        UrlStateService,
        { provide: Router, useValue: routerSpy },
        {
          provide: ActivatedRoute,
          useValue: activatedRouteStub as ActivatedRoute,
        },
      ],
    });
    service = TestBed.inject(UrlStateService);
  });

  it("should add/update query params and call router.navigate", () => {
    activatedRouteStub.snapshot.queryParams = { foo: "bar" };
    service.updateUrlParams({ foo: "baz", newParam: "val" });
    expect(routerSpy.navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: { foo: "baz", newParam: "val" },
        replaceUrl: true,
      }),
    );
  });

  it("should remove param if value is null or empty", () => {
    activatedRouteStub.snapshot.queryParams = { foo: "bar", removeMe: "gone" };
    service.updateUrlParams({ removeMe: null });
    expect(routerSpy.navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: { foo: "bar" },
      }),
    );
  });

  it("should return the value from queryParamMap", () => {
    queryParamMapMock.get = (key: string) => (key === "foo" ? "bar" : null);
    expect(service.getUrlParam("foo")).toBe("bar");
    expect(service.getUrlParam("notfound")).toBeNull();
  });

  it("should return all query params", () => {
    activatedRouteStub.snapshot.queryParams = { foo: "bar", baz: "qux" };
    expect(service.getAllUrlParams()).toEqual({ foo: "bar", baz: "qux" });
  });

  it("should remove the given keys and call router.navigate in removeUrlParams", () => {
    activatedRouteStub.snapshot.queryParams = {
      foo: "bar",
      filter1: "a",
      filter2: "b",
    };
    service.removeUrlParams(["filter1", "filter2"], false);
    expect(routerSpy.navigate).toHaveBeenCalledWith([], {
      relativeTo: activatedRouteStub,
      queryParams: { foo: "bar" },
    });
  });

  it("should remove the longest filter option if URL length exceeds maximum", () => {
    // Simulate a very long filter value and a short one
    const longValue = "x".repeat(2100); // longer than MAX_URL_LENGTH
    const shortValue = "y";
    activatedRouteStub.snapshot.queryParams = {
      filter1: longValue,
      filter2: shortValue,
    };
    // Use .and.callFake on the existing spy
    routerSpy.createUrlTree.mockImplementation((_, opts) => {
      const params = opts?.queryParams || {};
      // If the long param is present, return a long string
      if (params["filter1"]) {
        return {
          root: {},
          queryParams: params,
          fragment: null,
          queryParamMap: null,
          toString: () => "/?filter1=" + longValue + "&filter2=" + shortValue,
        } satisfies UrlTreeLike;
      }
      // If the long param is removed, return a short string
      return {
        root: {},
        queryParams: params,
        fragment: null,
        queryParamMap: null,
        toString: () => "/?filter2=" + shortValue,
      } satisfies UrlTreeLike;
    });
    service.updateUrlParams({ filter1: longValue, filter2: shortValue });
    // Should call router.navigate with only the short param left
    expect(routerSpy.navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: { filter2: shortValue },
        replaceUrl: true,
      }),
    );
  });

  describe("syncUrlParam", () => {
    const DELAY = 400;
    let value: WritableSignal<string>;
    let replaceState: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
      vi.useFakeTimers();
      routerSpy.url = "/event?team=abc";
      activatedRouteStub.snapshot.queryParams = { team: "abc" };
      routerSpy.createUrlTree.mockImplementation((_, opts) => ({
        toString: () =>
          "/event?" + new URLSearchParams(opts.queryParams).toString(),
      }));
      const location = TestBed.inject(Location);
      replaceState = vi.spyOn(location, "replaceState").mockReturnValue();
      vi.spyOn(location, "getState").mockReturnValue({ navigationId: 3 });

      value = signal("");
      TestBed.runInInjectionContext(() =>
        service.syncUrlParam("_search", value, DELAY),
      );
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    /** a change of the value, e.g. typed by the user */
    async function change(newValue: string) {
      value.set(newValue);
      TestBed.tick();
      await vi.advanceTimersByTimeAsync(0);
    }

    function startNavigationTo(
      url: string,
      trigger: NavigationTrigger = "imperative",
    ) {
      routerSpy.currentNavigation.set({ trigger });
      routerSpy.events.next(new NavigationStart(1, url, trigger));
    }

    it("writes the value once it stops changing", async () => {
      await change("Ali");
      await vi.advanceTimersByTimeAsync(DELAY / 2);
      await change("Alipore");
      await vi.advanceTimersByTimeAsync(DELAY);

      expect(routerSpy.navigate).toHaveBeenCalledTimes(1);
      expect(routerSpy.navigate).toHaveBeenCalledWith(
        [],
        expect.objectContaining({
          queryParams: { team: "abc", _search: "Alipore" },
        }),
      );
    });

    it("does not write a value that is already in the URL", async () => {
      queryParamMapMock.get = (key) => (key === "_search" ? "Alipore" : null);

      await change("Alipore");
      await vi.advanceTimersByTimeAsync(DELAY);

      expect(routerSpy.navigate).not.toHaveBeenCalled();
    });

    it("writes the value into the history entry of the page right away, without a navigation, when the user leaves the page before the delay", async () => {
      await change("Ali");
      startNavigationTo("/event/123");

      // the page may be gone before the delay has passed
      expect(replaceState).toHaveBeenCalledWith(
        "/event?team=abc&_search=Ali",
        "",
        { navigationId: 3 },
      );

      await vi.advanceTimersByTimeAsync(DELAY);
      expect(replaceState).toHaveBeenCalledTimes(1);
      // a navigation would replace the one to the other page
      expect(routerSpy.navigate).not.toHaveBeenCalled();
    });

    it("does not touch the history of the page the user goes back to", async () => {
      await change("Ali");
      startNavigationTo("/dashboard", "popstate");
      await vi.advanceTimersByTimeAsync(DELAY);

      expect(replaceState).not.toHaveBeenCalled();
      expect(routerSpy.navigate).not.toHaveBeenCalled();
    });

    it("writes the value after the delay when the navigation stays on the page", async () => {
      await change("Ali");
      startNavigationTo("/event?team=xyz");
      routerSpy.currentNavigation.set(null);
      await vi.advanceTimersByTimeAsync(DELAY);

      expect(replaceState).not.toHaveBeenCalled();
      expect(routerSpy.navigate).toHaveBeenCalledWith(
        [],
        expect.objectContaining({
          queryParams: { team: "abc", _search: "Ali" },
        }),
      );
    });
  });
});
