import {
  type ChangeDetails,
  type ChangeEntry,
  recordChange,
} from "./run-log.js";

type HttpError = Error & { status: number; response: { status: number } };

function throwHttpError(res: Response): never {
  const error = new Error(`HTTP ${res.status}`) as HttpError;
  error.status = res.status;
  error.response = { status: res.status };
  throw error;
}

function shouldTryAltPath(status: number): boolean {
  return status === 404 || status === 405;
}

/**
 * Standalone CouchDB client for server-side CLI/admin use.
 *
 * Deliberately *not* built on the app's {@link RemotePouchDatabase}: that class
 * is coupled to the Angular/browser runtime (Keycloak token auth, NgZone,
 * AlertService, `pouchdb-browser`, the per-user `DB_PROXY_PREFIX`). This client
 * instead targets CouchDB directly with admin Basic auth and adds admin-only
 * concerns the in-app class intentionally lacks — direct/proxied path fallback
 * and multi-org bulk operations (see {@link OrgRunner} / `runForAllOrgs`).
 */
export class Couchdb {
  private baseUrl: string;
  private authHeader: string;

  constructor(
    public url: string,
    private password: string,
    private username: string = "admin",
  ) {
    this.baseUrl = `https://${url}/db`;
    this.authHeader =
      "Basic " + Buffer.from(`${username}:${password}`).toString("base64");
  }

  async get<R = unknown>(path: string, db?: string): Promise<R> {
    if (!path.startsWith("/")) path = "/" + path;
    if (db) path = `/${db}${path}`;

    const headers = { Authorization: this.authHeader };
    let res = await fetch(`${this.baseUrl}/couchdb${path}`, { headers });
    if (!res.ok) {
      res = await fetch(`${this.baseUrl}${path}`, { headers });
    }
    if (!res.ok) throwHttpError(res);
    const data = await res.json();
    return data.rows ?? data;
  }

  async getAll(prefix: string, db = "app"): Promise<unknown[]> {
    if (!prefix.includes(":")) prefix += ":";
    const body = {
      include_docs: true,
      startkey: prefix,
      endkey: prefix + "￰",
    };
    const path = `${db}/_all_docs`;

    let res = await this.post_(`${this.baseUrl}/couchdb/${path}`, body);
    if (!res.ok && shouldTryAltPath(res.status)) {
      res = await this.post_(`${this.baseUrl}/${path}`, body);
    }
    if (!res.ok) throwHttpError(res);
    const data = await res.json();
    return data?.rows.map(({ doc }: { doc: unknown }) => doc) ?? [];
  }

  /** writes all docs in one request; each doc is recorded in the change journal with its own result */
  async putAll(docs: unknown[], db = "app"): Promise<unknown> {
    const path = `${db}/_bulk_docs`;
    const change = (doc: unknown): Omit<ChangeEntry, "time" | "org" | "ok"> => {
      const { _id, _rev } = (doc ?? {}) as { _id?: string; _rev?: string };
      return {
        operation: "bulk-docs",
        db,
        docId: _id,
        revBefore: _rev,
        after: doc,
      };
    };
    let rows: { id?: string; rev?: string; error?: string; reason?: string }[];
    try {
      let res = await this.post_(`${this.baseUrl}/couchdb/${path}`, { docs });
      if (!res.ok && shouldTryAltPath(res.status)) {
        res = await this.post_(`${this.baseUrl}/${path}`, { docs });
      }
      if (!res.ok) throwHttpError(res);
      rows = await res.json();
    } catch (err) {
      for (const doc of docs) {
        this.recordChange({ ...change(doc), ok: false, error: errorText(err) });
      }
      throw err;
    }
    // `_bulk_docs` answers in the order of the docs
    docs.forEach((doc, i) => {
      const row = rows?.[i] ?? {};
      this.recordChange({
        ...change(doc),
        docId: change(doc).docId ?? row.id,
        revAfter: row.rev,
        ok: !row.error,
        ...(row.error ? { error: `${row.error}: ${row.reason}` } : {}),
      });
    });
    return rows;
  }

  /**
   * @param change details for the change journal, e.g. the doc as it was `before`
   */
  async put(
    path: string,
    data: unknown,
    db?: string,
    headers?: Record<string, string>,
    change?: ChangeDetails,
  ): Promise<unknown> {
    if (!path.startsWith("/")) path = "/" + path;
    if (db) path = `/${db}${path}`;
    const [targetDb, ...docPath] = path.slice(1).split("?")[0].split("/");
    return this.journaled(
      {
        operation: "put",
        db: targetDb,
        docId: decode(docPath.join("/")),
        revBefore: (data as { _rev?: string } | undefined)?._rev,
        ...change,
        after: data,
      },
      () => this.put_(path, data, headers),
      (result) => (result as { rev?: string } | undefined)?.rev,
    );
  }

  private async put_(
    path: string,
    data: unknown,
    headers?: Record<string, string>,
  ): Promise<unknown> {
    const opts = {
      method: "PUT",
      headers: {
        Authorization: this.authHeader,
        "Content-Type": "application/json",
        ...headers,
      },
      body: JSON.stringify(data),
    };
    let res = await fetch(`${this.baseUrl}/couchdb${path}`, opts);
    if (!res.ok && shouldTryAltPath(res.status)) {
      res = await fetch(`${this.baseUrl}${path}`, opts);
    }
    if (!res.ok) throwHttpError(res);
    const result = await res.json();
    return result?.docs ? result.docs : result;
  }

