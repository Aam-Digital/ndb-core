import { inject, Injectable } from "@angular/core";
import { AlertService } from "../../core/alerts/alert.service";
import { EntityMapperService } from "../../core/entity/entity-mapper/entity-mapper.service";
import { DatabaseIndexingService } from "../../core/entity/database-indexing/database-indexing.service";
import { Todo } from "./model/todo";
import moment from "moment/moment";
import { CurrentUserSubject } from "../../core/session/current-user-subject";
import { Entity } from "#src/app/core/entity/model/entity";

@Injectable({
  providedIn: "root",
})
export class TodoService {
  private currentUser = inject(CurrentUserSubject);
  private alertService = inject(AlertService);
  private entityMapper = inject(EntityMapperService);
  private dbIndexing = inject(DatabaseIndexingService);

  /**
   * Load Todo entities related to the given entity through a database index on
   * the given relation property (ordered by deadline).
   *
   * The index can only be built on one specific property. If the property linking to the given
   * entity is not unambiguous, all Todos are loaded instead and the caller's filter narrows them
   * down (see RelatedEntitiesComponent).
   */
  async getTodosFor(
    entity: Entity,
    relationProperty?: string | string[],
  ): Promise<Todo[]> {
    if (typeof relationProperty !== "string") {
      return this.entityMapper.loadType(Todo);
    }

    // TODO: move this generic index creation into schema
    this.dbIndexing.generateIndexOnProperty(
      "todo_index",
      Todo,
      relationProperty as keyof Todo,
      "deadline",
    );
    return this.dbIndexing.queryIndexDocs(
      Todo,
      "todo_index/by_" + relationProperty,
      {
        startkey: [entity.getId(), "\uffff"],
        endkey: [entity.getId()],
        descending: true,
      },
    );
  }

  async completeTodo(todo: Todo) {
    const nextTodo = await this.createNextRepetition(todo);

    todo.completed = {
      completedBy: this.currentUser.value?.getId(),
      completedAt: new Date(),
      nextRepetition: nextTodo?.getId(),
    };

    await this.entityMapper.save(todo);
  }

  private async createNextRepetition(originalTodo: Todo): Promise<Todo | null> {
    if (!originalTodo.repetitionInterval) {
      return null;
    }

    const nextTodo = originalTodo.copy(true);
    nextTodo.deadline = moment(nextTodo.deadline)
      .add(nextTodo.repetitionInterval.amount, nextTodo.repetitionInterval.unit)
      .toDate();

    await this.entityMapper.save(nextTodo);
    this.alertService.addInfo(
      $localize`:snackbar message informing about next recurring task. The placeholder is the entity type name of tasks and may have any grammatical gender:The next repetition (${Todo.label}:ENTITY_TYPE:) has been created based on the repetition interval.`,
    );

    return nextTodo;
  }

  async uncompleteTodo(todo: Todo) {
    todo.completed = null; // set to `null` not `undefined` to propagate and save the reset
    await this.entityMapper.save(todo);
    // we do not delete recurring todos created when completing this for now
  }
}
