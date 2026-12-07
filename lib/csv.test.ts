import { describe, expect, it } from "vitest";
import { toCsv } from "./csv";

describe("toCsv", () => {
  it("starts with a byte order mark and ends every line with CRLF", () => {
    const csv = toCsv(["name"], [["Ana"]]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toBe("\uFEFFname\r\nAna\r\n");
  });

  it("quotes a comma, a quote and a line break", () => {
    expect(toCsv(["a", "b", "c"], [["x,y", 'say "hi"', "a\nb"]])).toBe(
      '\uFEFFa,b,c\r\n"x,y","say ""hi""","a\nb"\r\n',
    );
  });

  it("prefixes a formula and leaves a phone of plus and digits", () => {
    expect(toCsv(["v"], [["=1+1"]])).toBe("\uFEFFv\r\n'=1+1\r\n");
    expect(toCsv(["v"], [["+1+1"]])).toBe("\uFEFFv\r\n'+1+1\r\n");
    expect(toCsv(["v"], [["-1"]])).toBe("\uFEFFv\r\n'-1\r\n");
    expect(toCsv(["v"], [["@cmd"]])).toBe("\uFEFFv\r\n'@cmd\r\n");
    expect(toCsv(["v"], [["\t1"]])).toBe("\uFEFFv\r\n'\t1\r\n");
    expect(toCsv(["v"], [["\r1"]])).toBe('\uFEFFv\r\n"\'\r1"\r\n');
    expect(toCsv(["v"], [["=1,2"]])).toBe('\uFEFFv\r\n"\'=1,2"\r\n');
    expect(toCsv(["phone"], [["+34600000961"]])).toBe("\uFEFFphone\r\n+34600000961\r\n");
  });
});
