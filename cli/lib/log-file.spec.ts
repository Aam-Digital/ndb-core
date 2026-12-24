import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { styleText } from "node:util";
import { afterEach, describe, expect, it, vi } from "vitest";
import { copyOutputToFile } from "./log-file.js";

describe("copyOutputToFile", () => {
  let stop: (() => void) | undefined;
  afterEach(() => stop?.());

  it("copies stdout and stderr into the file without colors, still writing to the terminal", () => {
    const path = join(mkdtempSync(join(tmpdir(), "cli-log-")), "out.log");
    const terminal = vi.spyOn(process.stdout, "write").mockReturnValue(true);
    vi.spyOn(process.stderr, "write").mockReturnValue(true);

    stop = copyOutputToFile(path);
    process.stdout.write(
      styleText("red", "✗ lost", { validateStream: false }) + "\n",
    );
    process.stderr.write(Buffer.from("progress\n"));
    stop();
    stop = undefined;
    vi.restoreAllMocks();

    expect(readFileSync(path, "utf8")).toBe("✗ lost\nprogress\n");
    expect(terminal).toHaveBeenCalledWith(expect.stringContaining("\u001b["));
  });
});
