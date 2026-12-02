import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  InputSignal,
} from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatDialogRef } from "@angular/material/dialog";
import { MatFormFieldControl } from "@angular/material/form-field";
import { MatTooltipModule } from "@angular/material/tooltip";
import { FontAwesomeModule } from "@fortawesome/angular-fontawesome";
import { CustomFormControlDirective } from "../../../../core/common-components/basic-autocomplete/custom-form-control.directive";
import { EntityFormService } from "../../../../core/common-components/entity-form/entity-form.service";
import { FormFieldConfig } from "../../../../core/common-components/entity-form/FormConfig";
import { DynamicComponent } from "../../../../core/config/dynamic-components/dynamic-component.decorator";
import { EditComponent } from "../../../../core/entity/entity-field-edit/dynamic-edit/edit-component.interface";
import { EntityFieldEditComponent } from "../../../../core/entity/entity-field-edit/entity-field-edit.component";
import { Entity } from "../../../../core/entity/model/entity";
import { Todo } from "../../model/todo";
import { TodoCompletion } from "../../model/todo-completion";
import { TodoService } from "../../todo.service";
import { DisplayTodoCompletionComponent } from "../display-todo-completion/display-todo-completion.component";
import { FaDynamicIconComponent } from "#src/app/core/common-components/fa-dynamic-icon/fa-dynamic-icon.component";

@DynamicComponent("EditTodoCompletion")
@Component({
  selector: "app-edit-todo-completion",
  templateUrl: "./edit-todo-completion.component.html",
  styleUrls: ["./edit-todo-completion.component.scss"],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButtonModule,
    FontAwesomeModule,
    DisplayTodoCompletionComponent,
    MatTooltipModule,
    FaDynamicIconComponent,
  ],
  providers: [
    { provide: MatFormFieldControl, useExisting: EditTodoCompletionComponent },
  ],
})
export class EditTodoCompletionComponent
  extends CustomFormControlDirective<TodoCompletion>
  implements EditComponent
{
  formFieldConfig = input<FormFieldConfig>();
  entity = input<Entity>() as InputSignal<Todo>;

  private readonly entityFormService = inject(EntityFormService);
  private readonly todoService = inject(TodoService);
  private readonly dialogRef? = inject(MatDialogRef, { optional: true });
  /** the form field rendering this component, holding the form of the whole record */
  private readonly fieldEdit = inject(EntityFieldEditComponent, {
    optional: true,
  });

  async completeTodo() {
    const form = this.fieldEdit?.form();
    if (form?.formGroup.dirty) {
      // we assume the user always wants to save pending changes rather than discard them
      await this.entityFormService.saveChanges(form, this.entity());
    }
    await this.todoService.completeTodo(this.entity());

    if (this.dialogRef) {
      this.dialogRef.close();
    }
  }

  async uncompleteTodo() {
    await this.todoService.uncompleteTodo(this.entity());
  }
}