  /**
   * PUT a raw attachment binary. `path` must already include the attachment
   * name and `?rev=` query string, e.g. `Child:abc123/dateienAusFreinet2?rev=3-xyz`
   * — this method does not manage revs itself, callers own that (mirrors the
   * app's own `CouchdbFileService` convention of the same shape).
   *
   * @param change details for the change journal, e.g. where a restored file was copied from
   */
  async putAttachment(
    path: string,
    data: Buffer,
    contentType: string,
    db = "app-attachments",
    change?: ChangeDetails,
  ): Promise<{ ok: boolean; id: string; rev: string }> {
    if (!path.startsWith("/")) path = "/" + path;
    path = `/${db}${path}`;
    const [docPath, query] = path.split("?");
    const [, docId, ...attachment] = docPath.slice(1).split("/");
    return this.journaled(
      {
        operation: "attachment",
        db,
        docId: decode(docId),
        attachment: decode(attachment.join("/")),
        revBefore: new URLSearchParams(query ?? "").get("rev") ?? undefined,
        ...change,
        after: { contentType, size: data.length },
      },
      () => this.putAttachment_(path, data, contentType),
      (result) => result.rev,
    );
  }

  private async putAttachment_(
    path: string,
    data: Buffer,
    contentType: string,
  ): Promise<{ ok: boolean; id: string; rev: string }> {
    const opts = {
      method: "PUT",
      headers: {
        Authorization: this.authHeader,
        "Content-Type": contentType,
      },
      // Node's fetch accepts a Buffer body fine at runtime; the mismatch here is
      // this project's DOM+Node lib combination disagreeing on BodyInit's generic
      // ArrayBuffer parameter, not an actual incompatibility.
      body: data as BodyInit,
    };
    let res = await fetch(`${this.baseUrl}/couchdb${path}`, opts);
    if (!res.ok && shouldTryAltPath(res.status)) {
      res = await fetch(`${this.baseUrl}${path}`, opts);
    }
    if (!res.ok) throwHttpError(res);
    return res.json();
  }

  /** Whether a database exists at all (as opposed to a doc within it). */
  async databaseExists(db: string): Promise<boolean> {
    const headers = { Authorization: this.authHeader };
    let res = await fetch(`${this.baseUrl}/couchdb/${db}`, { headers });
    if (!res.ok && shouldTryAltPath(res.status)) {
      res = await fetch(`${this.baseUrl}/${db}`, { headers });
    }
    if (res.ok) return true;
    if (res.status === 404) return false;
    throwHttpError(res);
  }

  /**
   * Idempotent: a 412 (already exists) is treated as success, not an error.
   * Only an actual creation is recorded in the change journal.
   */
  async createDatabase(db: string): Promise<void> {
    const opts = { method: "PUT", headers: { Authorization: this.authHeader } };
    const change = { operation: "create-database", db } as const;
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}/couchdb/${db}`, opts);
      if (!res.ok && shouldTryAltPath(res.status)) {
        res = await fetch(`${this.baseUrl}/${db}`, opts);
      }
      if (!res.ok && res.status !== 412) throwHttpError(res);
    } catch (err) {
      this.recordChange({ ...change, ok: false, error: errorText(err) });
      throw err;
    }
    if (res.ok) this.recordChange({ ...change, ok: true });
  }

  /** run a write and record it in the change journal, also if it fails */
  private async journaled<T>(
    change: Omit<ChangeEntry, "time" | "org" | "ok">,
    write: () => Promise<T>,
    revAfter: (result: T) => string | undefined,
  ): Promise<T> {
    try {
      const result = await write();
      this.recordChange({ ...change, revAfter: revAfter(result), ok: true });
      return result;
    } catch (err) {
      this.recordChange({ ...change, ok: false, error: errorText(err) });
      throw err;
    }
  }

  /** the entry with the time and this org, in a readable order: what, result, then the content */
  private recordChange({
    operation,
    db,
    docId,
    attachment,
    revBefore,
    revAfter,
    ok,
    error,
    ...content
  }: Omit<ChangeEntry, "time" | "org">): void {
    recordChange({
      time: new Date().toISOString(),
      org: this.url,
      operation,
      db,
      docId,
      attachment,
      revBefore,
      revAfter,
      ok,
      error,
      ...content,
    });
  }

  /**
   * For queries (`_find`, `_all_docs`, `_bulk_get`, ...) only: unlike the write methods, it is not recorded in
   * the change journal. Write with {@link putAll} instead of posting to `_bulk_docs`.
   */
  async post(path: string, data: unknown): Promise<unknown> {
    if (!path.startsWith("/")) path = "/" + path;
    let res = await this.post_(`${this.baseUrl}/couchdb${path}`, data);
    if (!res.ok && shouldTryAltPath(res.status)) {
      res = await this.post_(`${this.baseUrl}${path}`, data);
    }
    if (!res.ok) throwHttpError(res);
    const result = await res.json();
    return result?.docs ? result.docs : result;
  }

  find(query: unknown, db = "app"): Promise<unknown> {
    return this.post(`/${db}/_find`, query);
  }

  private post_(url: string, data: unknown): Promise<Response> {
    return fetch(url, {
      method: "POST",
      headers: {
        Authorization: this.authHeader,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    });
  }
}

function decode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
