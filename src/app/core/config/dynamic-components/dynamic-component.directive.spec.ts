import { TestBed } from "@angular/core/testing";
import {
  ApplicationRef,
  Component,
  ViewContainerRef,
  input,
} from "@angular/core";
import { DynamicComponentDirective } from "./dynamic-component.directive";
import { ComponentRegistry } from "../../../dynamic-components";
import { Logging } from "../../logging/logging.service";

@Component({
  selector: "app-test-signal-input",
  template: "",
})
class TestSignalInputComponent {
  signalInput = input<number>(1);
}

describe("DynamicComponentDirective", () => {
  let directive: DynamicComponentDirective;
  let mockContainer: any;
  let mockDetector: any;
  let mockRegistry: any;

  beforeEach(() => {
    mockDetector = {
      detectChanges: vi.fn(),
    };
    mockContainer = {
      clear: vi.fn(),
      createComponent: vi.fn(() => ({ changeDetectorRef: mockDetector })),
    };
    mockRegistry = {
      get: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: ViewContainerRef, useValue: mockContainer },
        { provide: ComponentRegistry, useValue: mockRegistry },
        DynamicComponentDirective,
      ],
    });
    directive = TestBed.inject(DynamicComponentDirective);
  });

  it("should create the configured component", async () => {
    directive.appDynamicComponent = { component: "TestComp" };
    const comp = {} as any;
    mockRegistry.get.mockReturnValue(() => Promise.resolve(comp));

    await directive.ngOnChanges();

    expect(mockRegistry.get).toHaveBeenCalledWith("TestComp");
    expect(mockContainer.createComponent).toHaveBeenCalledWith(comp);
    // only the new component is checked, not the (possibly large) view declaring the directive
    expect(mockDetector.detectChanges).toHaveBeenCalled();
  });

  it("should assign the properties to the component", async () => {
    directive.appDynamicComponent = {
      component: "TestComp",
      config: {
        numberProp: 0,
        stringProp: "should exist",
        missingProp: "should not exist",
      },
    };
    const comp: any = {
      prototype: {
        constructor: {
          ["ɵcmp"]: {
            inputs: { numberProp: {}, stringProp: {}, otherProp: {} },
          },
        },
      },
    };
    const setInputSpy = vi.fn();
    const compRef: any = {
      componentType: comp,
      setInput: setInputSpy,
      changeDetectorRef: mockDetector,
    };
    mockRegistry.get.mockReturnValue(() => Promise.resolve(comp));
    mockContainer.createComponent.mockReturnValue(compRef);

    await directive.ngOnChanges();

    expect(setInputSpy).toHaveBeenCalledWith("numberProp", 0);
    expect(setInputSpy).toHaveBeenCalledWith("stringProp", "should exist");
    expect(setInputSpy).not.toHaveBeenCalledWith(
      "missingProp",
      expect.anything(),
    );
    expect(setInputSpy).not.toHaveBeenCalledWith(
      "otherProp",
      expect.anything(),
    );
  });

  it("should use setInput for signal inputs without mutating the signal property", async () => {
    directive.appDynamicComponent = {
      component: "TestComp",
      config: {
        signalInput: 42,
      },
    };

    const fixture = TestBed.createComponent(TestSignalInputComponent);
    const componentRef = fixture.componentRef;
    const setInputSpy = vi.spyOn(componentRef, "setInput");

    mockRegistry.get.mockReturnValue(() =>
      Promise.resolve(TestSignalInputComponent),
    );
    mockContainer.createComponent.mockReturnValue(componentRef);

    await directive.ngOnChanges();

    expect(setInputSpy).toHaveBeenCalledWith("signalInput", 42);
    expect(typeof componentRef.instance.signalInput).toBe("function");
    expect(componentRef.instance.signalInput).not.toBe(42);
  });

  it("should log a failed component load with a static message and the error as cause", async () => {
    const errorSpy = vi.spyOn(Logging, "error").mockImplementation(() => {});
    const loadError = new Error("Importing a module script failed.");
    directive.appDynamicComponent = {
      component: "EditAge",
      config: { id: "some-entity-id" },
    };
    mockRegistry.get.mockReturnValue(() => Promise.reject(loadError));

    await directive.ngOnChanges();

    // the message must not interpolate the component or id, otherwise every
    // component name opens its own issue in remote monitoring
    expect(errorSpy).toHaveBeenCalledWith(
      "Failed to load dynamic component",
      loadError,
      { component: "EditAge", id: "some-entity-id" },
    );
    expect(mockContainer.createComponent).not.toHaveBeenCalled();
  });

  it("should keep the application unstable until the component is created", async () => {
    directive.appDynamicComponent = { component: "TestComp" };
    let resolveComponent: (component: any) => void;
    mockRegistry.get.mockReturnValue(
      () =>
        new Promise<any>((resolve) => {
          resolveComponent = resolve;
        }),
    );

    const loadPromise = directive.ngOnChanges();
    let stable = false;
    const whenStable = TestBed.inject(ApplicationRef)
      .whenStable()
      .then(() => (stable = true));
    await new Promise((resolve) => setTimeout(resolve));
    expect(stable).toBe(false);

    resolveComponent({} as any);
    await whenStable;

    expect(mockContainer.createComponent).toHaveBeenCalled();
    await loadPromise;
  });

  it("should skip component creation if destroyed before async load resolves", async () => {
    directive.appDynamicComponent = { component: "TestComp" };

    let resolveComponent: (component: any) => void;
    const componentPromise = new Promise<any>((resolve) => {
      resolveComponent = resolve;
    });
    mockRegistry.get.mockReturnValue(() => componentPromise);

    const loadPromise = directive.ngOnChanges();
    directive.ngOnDestroy();
    resolveComponent({} as any);

    await loadPromise;

    expect(mockContainer.createComponent).not.toHaveBeenCalled();
    expect(mockDetector.detectChanges).not.toHaveBeenCalled();
  });
});
