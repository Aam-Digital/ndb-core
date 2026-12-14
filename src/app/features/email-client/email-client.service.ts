import { EmailDatatype } from "#src/app/core/basic-datatypes/string/email.datatype";
import { Entity, EntityConstructor } from "#src/app/core/entity/model/entity";
import { getSavedRecord } from "#src/app/core/entity/model/embedded-entity";
import { inject, Injectable } from "@angular/core";
import { MatDialog } from "@angular/material/dialog";
import {
  EmailTemplateSelectionDialogComponent,
  EmailTemplateSelectionDialogData,
  EmailTemplateSelectionResult,
} from "./email-template-selection-dialog/email-template-selection-dialog.component";
import { lastValueFrom } from "rxjs";
import { FormDialogService } from "#src/app/core/form-dialog/form-dialog.service";
import { Note } from "#src/app/child-dev-project/notes/model/note";
import { EmailTemplate } from "./email-template.entity";
import { resolveLocaleText } from "#src/app/core/language/active-locale";
import {
  ConfirmationDialogComponent,
  ConfirmationDialogConfig,
  OkButton,
} from "#src/app/core/common-components/confirmation-dialog/confirmation-dialog/confirmation-dialog.component";
import { asArray } from "#src/app/utils/asArray";
import { WINDOW_TOKEN } from "#src/app/utils/di-tokens";
import { ConfirmationDialogService } from "#src/app/core/common-components/confirmation-dialog/confirmation-dialog.service";

@Injectable({
  providedIn: "root",
})
export class EmailClientService {
  /** milliseconds to wait for the email client to open before discarding the confirmation dialog */
  private static readonly EMAIL_CLIENT_WAIT_DURATION = 5000;

  private readonly dialog = inject(MatDialog);
  private readonly confirmationDialog = inject(ConfirmationDialogService);
  private readonly formDialog = inject(FormDialogService);
  private readonly window = inject(WINDOW_TOKEN);

  /**
   * Build a mailto link from an entity's email fields and open the local mail client.
   *
   * If no default email client is available on the device / configured in the browser, then nothing will happen here.
   *
   * @param entities the entity/entities whose email field(s) to use as recipient(s)
   * @param fieldId the schema field id to read the recipient from. If not given, the first field with an `EmailDatatype` in the entity's schema is used.
   */
  async executeMailto(
    entities: Entity | Entity[],
    fieldId?: string,
  ): Promise<boolean> {
    const isBulk = Array.isArray(entities);
    const entityList = isBulk ? entities : [entities];

    const { recipients, excludedEntities } = this.getEmailsForEntities(
      entityList,
      fieldId,
    );

    if (!recipients.length) {
      await this.confirmationDialog.getConfirmation(
        $localize`Email Error`,
        $localize`Please fill an email address for this record to use this functionality.`,
        OkButton,
      );
      return false;
    }

    // for an embedded entry (e.g. a row of an embedded table), the template and note refer to the record holding it
    const filteredEntities = entityList
      .filter((e) => !excludedEntities.includes(e))
      .map(getSavedRecord);

    const result = await this.selectTemplate(
      filteredEntities[0],
      excludedEntities.length,
      isBulk,
    );
    if (!result) return false;

    const { template, createNote, sendAsBCC, sendSemicolonSeparated } = result;
    const mailto = this.buildMailtoLink(
      isBulk
        ? asArray(recipients).join(sendSemicolonSeparated ? ";" : ",")
        : recipients[0],
      resolveLocaleText(template.subject),
      resolveLocaleText(template.body),
      sendAsBCC,
    );

    this.window.location.href = mailto;

    this.showConfirmationAndOpenNote(filteredEntities, template, createNote);
    return true;
  }

  private async selectTemplate(
    entity: Entity,
    excludedEntitiesCount: number,
    isBulk: boolean,
  ): Promise<EmailTemplateSelectionResult | undefined> {
    const dialogRef = this.dialog.open(EmailTemplateSelectionDialogComponent, {
      data: {
        entity,
        excludedEntitiesCount,
        isBulk,
      } as EmailTemplateSelectionDialogData,
    });
    return await lastValueFrom(dialogRef.afterClosed());
  }

  public buildMailtoLink(
    recipients: string,
    subject: string,
    body: string,
    sendAsBCC = false,
  ): string {
    let recipientsString = encodeURIComponent(recipients);

    const params: string[] = [];
    params.push(`subject=${encodeURIComponent(subject.trim())}`);
    params.push(`body=${encodeURIComponent(body)}`);

    if (sendAsBCC) {
      return `mailto:?bcc=${recipientsString}&${params.join("&")}`;
    } else {
      return `mailto:${recipientsString}${params.length ? "?" : ""}${params.join("&")}`;
    }
  }

  private async showConfirmationAndOpenNote(
    entities: Entity[],
    template: EmailTemplate,
    createNote: boolean,
  ) {
    const confirmDialogRef = this.dialog.open(ConfirmationDialogComponent, {
      data: {
        title: $localize`Opening email on your device...`,
        text: $localize`If nothing is happening, please check your default email client. <a href="https://chatwoot.help/hc/aam-digital/articles/1756720692-send-e_mail-and-use-mail-templates" target="_blank">link to user guide</a>`,
        closeButton: true,
        buttons: [{ text: $localize`Continue` }],
      } satisfies ConfirmationDialogConfig,
    });

    setTimeout(() => {
      confirmDialogRef.close();

      // Only offer to create/edit a note if the user opted in
      if (createNote) {
        const note = this.prefilledNote(entities, template);
        this.formDialog.openView(note);
      }
    }, EmailClientService.EMAIL_CLIENT_WAIT_DURATION);
  }

  private prefilledNote(entities: Entity[], template: EmailTemplate): Note {
    const note = new Note();

    // the note records what was sent, so it stores plain text, not the language map
    note.subject = resolveLocaleText(template.subject);
    note.text = resolveLocaleText(template.body);
    note.category = template.category;

    const entityType = (Array.isArray(entities) ? entities[0] : entities)
      .constructor as EntityConstructor<Entity>;
    const relatedProperty = Note.getPropertyFor(entityType.ENTITY_TYPE);
    note[relatedProperty] = entities.map((e) => e.getId());

    return note;
  }

  private getEmailsForEntities(
    entities: Entity[],
    fieldId?: string,
  ): {
    recipients: string[];
    excludedEntities: Entity[];
  } {
    const emailFieldId =
      fieldId ?? this.findFirstEmailFieldId(entities?.[0].getConstructor());
    if (!emailFieldId) return { recipients: [], excludedEntities: entities };

    const recipients = new Set<string>();
    const excludedEntities: Entity[] = [];

    for (const e of entities) {
      const value = e[emailFieldId];
      if (value) {
        recipients.add(value);
      } else {
        excludedEntities.push(e);
      }
    }

    return { recipients: Array.from(recipients), excludedEntities };
  }

  /** Find the first field id with EmailDatatype in the schema */
  private findFirstEmailFieldId(
    entityType: EntityConstructor<Entity>,
  ): string | null {
    if (!entityType) return null;

    for (const [, field] of entityType.schema.entries()) {
      if (field.dataType === EmailDatatype.dataType) {
        return field.id;
      }
    }
    return null;
  }
}
