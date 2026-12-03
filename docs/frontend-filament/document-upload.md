---
layout: default
title: Document Upload Pipeline
nav_order: 1
parent: Filament Admin Frontend
---

# Document Upload Pipeline

PDF documents attach to an **item** (`ItemDocument`, for example a condition report or provenance paperwork) or to a **publication** (`PublicationDocument`, its sample or credits PDF). Both are uploaded in the panel, from the record's **Documents** relation manager, and go through one pipeline: the upload lands privately, a queued listener validates it, and only a valid file becomes a document.

## The pipeline

1. **Upload.** The relation manager's header `upload` action holds a `FileUpload` field. It stores the browser's file under a random name on the private pending disk (`localstorage.uploads.documents`: disk `local`, directory `document_uploads/`). The same form takes the document's metadata: language, title and display order for an item; kind (sample or credits), edition, language and display order for a publication.
2. **Stage.** The action creates a `DocumentUpload` row: the item (`item_id`) or the publication (`publication_id`, `publication_edition_id`, `kind`), the metadata, the pending file's name, the browser's original filename, the MIME type, the size, and `uploaded_by`, the current user. It dispatches `DocumentUploadEvent` and returns at once; the panel says the document will appear once it is validated.
3. **Validate, on the queue.** `DocumentUploadListener` implements `ShouldQueue`. It checks only what Laravel's `File` rule can check:
   - size between `min_size` and `max_size` (kilobytes);
   - extension in `extensions` (`pdf`);
   - MIME type, guessed from the file's bytes by Symfony's guesser, in `mime` (`application/pdf`).

   It doesn't parse the PDF or scan it for malware.
4. **Promote.** A valid file is copied to the private documents disk (`localstorage.documents`: disk `document-originals`, directory `documents/`). The listener then creates the `ItemDocument` or `PublicationDocument`, with the same id as the `DocumentUpload`, and deletes the pending file and the `DocumentUpload` row. An item document keeps the pending file's name; a publication document is stored as `{id}.pdf`. Without a display order, the document goes last.
5. **Reject.** A file that fails a check, a pending file that is missing or unreadable, or any error while processing, all end the same way: the pending file and the `DocumentUpload` row are deleted, the reason is logged, and the uploader receives an e-mail (`ItemDocumentUploadRejected`, on the `mail` channel) naming the file, the record and a short, generic reason. An exception message never reaches the user.

A `DocumentUpload` is transient: every row is deleted at the end of processing, accepted or rejected. It exists so the metadata and the uploader survive the hop from the request to the queue worker, and so a stuck upload can be found. It has a migration, a factory and tests, but no API resource, controller or seeder: documents are uploaded only from the panel.

## Relation manager actions

| Where | Action | What it does | Who may use it |
|---|---|---|---|
| Header | `upload` | Opens the upload form above | `update` on the item or publication |
| Row | `download` | Streams the stored PDF as an attachment | `view` on the document |
| Row | `edit` | A modal on the metadata only; it never replaces the file | `update` on the item or publication |
| Row | `delete` | Deletes the document and its file | `update` on the item or publication |

To replace a file, upload a new document and delete the old one. The relation manager uses `AuthorizesRelationMutations`; `upload` and `download` are custom actions, so each carries its own `->visible()` check. `tests/Filament/RelationManagerConventionTest.php` pins these action names.

## Download routes

`AdminPanelProvider` registers one download route per kind, inside the panel's authentication:

- `/admin/items/{item}/documents/{itemDocument}/download`
- `/admin/publications/{publication}/documents/{publicationDocument}/download`

Each controller (`App\Http\Controllers\Filament\ItemDocumentController`, `PublicationDocumentController`) answers 404 when the document doesn't belong to the record in the URL, authorizes `view` on the document through its policy, and calls the API controller's `download()`, so the disk and path logic exist once. The management API's `GET /api/item-document/{itemDocument}/download` and `GET /api/publication-document/{publicationDocument}/download` use the same method.

## Public publication documents

An `ItemDocument` is never served publicly. A `PublicationDocument` is: `/doc/{uuid}.pdf` streams it from the private documents disk, as stored, never stamped. The route sits outside the web middleware group (no session, cookie or CSRF token) with its own throttle, accepts no query parameters, and serves only a `PublicationDocument`'s stored name. It is the stable URL the Publications website links to.

## Deletion and orphans

`ItemDocument` and `PublicationDocument` use `DeletesDocumentFileOnDelete`: deleting the row, from the panel, the API or the console, deletes its file from the documents disk. A database cascade, such as deleting the item or publication itself, skips that hook and leaves the file behind. Two commands sweep what is left:

| Command | What it finds |
|---|---|
| `documents:cleanup-orphans` | Files on the documents disk that no `ItemDocument` or `PublicationDocument` references |
| `documents:cleanup-pending` | `DocumentUpload` rows whose queued validation never completed, and their pending files |

Both are dry runs by default and take `--delete`, `--force`, `--older-than` (default `1h`, so a file or row still being processed is left alone), `--limit` and `--json`, like the image cleanup commands.

## How it differs from the image pipeline

| Images | Documents | Why |
|---|---|---|
| Two stages: `ImageUpload`, then a reusable `AvailableImage` pool | One stage: `DocumentUpload` becomes the document directly | An image can be attached to many kinds of record and is uploaded from several places. A document has one owner for its whole life, so there is nothing to pool, and no attach or detach step. |
| `ImageUploadListener` runs in the request and decodes and resizes the image | `DocumentUploadListener` runs on the queue and checks size, extension and MIME type only | The upload action never waits for validation. |
| Three disks: uploads, originals, and the public pictures cache | Two private disks: pending uploads and documents | Documents are never burned with a copyright, so there is no rendition cache. |
| Served publicly through `/pub`, with the copyright burned in | Item documents never public; publication documents at `/doc`, unstamped | Pictures are public content that always carries its copyright; item documents are internal paperwork. |
| `*Image` models implement `StreamableImageFile` and `HasCopyright` and are listed in `AttachedImageRegistry` | Documents implement none of these and are not in the registry | That contract serves `/pub` and copyright resolution, which documents don't use. |

## Configuration

`config/localstorage.php`:

| Key | Default | Environment variable |
|---|---|---|
| `uploads.documents.disk` | `local` | `UPLOAD_DOCUMENTS_DISK` |
| `uploads.documents.directory` | `document_uploads` | `UPLOAD_DOCUMENTS_DIRECTORY` |
| `uploads.documents.min_size` | `1` (KB) | `UPLOAD_DOCUMENTS_MIN_SIZE` |
| `uploads.documents.max_size` | `20480` (KB, 20 MB) | `UPLOAD_DOCUMENTS_MAX_SIZE` |
| `uploads.documents.extensions` | `pdf` | `UPLOAD_DOCUMENTS_EXTENSIONS` |
| `uploads.documents.mime` | `application/pdf` | `UPLOAD_DOCUMENTS_MIME_TYPES` |
| `documents.disk` | `document-originals` | `DOCUMENTS_DISK` |
| `documents.directory` | `documents` | `DOCUMENTS_DIRECTORY` |

The `document-originals` disk (`config/filesystems.php`) is private, under `storage/app/private/document-originals`. Neither disk may ever be `public`: a document on the public disk would be reachable by anyone who guesses its URL.

## Tests

- `tests/Event/DocumentUpload/`: the listener, for item and publication documents.
- `tests/Filament/RelationManagerConventionTest.php`: the relation manager actions.
- `tests/Configuration/DocumentOriginalsDiskConfigurationTest.php`: the documents disk stays private.
