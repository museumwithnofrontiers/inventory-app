---
layout: default
title: 5. Partners and visit information
parent: Master manual
grand_parent: User Manual
nav_order: 5
---

# 5. Partners and visit information
{: .no_toc }

1. TOC
{:toc}

## Partners

A **partner** is a museum, an institution or another organisation that provides content. The sites print a partner on the item sheets of the items it holds, and in their partner lists.

The same museum can appear more than once in the **Partners** list, once per legacy project that recorded it: the *Museum für Islamische Kunst* exists for Discover Islamic Art, for the galleries and for other projects. Check the **Project** before you edit, and edit the record of the project whose site you maintain.

### The partner's fields

![A partner's Core Information]({{ '/user-manual/images/partner-view.png' | relative_url }})

| Field | What it does |
|---|---|
| **Type** | Museum, institution, individual… |
| **Country**, **Project** | |
| **Monument item** | For a partner that is a monument: the monument item. |
| **Category** | The partner's category, as imported. |
| **Featured** | The Portal's own selection: the partner is shown in the featured strip of Explore and the galleries. |
| **City** | The city as Sharing History's partner list prints it, for every language. |
| **Latitude**, **Longitude**, **Map zoom** | The partner's position on the maps. |

### The partner's tabs

| Tab | What it holds |
|---|---|
| **Owned items** | The items the partner holds. |
| **Translations** | The partner's texts per language and context: **name**, **Also known as** (another name, as written), **City (display)**, **description**, the address and contact lines. |
| **Collection participations** | The collections the partner takes part in, with its level and visibility. |
| **Images** | Pictures of the partner's building or collection ([chapter 3]({{ '/user-manual/master/images' | relative_url }})). |
| **Logos** | The partner's logos ([chapter 3]({{ '/user-manual/master/images' | relative_url }}#partner-logos)). |
| **Links** | The partner's website, shop, virtual visit… |
| **Visit information** | How to visit the partner (below). |
| **Contacts** | The partner's contact persons. |

### Editing the partner's texts

1. On the partner's **Translations** tab, select **Edit translation** on the row of your language (most partners have one context, *Default Context*). To add a language, select **Create**.
2. Correct the fields, then select **Save changes**:
   - **Basic Information**: **Name** and **City (display)** are one-line fields; **Also known as** and **Description** are Markdown text boxes.
   - **Address**: **Address line 1**, **Address line 2** and **Postal code** are one-line fields; **Address notes** is a text box.
   - **Contact Information**: **Contact name**, **Phone**, **Fax**, **General email**, **Press email** and **Website** are one-line fields; **Contact notes** is a text box.

Write Markdown, not HTML ([Writing a text]({{ '/user-manual/master/items' | relative_url }}#writing-a-text)).

### Participations: whether a site lists the partner

A partner appears in a site's partner list through its **participation** in the site's collection or project.

![The collection participations of a partner]({{ '/user-manual/images/partner-participations.png' | relative_url }})

| Field | What it does |
|---|---|
| **Level** | *Partner* (provides content directly), *Associated Partner* (supports the collection), *Minor Contributor*, *Material provider* (has made its material available), or empty: no level (an item's owner, or a gallery affiliate). The project sites list only partners with a level. |
| **Visible** | Off: the partner is left out of the list. Its items still show. |
| **Parent partner** | Optional: another partner of the same collection that this partner takes part through (an associated museum under its main partner). Only the collection's own partners are offered. |

**Attach** adds a participation, **Edit** changes its level, visibility or parent partner, **Detach** removes it. You can do the same from the collection's **Partners** tab.

{: .note }
The **Type** column says where a participation came from. Only the links of type **Collection** can be edited or detached. A partner's part in a project, which most sites' partner lists use, is a **Collection** link on the project's top collection (the one named like the project). The links of type **Exhibition** and **Gallery** (a thematic exhibition's or gallery's partners) came with the import: the tab shows them, without **Edit** or **Detach**, and the collection's **Partners** tab doesn't list them. Ask the team to change one.

### Contacts

The **Contacts** tab holds the partner's contact persons: name, title, e-mail, phone, fax, in their order (contact person 1, 2…). Some sites print the first two. These are personal data: change them only at the partner's request, and never copy them anywhere else.

## Visit information

**Visit information** tells a visitor how to reach a place and when it is open. The same model serves three kinds of record:

- **monuments** (an item's **Visit** tab);
- **locations** of Explore and Travels (a collection's **Visit information** tab);
- **partners** (a partner's **Visit information** tab).

![The Visit tab of a monument]({{ '/user-manual/images/visit-information.png' | relative_url }})

Each row is for one language and one context. **New visit information** adds a row; **Edit** changes one. The fields:

| Section | Field | What it holds |
|---|---|---|
| **Getting there** | **How to reach** | Directions. |
| | **Address** | |
| | **Opening hours** | |
| | **Practical information** | Anything else a visitor needs. |
| **Contact** | **Institution** | The institution responsible for the place. |
| | **Contact**, **Phone**, **Fax**, **E-mail**, **Website** | The place's contact lines. |

**How to reach**, **Address**, **Opening hours**, **Practical information**, **Institution** and **Contact** are Markdown text boxes; **Phone**, **Fax**, **E-mail** and **Website** are one-line fields. Every text is kept as written, in Markdown, not HTML. As for the item translations, edit the row in the context of the site you maintain.
