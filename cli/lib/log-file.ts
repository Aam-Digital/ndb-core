import { closeSync, openSync, writeSync } from "node:fs";
import { stripVTControlCharacters } from "node:util";

/**
 * Copy everything written to the terminal (stdout and stderr) to the end of a file,
 * without colors, while it still shows in the terminal as usual.
 *
 * Writes synchronously, so nothing is lost when a command calls `process.exit`.
 *
 * @return a function that stops copying and closes the file
 */
export function copyOutputToFile(path: string): () => void {
  const fd = openSync(path, "a");
  const streams = [process.stdout, process.stderr];
  const originals = streams.map((stream) => stream.write);

  for (const stream of streams) {
    const write = stream.write.bind(stream);
    stream.write = ((chunk: string | Uint8Array, ...args: unknown[]) => {
      const text =
        typeof chunk === "string" ? chunk : Buffer.from(chunk).toString();
      writeSync(fd, stripVTControlCharacters(text));
      return (write as (...a: unknown[]) => boolean)(chunk, ...args);
    }) as typeof stream.write;
  }

  return () => {
    streams.forEach((stream, i) => (stream.write = originals[i]));
    closeSync(fd);
  };
}
