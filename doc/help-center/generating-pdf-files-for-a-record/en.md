---
title: Generating PDF files for a record
category: general
status: published
position: 150
id: 9267
---

Aam Digital generates documents for your records from templates: contracts, certificates, letters or lists, filled in with the data of one record or of many. You upload a template (an office file with placeholders) once and reuse it for every record.

You can use normal office files (e.g., .docx, .xlsx, .pptx or their open alternatives .odt, .ods, .odp) as templates. The generated file is a PDF, or an editable file in the format of your template if you want to adjust it before sending or printing.

In this guide you will:

1. Prepare a template file with placeholders

2. Add an export template in Aam Digital, uploading your template file

3. Generate files from the template, for one record or for several at once

Also see the notes on advanced template functions at the bottom of this guide.

## **1. Placeholders in your template**

Your template must include placeholders that the system replaces with actual data.

A placeholder must match the **Field ID** of a field in the data structure of the record. A placeholder in the document is written in curly braces { }, and the ID is prefixed with "d." (for "data of the record"). For example, `{d.name}` is replaced with the value of the "Name" field of the record.

To find the **Field ID** of a field, for example for the name of a child:

1. Open the list or a record of that record type (e.g. **Children** in the main menu)

2. Click the three-dot menu in the top-right corner and select **Configure Data Structure**

3. Open the tab **Details View & Fields**

4. Click **Edit Field** at the field you need

5. Copy the text from **Field ID (readonly)**

![The settings of the field "Name" with its Field ID "name" selected](field-id.png)

Use this field ID in your template, e.g. as `{d.name}`. Fields and their IDs depend on how your system is set up.

### Placeholders from linked records

If a record has a field that links to another record (for example a field "school" that links to a school), you can also use the details of the linked record. Add the ID of a field of the linked record after the field ID of the link:

- `{d.school.name}`: the name of the linked school
- `{d.school.address}`: its address

If the field can link to several records, use carbone's list syntax: `{d.children[0].name}` for the first one, or `{d.children[i].name}` in a table row to list all of them (see the [carbone.io documentation](https://carbone.io/documentation.html#repetitions)).

By default, only records that are linked _directly_ from the record are available. If a sponsorship links to a child and the child links to a family, the template can use the child's details (`{d.child.name}`), but not the family's. To also reach the links of linked records (e.g. `{d.child.family.address}`), set **Levels of Linked Records** in the export template (see step 2) to 2. Use the lowest level your template needs: every level adds data to each generated file.

### Placeholders from records that link to the record

To list records that link _to_ the record, for example the sub-tasks of a task, add them in the export template under **Related Records to Include** (see step 2). The template form then shows the placeholder to use for each entry, e.g. `{d._related.Todo.parentTask[i].subject}` in a table row.

### Placeholders from your own user profile

In addition to the fields of a selected record, you can fill in data from your own user profile. For example, prepare a letter that ends with your name and let your colleagues use the same template, with their own name filled in automatically.

Use `{c.user.name}` for this. "c.user." is a fixed prefix, followed by any field ID of the record that is linked to your own user account.

## **2. Upload your template**

1. Open **Admin** > **Admin Overview** from the main menu

2. Select **Export Templates** and click **Add New**

3. Enter a **Title** for the template and select the **Applicable Record Types**, i.e. for which kinds of records you can generate files with this template

4. Upload your template in the field **Template File**

5. Enter a **File name pattern for generated file**. You can use placeholders here, too, e.g. `contract_{d.name}`. The file extension is added automatically.

6. Optional: set **Levels of Linked Records** and **Related Records to Include** for placeholders from other records (see step 1)

7. Optional: enable **Multi-Record Report** if the template lists several records in one document (see "Generating one document for several records" below)

8. Click **Save**

![The form of an export template with its title, record types, levels of linked records and file name pattern](export-template.png)

## **3. Generate a file from the template**

In our example, we selected **Child** as the record type for which the template is designed.

1. Open the child record for which you want to create the document

2. Click the three-dot menu in the top-right corner and select **Generate File**

3. In the field **Template**, select the template you created

4. Under **File format**, choose **PDF** or **Editable file** (in the format of your template, e.g. .docx). This choice only appears for templates in .docx, .xlsx, .pptx, .odt, .ods or .odp format (not the older .doc, .xls or .ppt).

5. Click **Generate File**

   ![The dialog "Generate File from Template" with a template selected and the choice between PDF and an editable file](generate-file.png)

The document is created, with the placeholders replaced by the actual data.

## **Generating files for several records**

You can generate files for many records at once, for example a letter for every child in a class.

1. In a list, click the three-dot menu in the top-right corner and select **Bulk Actions**

2. Select the records with the checkboxes

3. In **Select Bulk Action**, choose **Generate File**

4. Select the **Template**

5. Under **Multiple records**, choose how to get the files:
   - **Create .zip file with one file per record**
   - **Combine all records into a single PDF**: one PDF with the pages of all records. This is only available for the **PDF** format; editable files always come as a .zip file.

6. Click **Generate File**

   ![The dialog "Generate File from Template" for several selected records, with the choices for the file format and for multiple records](generate-files-several-records.png)

### Generating one document for several records

If you want one document that lists all selected records, for example a table of all selected people, use a template with a list in it.

1. In the template, use carbone's list syntax with `d` as the list of records, e.g. `{d[i].name}` in a table row (see the [carbone.io documentation](https://carbone.io/documentation.html#repetitions))

2. Enable **Multi-Record Report** in the export template (see step 2)

When you select several records, such a template is generated as a single file, and you do not have to choose under **Multiple records**. It is not offered for a single record.

Good to know:

- You only see the templates that were created for the record type you are working with.
- If you do not see **Generate File** at all, ask your system administrator whether file generation is set up for your system.
- Records that you are not permitted to see are not available to the placeholders, so their fields stay empty.
- Placeholders from linked records are looked up for every generated file. Keep **Levels of Linked Records** as low as possible, especially when generating many files at once.

## Advanced templating: formatting and special placeholders

The file generation is built upon the open source software [**_carbone.io_**](http://carbone.io)

You can use any formatters and special placeholders the system provides. For example:

- dropdown fields require an additional suffix `.label`: e.g. `{d.category.label}`

- [inject the current date when the file is generated](https://carbone.io/documentation/design/formatters/date.html#current-date): `{c.now:formatD('YYYY-MM-DD')}`

- use address parts of a "location" field: \
  `{d.address.road} {d.address.house_number} `\
  `{d.address.postcode} {d.address.city}`
  - where `address` is the "location" field's ID

  - This allows you to also format an address in multiple lines e.g. for postal mail

- [format or calculate based on date values](https://carbone.io/documentation/design/formatters/date.html#formatd-patternout-patternin)

- [showing some text based on conditions](https://carbone.io/documentation/design/conditions/inline-conditions.html)

- ... and many more: [carbone.io Documentation](https://carbone.io/documentation/design/overview/getting-started.html)

Some functionality is a bit technical but please refer to the user documentation about [carbone.io](http://carbone.io) templates and feel free to experiment.
