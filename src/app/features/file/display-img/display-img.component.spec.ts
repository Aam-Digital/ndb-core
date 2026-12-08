import { ComponentFixture, TestBed } from "@angular/core/testing";

import { DisplayImgComponent } from "./display-img.component";
import { EMPTY, of } from "rxjs";
import { FileService } from "../file.service";
import { TestEntity } from "../../../utils/test-utils/TestEntity";

describe("DisplayImgComponent", () => {
  let component: DisplayImgComponent;
  let fixture: ComponentFixture<DisplayImgComponent>;
  let mockFileService: any;

  beforeEach(() => {
    mockFileService = {
      loadFile: vi.fn(),
    };
    mockFileService.loadFile.mockReturnValue(of("success"));
    TestBed.configureTestingModule({
      imports: [DisplayImgComponent],
      providers: [{ provide: FileService, useValue: mockFileService }],
    });
    fixture = TestBed.createComponent(DisplayImgComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it("should reset picture if child has none", async () => {
    const withPicture = new TestEntity();
    withPicture["photo"] = "some-picture";
    fixture.componentRef.setInput("entity", withPicture);
    fixture.componentRef.setInput("imgProperty", "photo");
    fixture.detectChanges();
    await fixture.whenStable();

    expect(mockFileService.loadFile).toHaveBeenCalled();
    expect(component.imgSrc.value()).toBeDefined();

    mockFileService.loadFile.mockClear();
    // without picture
    fixture.componentRef.setInput("entity", new TestEntity());
    fixture.detectChanges();
    await fixture.whenStable();

    expect(mockFileService.loadFile).not.toHaveBeenCalled();
    expect(component.imgSrc.value()).toBeUndefined();
  });

  it("should use remote URL directly without calling FileService", async () => {
    const entity = new TestEntity();
    entity["photo"] = "https://example.com/logo.png";
    fixture.componentRef.setInput("entity", entity);
    fixture.componentRef.setInput("imgProperty", "photo");
    fixture.detectChanges();
    await fixture.whenStable();

    expect(mockFileService.loadFile).not.toHaveBeenCalled();
    expect(component.imgSrc.value()).toBe("https://example.com/logo.png");
  });

  it("should use FileService for plain filename (not a URL)", () => {
    const entity = new TestEntity();
    entity["photo"] = "logo.png";
    fixture.componentRef.setInput("entity", entity);
    fixture.componentRef.setInput("imgProperty", "photo");
    fixture.detectChanges();

    expect(mockFileService.loadFile).toHaveBeenCalled();
  });

  it("should show a hint if enabled and the referenced file could not be loaded", async () => {
    // FileService returns an empty url if the file could not be loaded (e.g. 404)
    mockFileService.loadFile.mockReturnValue(of(""));
    const entity = new TestEntity();
    entity["photo"] = "missing-file.png";
    fixture.componentRef.setInput("entity", entity);
    fixture.componentRef.setInput("imgProperty", "photo");
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.fileMissing()).toBe(true);
    expect(
      fixture.nativeElement.querySelector(".missing-file-hint"),
    ).toBeNull();

    fixture.componentRef.setInput("showMissingFileHint", true);
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector(".missing-file-hint"),
    ).not.toBeNull();
  });

  it("should treat a file that ends without a value like a missing file", async () => {
    mockFileService.loadFile.mockReturnValue(EMPTY);
    const entity = new TestEntity();
    entity["photo"] = "failed-upload.png";
    fixture.componentRef.setInput("entity", entity);
    fixture.componentRef.setInput("imgProperty", "photo");
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.imgSrc.status()).toBe("resolved");
    expect(component.imgSrc.value()).toBe("");
  });
});
