import { describe, expect, test } from "bun:test";
import { toMetaDescription } from "../app/utils/seo";

describe("toMetaDescription", () => {
  test("keeps short text as it is", () => {
    expect(toMetaDescription("  A short <b>text</b>. ")).toBe("A short text .");
  });

  test("ends a long text on its last whole sentence within the limit", () => {
    const text = `${"First sentence with enough words to count as a real description".padEnd(100, " x")}. Second sentence that runs well past the one hundred and sixty character limit of a meta description.`;
    const out = toMetaDescription(text);
    expect(out.length).toBeLessThanOrEqual(160);
    expect(out.endsWith(".")).toBe(true);
  });

  test("cuts at a word with an ellipsis when no sentence fits", () => {
    const out = toMetaDescription("word ".repeat(60));
    expect(out.length).toBeLessThanOrEqual(160);
    expect(out.endsWith("…")).toBe(true);
  });
});
