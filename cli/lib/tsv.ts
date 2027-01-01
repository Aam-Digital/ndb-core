/** Tab-separated text of the rows, one per line; tabs and line breaks inside a cell become a space. */
export function formatTsv(rows: string[][]): string {
  return (
    rows
      .map((cells) => cells.map((cell) => cell.replace(/\s+/g, " ")).join("\t"))
      .join("\n") + "\n"
  );
}
