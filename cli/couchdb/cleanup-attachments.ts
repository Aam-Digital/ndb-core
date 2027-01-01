import type { Couchdb } from "../lib/couchdb-client.js";

interface AllDocsRow {
  id: string;
  value: { rev: string };
}

export interface OrphanedAttachment {
  _id: string;
  _rev: string;
}

/**
 * `app-attachments` documents whose entity no longer exists in `app` — left
 * behind because attachment cleanup used to run client-side and could race
 * replication (see Aam-Digital/replication-backend#317).
 */
export async function findOrphanedAttachments(
  couchdb: Couchdb,
): Promise<OrphanedAttachment[]> {
  const attachmentRows = await couchdb.get<AllDocsRow[]>(
    "/app-attachments/_all_docs",
  );
  const entityRows = await couchdb.get<AllDocsRow[]>("/app/_all_docs");
  const entityIds = new Set(entityRows.map((row) => row.id));

  return attachmentRows
    .filter((row) => !entityIds.has(row.id))
    .map((row) => ({ _id: row.id, _rev: row.value.rev }));
}

interface BulkDocResult {
  id: string;
  ok?: boolean;
  error?: string;
  reason?: string;
}

export interface FailedAttachmentDeletion {
  id: string;
  reason: string;
}

export interface CleanupAttachmentsResult {
  deleted: string[];
  failed: FailedAttachmentDeletion[];
}

export async function deleteOrphanedAttachments(
  couchdb: Couchdb,
  orphans: OrphanedAttachment[],
): Promise<CleanupAttachmentsResult> {
  if (orphans.length === 0) {
    return { deleted: [], failed: [] };
  }
  const docs = orphans.map((orphan) => ({ ...orphan, _deleted: true }));
  const rawResults = await couchdb.putAll(docs, "app-attachments");
  const results = Array.isArray(rawResults)
    ? (rawResults as BulkDocResult[])
    : [];

  const deleted: string[] = [];
  const failed: FailedAttachmentDeletion[] = [];

  for (const row of results) {
    if (row?.ok === true) {
      deleted.push(row.id);
    } else {
      const reason =
        [row?.error, row?.reason].filter(Boolean).join(": ") ||
        "unknown error";
      failed.push({ id: row?.id ?? "unknown", reason });
    }
  }

  return { deleted, failed };
}
