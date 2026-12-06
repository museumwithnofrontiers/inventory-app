---
layout: default
title: Books
parent: Site families
grand_parent: User Manual
nav_order: 9
---

# Books
{: .no_toc }

*MWNF Books*, the publications site, is built by the **publications** exporter. It shows **every publication** in the inventory, in their display order.

1. TOC
{:toc}

## Common tasks

Open the book from **Inventory → Publications** for every task below. Its tables are grouped under two tabs: **Content** (Translations, Editions, Images, Documents) and **Links** (Collections, Items, Tags). Every text is Markdown, not HTML: `*italic*`, `**bold**`, `[text](https://…)` for a link ([Writing a text]({{ '/user-manual/master/items' | relative_url }}#writing-a-text)).

### Correct the title, texts or credits

1. On the **Content** tab, in **Translations**, select **Edit translation** on the row of your language.
2. Correct the **Title** and **Subtitle** (one-line fields), the **Description** and **Introduction**, and the **Author credit**, **Photography credit** and **Coordination credit** as printed.
3. Select **Save changes**.

To add a language, select **Create** in **Translations**, choose the **Language** and the publication's **Context**, and write the texts.

### Add an edition

1. On the **Content** tab, in **Editions**, select **New publication edition**.
2. Fill in its **Language**, format, edition number, **Publish year**, **ISBN**, publisher, **Pages** and the other details, and its **Display order**.
3. Turn **Visible** on when it should show, then save.

### Withdraw an edition

On the **Content** tab, in **Editions**, **Edit** the edition, turn **Visible** off, and save. It disappears from the site with its covers, sample pages and PDFs, and stays in the inventory.

### Add a cover or sample pages

1. Upload the picture: **Available Images → Available Images → Upload image**, drop the file, then **Submit**.
2. On the publication's **Content** tab, in **Images**, select **Attach image**, pick the file, then **Submit**.
3. **Edit** the new image: its **Kind** (*Cover* or *Page*), and for a cover the **Cover of edition**. Save.

### Upload the sample or credits PDF

1. On the publication's **Content** tab, in **Documents**, select **Upload document**.
2. Choose the PDF file, its kind (*Sample* or *Credits*), its **Edition**, its **Language** and its **Display order**.
3. Select **Submit**. The file is checked in the background, then listed.

### Change a book's tags

On the **Links** tab, in **Tags**: **Attach** or **Detach** the tags. The site shows every tag attached to the book.

### Link a book to a trail or to items

On the **Links** tab: **Collections** for the trails it accompanies, **Items** for the items it catalogues. **Attach** adds one, **Detach** removes it. Only an exhibition trail of the Travels site counts as a trail: another collection attached here gets no link.

## What makes up the site

**Inventory → Publications** lists them. A publication brings:

- its **editions**, one per language and format (print, print on demand, e-book…);
- its **covers** and **sample pages** (images);
- its **sample** and **credits** PDFs (documents);
- the **trails** it accompanies (its **Collections**) and the **items** it catalogues. They go into the site's data as references (name, picture, a link to the site that shows them), but the Books site's pages don't show them yet.

## What the site shows, and where it comes from

| On the site | In the panel |
|---|---|
| Title, subtitle, description, introduction | The publication's **Translations**, in its project's context. Without one in a language, a translation of another context in that language. |
| The author, photography and coordination credits | The translation's **Author credit**, **Photography credit**, **Coordination credit**, as printed. |
| Category, country, main language | The publication's **Core information**. |
| Whether the book is shown at all | The publication's **Status**: a book *In preparation* is shown nowhere, neither on the Books site nor as a book link on the Travels and Discover Islamic Art sites. Set it to *Published* when the book is ready. |
| An edition's format, edition number, year, ISBN, publisher, pages, images, plans, dimensions, binding | The publication's **Editions**, the visible ones only. |
| The covers and sample pages | The publication's **Images**, of kind *Cover* or *Page*. A cover is the **Cover of edition** of one edition. The book's main cover is the cover of a visible edition in its main language; without one, the cover of the first visible edition, then a cover with no edition. |
| The sample and credits PDFs | The publication's **Documents**. |
| Tags | Every tag on the publication's **Tags** table. |

![The editions of a publication]({{ '/user-manual/images/publication-editions.png' | relative_url }})

## Editions

**New publication edition** adds an edition; **Edit** on a row changes it. Each edition has a **Visible** switch: **an edition that is not visible is not shown anywhere**, and neither are its covers, sample pages or the PDFs attached to it. Use it to withdraw an edition without deleting it.

## Documents: sample and credits PDFs

![The documents of a publication]({{ '/user-manual/images/publication-documents.png' | relative_url }})

Publication documents are public: the site links to them at a stable address, `/doc/<id>.pdf`. They are served as uploaded, without a stamp. A document attached to an edition follows the edition's **Visible** switch; a document with no edition is always shown. A document is listed only once its file has been checked.

## Things to know

- A publication's **Status** is its readiness: *In preparation* keeps the whole book off every site. Withdraw a single edition with its **Visible** switch.
- **New books** is the site's own list: the books whose newest visible edition is from the most recent year any book has an edition in. Nothing in the panel marks a book as new; give the edition its **Year**.
- A country or project with no name in a book's language is named in English on that book's page (the site's fallback): add the name in that language to name it there.
- The editions' shop links are not shown on the site.
- In a language where a book has no visible edition, its page shows the book's own texts in that language and its main cover.
- The region some imported books carry (Tyrol, Sicily), a tag of category **region** on the book, is not shown on the site, and is not in the site's data.
- Old links to books.museumwnf.org (a book, a category, a search) will open the matching page once that address points to the new site.
- A publication linked to a Travels trail also appears on the Travels site, and an *Islamic Art in the Mediterranean* book can appear as the travel book of Islamic Art item sheets ([Discover Islamic Art]({{ '/user-manual/sites/islamicart' | relative_url }})).

## Settings outside the panel

None in the instance file. The labels, menus and pages are in the website repository. The header and footer links go to the MWNF portal (www.museumwnf.org); their addresses are shared by every site. The development team changes them on request.
