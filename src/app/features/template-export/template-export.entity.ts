import { Entity } from "../../core/entity/model/entity";
import { DatabaseEntity } from "../../core/entity/database-entity.decorator";
import { DatabaseField } from "../../core/entity/database-field.decorator";
import { TranslatableTextDatatype } from "../../core/config/translatable-text.datatype";
import { TranslatableText } from "../../core/config/multi-lingual-config";
import { FileFieldConfig } from "../file/file.datatype";
import { EntityBlockConfig } from "../../core/basic-datatypes/entity/entity-block/entity-block-config";
import { TemplateExportFileDatatype } from "./template-export-file-datatype/template-export-file.datatype";
import { TemplateExportRelatedRecords } from "./template-export-related-records/template-export-related-records";
import { MAX_LEVELS } from "./template-export-levels";

/**
 * Represents a TemplateExport that can be used to generate files (PDF, or the template's own editable format) via API,
 * replacing placeholders in the file with data from an entity.
 *
 * A TemplateExport entity represents the meta-data of a template and can be added and manage by admin users.
 */
/**
 * Template file formats in which the template engine can also generate the filled-in file,
 * so users can get an editable document instead of a PDF.
 * Legacy formats (.doc, .xls, .ppt) are left out, as they would need a conversion.
 */
const EDITABLE_OUTPUT_FORMATS = ["docx", "xlsx", "pptx", "odt", "ods", "odp"];

@DatabaseEntity("TemplateExport")
export class TemplateExport extends Entity {
  static override label = $localize`:TemplateExport:Export Template`;
  static override labelPlural = $localize`:TemplateExport:Export Templates`;
  static override toStringAttributes = ["title"];
  static override toBlockDetailsAttributes: EntityBlockConfig = {
    title: "title",
    fields: ["description"],
  };
  static override route = "admin/template-export";
  static override isInternalEntity = true;

  /**
   * human-readable label
   */
  @DatabaseField({
    label: $localize`:TemplateExport:Title`,
    dataType: TranslatableTextDatatype.dataType,
    validators: { required: true },
  })
  title: TranslatableText;

  /**
   * Additional description to guide users
   */
  @DatabaseField({
    label: $localize`:TemplateExport:Description`,
    dataType: TranslatableTextDatatype.dataType,
    // long text: keep the truncating display
    viewComponent: "DisplayLongText",
    additional: { multiline: true, rows: 5 },
  })
  description: TranslatableText;

  /**
   * The entity type(s) this template can be used with (i.e. placeholders matching the entity type)
   */
  @DatabaseField({
    label: $localize`:TemplateExport:Applicable Record Types`,
    labelShort: $localize`:TemplateExport:Record Types`,
    editComponent: "EditEntityType",
    viewComponent: "DisplayEntityType",
    isArray: true,
    validators: { required: true },
  })
  applicableForEntityTypes: string[];

  /**
   * Whether this template expects data of all selected records combined into a single
   * top-level array (`d` becomes an array in the template, to be used with carbone's
   * array/repetition syntax), instead of being applied to one record at a time.
   *
   * Such a report only makes sense for multiple records at once, so it is only offered
   * as an option when generating a file for a bulk selection, never for a single record.
   */
  @DatabaseField({
    label: $localize`:TemplateExport:Multi-Record Report`,
    description: $localize`:TemplateExport:Enable this if the template uses carbone's array syntax to list all selected records within a single generated document (e.g. a table listing multiple people), instead of generating one file per record. Only offered when generating a file for multiple selected records at once (not for a single record).`,
    dataType: "boolean",
  })
  arrayReport?: boolean;

  /**
   * How many levels of records linked *from* the exported record are available for placeholders in the template:
   * 1 (default) for the records it links to directly, 2 to also include the records those link to, and so on.
   */
  @DatabaseField({
    label: $localize`:TemplateExport:Levels of Linked Records`,
    description: $localize`:TemplateExport:How many levels of linked records are available in the template: 1 (default) for the records that the selected record links to (e.g. {d.child.name}), 2 to also include the records that those link to (e.g. {d.child.family.address}), and so on. Choose the lowest level the template needs, as every level adds data to each generated file. Records that link to the selected record are added under "Related Records to Include" instead; this setting does not apply to them, so only the records they link to directly are available there.`,
    dataType: "number",
    validators: { range: { min: 1, max: MAX_LEVELS } },
  })
  linkedRecordsLevels?: number;

  /**
   * Lists of records linking *to* the exported record (e.g. the sub-tasks of a task)
   * that are loaded and added to the data available for placeholders in the template.
   *
   * Such records are only loaded if configured here explicitly,
   * to avoid loading (and sending to the server) more data than a template needs.
   */
  @DatabaseField({
    label: $localize`:TemplateExport:Related Records to Include`,
    labelShort: $localize`:TemplateExport:Related Records`,
    description: $localize`:TemplateExport:Make records that link to the selected record available in the template (e.g. the sub-tasks of a task). Each list is available under the record type and field linking to the record and can be used with carbone's repetition syntax (e.g. {d._related.Todo.parentTask[i].subject} for the sub-tasks of a task); the placeholder to use is shown for each entry. Archived records are only included if selected.`,
    editComponent: "EditTemplateExportRelatedRecords",
    isArray: true,
  })
  relatedRecords?: TemplateExportRelatedRecords[];

  /**
   * File (storing the file name) of the template uploaded to the server.
   */
  @DatabaseField({
    label: $localize`:TemplateExport:Template File`,
    description: $localize`:TemplateExport:Upload a specially prepared document that contains placeholders, which will be replace with actual data from a specific record when generating a file (as PDF or in the format of the template).`,
    validators: { required: true },
    dataType: TemplateExportFileDatatype.dataType,
    additional: {
      acceptedFileTypes:
        ".docx, .doc, .odt, .xlsx, .xls, .ods, .pptx, .ppt, .odp",
    } as FileFieldConfig,
  })
  templateFile: string;

  /**
   * The format of the uploaded template file as its lower-case extension (e.g. "docx"),
   * if files can be generated in that format as an editable alternative to a PDF.
   */
  getEditableOutputFormat(): string | undefined {
    const extension = /\.([a-z0-9]+)$/i
      .exec(this.templateFile ?? "")?.[1]
      .toLowerCase();
    return EDITABLE_OUTPUT_FORMATS.includes(extension) ? extension : undefined;
  }

  /**
   * ID of the template file in the server-side managed API.
   *
   * This is not displayed to users - they interact with the templateFile property instead
   * while this templateId is automatically set when the file is uploaded.
   */
  @DatabaseField()
  templateId: string;

  /**
   * A string with the pattern including placeholders for the file name of the generated files.
   */
  @DatabaseField({
    label: $localize`:TemplateExport:File name pattern for generated file`,
    labelShort: $localize`:TemplateExport:File name pattern`,
    description: $localize`:TemplateExport:The filename for the resulting file when using this template. You can use the same placeholders here as in the template file itself (e.g. "my-report_{d.name}_{c.user.name}"). The file extension is set automatically.`,
    validators: { required: true },
  })
  targetFileName: string;
}
