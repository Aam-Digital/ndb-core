import { TestBed } from "@angular/core/testing";
import { UrlStateService } from "#src/app/utils/url-state/url-state.service";
import { MockedTestingModule } from "../../../../utils/mocked-testing.module";
import { TestEntity } from "../../../../utils/test-utils/TestEntity";
import { InMemoryDataSource } from "../data-source/in-memory-data-source";
import { FreeTextFilterComponent } from "./free-text-filter.component";

describe("FreeTextFilterComponent", () => {
  it.each([
    ["", "Alipore"],
    ["Bob", "Bob"],
  ])(
    "restores the search text from the URL unless the table already has one (%j → %j)",
    (searchTextOfTable, expected) => {
      const urlState = {
        getUrlParam: vi.fn((key: string) =>
          key === "_search" ? "Alipore" : null,
        ),
        syncUrlParam: vi.fn(),
      };
      TestBed.configureTestingModule({
        imports: [FreeTextFilterComponent, MockedTestingModule.withState()],
        providers: [{ provide: UrlStateService, useValue: urlState }],
      });
      const dataSource = TestBed.runInInjectionContext(
        () => new InMemoryDataSource<TestEntity>(),
      );
      dataSource.searchText.set(searchTextOfTable);

      const fixture = TestBed.createComponent(FreeTextFilterComponent);
      fixture.componentRef.setInput("dataSource", dataSource);
      fixture.detectChanges();

      expect(dataSource.searchText()).toBe(expected);
    },
  );
});
