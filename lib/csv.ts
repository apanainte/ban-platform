// A spreadsheet reads a field that starts with =, +, -, @, tab or a carriage
// return as a formula. Prefix those with an apostrophe. A phone that is only
// + and digits stays as it is. Quote a field that contains a comma, a quote
// or a line break, and double the quotes inside it. Lines end with CRLF, and
// a UTF-8 byte order mark is at the start so Excel keeps accents.

const formulaStart = /^[=+\-@\t\r]/;
const phone = /^\+\d+$/;
const needsQuotes = /[",\r\n]/;

export function toCsv(header: readonly string[], rows: readonly (readonly string[])[]): string {
  const lines = [header, ...rows].map((row) => row.map(csvField).join(","));
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

function csvField(value: string): string {
  const guarded = formulaStart.test(value) && !phone.test(value) ? `'${value}` : value;
  if (!needsQuotes.test(guarded)) {
    return guarded;
  }
  return `"${guarded.replaceAll('"', '""')}"`;
}
