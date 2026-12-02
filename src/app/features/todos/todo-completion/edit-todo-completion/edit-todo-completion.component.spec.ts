import { DestroyRef } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";
import {
  EntityForm,
  EntityFormSavedEvent,
} from "#src/app/core/common-components/entity-form/entity-form";
import { EntityFormService } from "#src/app/core/common-components/entity-form/entity-form.service";
import { EntityMapperService } from "#src/app/core/entity/entity-mapper/entity-mapper.service";
import { EntityFieldEditComponent } from "#src/app/core/entity/entity-field-edit/entity-field-edit.component";
import { LoginState } from "#src/app/core/session/session-states/login-state.enum";
import { MockedTestingModule } from "#src/app/utils/mocked-testing.module";
import { Todo } from "../../model/todo";
import { EditTodoCompletionComponent } from "./edit-todo-completion.component";

describe("EditTodoCompletionComponent", () => {
  let fixture: ComponentFixture<EntityFieldEditComponent<Todo>>;
  let todo: Todo;
  let form: EntityForm<Todo>;

  beforeEach(async () => {
    todo = new Todo();
    todo.subject = "original subject";

    await TestBed.configureTestingModule({
      imports: [
        EntityFieldEditComponent,
        MockedTestingModule.withState(LoginState.LOGGED_IN, [todo]),
      ],
    }).compileComponents();

    // rendered within its form field, like in a Todo's form
    fixture = TestBed.createComponent(EntityFieldEditComponent<Todo>);
    form = await TestBed.inject(EntityFormService).createEntityForm(
      ["subject", "completed"],
      todo,
      fixture.componentRef.injector.get(DestroyRef),
    );
    fixture.componentRef.setInput("field", "completed");
    fixture.componentRef.setInput("entity", todo);
    fixture.componentRef.setInput("form", form);
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it("saves pending changes of the form before completing the task", async () => {
    const savedEvents: unknown[] = [];
    form.onFormStateChange.subscribe((event) => savedEvents.push(event));
    form.formGroup.controls.subject.setValue("changed subject");
    form.formGroup.markAsDirty();

    // the edit component of the field is loaded dynamically
    const completion: EditTodoCompletionComponent = await vi.waitFor(
      () =>
        fixture.debugElement.query(By.directive(EditTodoCompletionComponent))
          .componentInstance,
    );
    await completion.completeTodo();

    const saved = await TestBed.inject(EntityMapperService).load(
      Todo,
      todo.getId(),
    );
    expect(saved.subject).toBe("changed subject");
    expect(saved.completed).toBeDefined();
    expect(savedEvents).toEqual([expect.any(EntityFormSavedEvent)]);
  });
});
