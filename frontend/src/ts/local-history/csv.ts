// The results.csv that monkeytype's account page exports (see
// `downloadResultsCSV`). It has no charts and no key consistency.

const COLUMNS_NEEDED = ["_id", "wpm", "mode", "timestamp"];

/**
 * The results in the file, to be checked like any other input. Undefined if
 * it's another kind of file.
 */
export function parseResultsCsv(content: string): unknown[] | undefined {
  const [firstLine = "", ...lines] = content.trim().split(/\r?\n/);
  const header = firstLine.split(",");
  if (!COLUMNS_NEEDED.every((it) => header.includes(it))) return undefined;
  return lines.map((line) => toResult(header, line));
}

function toResult(header: string[], line: string): unknown {
  const cells = line.split(",");
  // several funboxes are separated by commas, like the columns
  const extraCells = cells.length - header.length;
  if (extraCells > 0) {
    const start = header.indexOf("funbox");
    const funboxes = cells.slice(start, start + extraCells + 1);
    cells.splice(start, funboxes.length, funboxes.join(";"));
  }

  const text = (column: string): string => cells[header.indexOf(column)] ?? "";
  const number = (column: string): number | undefined =>
    text(column) === "" ? undefined : Number(text(column));
  const list = (column: string): string[] =>
    text(column)
      .split(";")
      .filter((it) => it !== "");

  return {
    _id: text("_id"),
    wpm: number("wpm"),
    rawWpm: number("rawWpm"),
    acc: number("acc"),
    consistency: number("consistency"),
    charStats: list("charStats").map(Number),
    mode: text("mode"),
    mode2: text("mode2"),
    // -1 for other modes
    ...(text("mode") === "quote" && { quoteLength: number("quoteLength") }),
    restartCount: number("restartCount"),
    testDuration: number("testDuration"),
    afkDuration: number("afkDuration"),
    incompleteTestSeconds: number("incompleteTestSeconds"),
    punctuation: text("punctuation") === "true",
    numbers: text("numbers") === "true",
    language: text("language"),
    funbox: list("funbox"),
    difficulty: text("difficulty"),
    lazyMode: text("lazyMode") === "true",
    blindMode: text("blindMode") === "true",
    bailedOut: text("bailedOut") === "true",
    tags: list("tags"),
    timestamp: number("timestamp"),
  };
}
