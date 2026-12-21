import type { Page } from "#e2e/fixtures.js";

/*
 * The audit database of the replication-backend, faked for the Change Log
 * (used by e2e/tests/change-history.spec.ts and the Help Center screenshots).
 */

/** The conditions of the change log's Mango query this stub needs to honour. */
interface StubSelector {
  operation?: string | { $ne?: string };
  entityId?: { $gte?: string };
  /**
   * The sorted list queries the records without a value for its sort field
   * separately, through `$exists: false` - which none of these docs match.
   */
  timestamp?: { $exists?: boolean };
  /**
   * The author is matched on either recorded field: the backend writes
   * `user.name` only when the access token carried one.
   */
  $or?: { "user.name"?: string; "user.id"?: string }[];
  /** the filter bar puts each selection in its own branch */
  $and?: StubSelector[];
}

/** The subset of the change log's Mango query this stub needs to honour. */
interface StubMangoQuery {
  selector?: StubSelector;
  limit?: number;
}

export interface StubAuditDoc {
  _id: string;
  entityId: string;
  operation: "create" | "update" | "delete";
  timestamp: string;
  user: { name: string };
  diff?: unknown;
}

/**
 * Collapse a selector's `$and` branches into one object of conditions.
 *
 * The filter bar combines each selection into its own branch, so the conditions
 * this stub matches on are nested rather than top-level. A later branch wins
 * over an earlier one on the same field, as it does in the database.
 */
function flattenSelector(selector: StubSelector): StubSelector {
  const flat: StubSelector = {};
  const visit = ({ $and, ...conditions }: StubSelector) => {
    Object.assign(flat, conditions);
    $and?.forEach(visit);
  };
  visit(selector);
  return flat;
}

/**
 * Stand in for the replication-backend's audit database, which the
 * browser-local e2e setup has no equivalent of (same approach as the
 * template-export test takes for its own feature endpoint).
 *
 * `_find` applies the query's selector, sort and paging itself rather than
 * returning a fixed list, so a filter the screen sends is actually reflected in
 * what comes back — otherwise a test's filter assertions would pass even if
 * the screen never sent the filter at all.
 *
 * `_all_docs` serves the history dialog of a single record, which loads the
 * records by the id prefix of that record.
 */
export async function stubAuditBackend(page: Page, docs: StubAuditDoc[]) {
  await page.route("**/db/_features", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ audit: { enabled: true } }),
    }),
  );

  // the change log creates its sort index on demand before querying
  await page.route("**/db/app-audit/_index", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ result: "created" }),
    }),
  );

  await page.route("**/db/app-audit/_find", (route) => {
    const query = route.request().postDataJSON() as StubMangoQuery;
    const selector = flattenSelector(query.selector ?? {});

    const matched = docs.filter((doc) => {
      if (selector.timestamp?.$exists === false) {
        return false;
      }
      const operation = selector.operation;
      if (typeof operation === "string") {
        if (doc.operation !== operation) {
          return false;
        }
      } else if (operation?.$ne && doc.operation === operation.$ne) {
        return false;
      }
      const idPrefix = selector.entityId?.$gte;
      if (idPrefix && !doc.entityId.startsWith(idPrefix)) {
        return false;
      }
      // the author filter offers every shape the backend may have recorded,
      // so any one of the branches matching is enough
      const authors = selector.$or;
      if (
        authors?.length &&
        !authors.some(
          (branch) =>
            branch["user.name"] === doc.user.name ||
            branch["user.id"] === doc.user.name,
        )
      ) {
        return false;
      }
      return true;
    });

    const newestFirst = [...matched].sort((a, b) =>
      b.timestamp.localeCompare(a.timestamp),
    );
    // the list pages by cursor, so it asks for a page at a time rather than
    // by position; this stub holds too few records for a second page
    const results = newestFirst.slice(0, query.limit ?? matched.length);

    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ docs: results, bookmark: "stub-end" }),
    });
  });

  await page.route("**/db/app-audit/_all_docs*", (route) => {
    const startkey = JSON.parse(
      new URL(route.request().url()).searchParams.get("startkey") ?? '""',
    ) as string;
    const rows = docs
      .filter((doc) => doc._id.startsWith(startkey))
      .map((doc) => ({
        id: doc._id,
        key: doc._id,
        value: { rev: "1-x" },
        doc: { ...doc, _rev: "1-x" },
      }));
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ total_rows: rows.length, offset: 0, rows }),
    });
  });
}
