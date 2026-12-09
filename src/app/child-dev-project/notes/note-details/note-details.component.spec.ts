import { ComponentFixture, TestBed } from "@angular/core/testing";
import { CustomDatePipe } from "../../../core/basic-datatypes/date/custom-date.pipe";
import { MockedTestingModule } from "../../../utils/mocked-testing.module";
import { Note } from "../model/note";
import { NoteDetailsComponent } from "./note-details.component";

describe("NoteDetailsComponent", () => {
  let fixture: ComponentFixture<NoteDetailsComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NoteDetailsComponent, MockedTestingModule.withState()],
    }).compileComponents();

    fixture = TestBed.createComponent(NoteDetailsComponent);
  });

  it.each([
    ["Home visit", "{date}: Home visit"],
    ["", "{date}"],
  ])(
    "shows the separator after the date in the title only if there is a subject (%j)",
    async (subject, expectedTitle) => {
      const date = new Date(2024, 0, 15);
      const formattedDate = TestBed.runInInjectionContext(
        () => new CustomDatePipe(),
      ).transform(date, "shortDate");
      fixture.componentRef.setInput("entity", Note.create(date, subject));
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      const title = fixture.nativeElement.querySelector("h1");
      expect(title.textContent.trim()).toBe(
        expectedTitle.replace("{date}", formattedDate),
      );
    },
  );
});
