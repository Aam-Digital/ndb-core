import { describe, expect, it } from "vitest";
import { RecordLinks } from "./record-links.js";

describe("RecordLinks", () => {
  const links = new RecordLinks("demo.example.com", {
    "entity:Child": { route: "/participant" },
    "view:participant/:id": {},
    "view:note/:id": {},
    "view:school": {},
  });

  it.each([
    [
      "the route configured for the type",
      "Child:1",
      "https://demo.example.com/c/participant/1",
    ],
    [
      "the type in lower case without a route",
      "Note:a-b",
      "https://demo.example.com/c/note/a-b",
    ],
    ["no link for a type without details view", "School:1", undefined],
  ])("links to the record's details view (%s)", (_, entityId, expected) => {
    expect(links.link(entityId)).toBe(expected);
  });
});
