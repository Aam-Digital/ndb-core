---
title: Generating PDF files for a record
category: general
status: published
position: 150
id: 9267
slug: 1757688473-generating-pdf-files-for-a-record
syncHash: e31149852342
---

Aam Digital enables you to generate custom PDF files tailored to specific requirements or formats. The “File Generation” feature let's you upload templates (Word documents) with placeholders to generate a PDF from them.

You can use normal office files (e.g., .docx, .xlsx, .pptx or their open alternatives .odt, .ods, .odp) as templates. With such templates, you can, for example, craft personalized contracts for each beneficiary without the need to create documents manually, copy and pasting names and other details. You can save a template in the system and reuse it for other beneficiaries, significantly reducing the time spent on paperwork.

Through this guide, we will demonstrate how to generate a PDF file:

1. Prepare a template file

2. Add an "Export Template" in Aam Digital, uploading your template file

3. Generate custom PDFs based on the template from your records in Aam Digital

Also see the notes on advanced template functions and placeholders at the bottom of this guid.

## **1. Placeholders in your template**

Your template must include placeholders that the system can use to pull in and replace with actual data.

These placeholders must match the “Field ID” of the field in the data structure of the record in Aam Digital. You can find this in the form editor of the admin user interface (Edit data structure -> Detail view) when you edit a specific field to display its details.

> We are working on a user interface that will help you generate placeholders more easily.

For example, I want the name of a child in my template. To find the “Field ID,” follow these steps:

* Navigate to Children from the main menu> Edit Data structure> Detail view

* Click on the required field >“Edit Field”

* Copy the text in “Field ID”

![](image-1.png)

Use this field ID in the template of your choice. The field ID, which is a placeholder, will be replaced with actual data when the file is generated.

A placeholder in the document must be inside curly braces { }, and the ID is prefixed with “d.” (as in “d” for data record). For example, the text **`{d.name}`** is replaced with the value in the “Name” field of the respective record.

At the bottom of this guide you can find further options for advanced templating needs.

### Placeholders from current user profile

In addition to the fields of a selected record, you can also use placeholders to fill data from your own user profile. For example, preparing a letter that ends with your name (and let's your colleagues use the same template, filling their name automatically).

Use **`{c.user.name}`** placeholders for this. "c.user." is a fixed prefix, followed by any field ID of the record that is linked to your own user account. The placeholders otherwise work the same as explained above - they simple use data from your user record instead.

## **2. Upload your template:**

Now that you have the required data that needs to be pulled, we will upload this template into Aam Digital.

* Open the Admin Overview from the main menu

* Select "Configure Export Templates > Add New"

* You can upload your template in the field "Template file"

* ... and select the applicable entity with which the template will be linked. (i.e., for which kinds of records you are able to generate files with this template)

* Then click "Save"

![](image-2.png)

## **3. Generate File from Template**

In our example, we selected Child as our entity type for which this template is designed.

* Navigate to Children from the main menu

* Click on a child record whose document you want to create

* Click on the three-dot menu in the top-right-hand corner

* Click on “Generate File”

* In the field “Template”, select the template created in the previous step

![](image-3.png)

* Click on “Generate File”

![](image-4.png)

The customized document will be created, with placeholders replaced by the actual data.

# Advanced Templating: Formatting and special placeholders

The PDF generation is built upon the open source software [***carbone.io***](http://carbone.io)

You can use any formatters and special placeholders the system provides. For example:

* dropdown fields require an additional suffix `.label`: e.g. `{d.category.label}`

* [inject the current date when the file is generated](https://carbone.io/documentation/design/formatters/date.html#current-date): `{c.now:formatD('YYYY-MM-DD')}`

* use address parts of a "location" field:  \
  `{d.address.road} {d.address.house_number} `\
  `{d.address.postcode} {d.address.city}`

  * where `address` is the "location" field's ID

  * This allows you to also format an address in multiple lines e.g. for postal mail

* [format or calculate based on date values](https://carbone.io/documentation/design/formatters/date.html#formatd-patternout-patternin)

* [showing some text based on conditions](https://carbone.io/documentation/design/conditions/inline-conditions.html)

* ... and many more: [carbone.io Documentation](https://carbone.io/documentation/design/overview/getting-started.html)

Some functionality is a bit technical but please refer to the user documentation about [carbone.io](http://carbone.io) templates and feel free to experiment.
