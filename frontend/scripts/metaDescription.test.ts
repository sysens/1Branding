import { describe, expect, test } from "bun:test";
import CMS_DESCRIPTIONS from "../app/content/cms-descriptions.json";
import { cmsEntryDescription, toMetaDescription } from "../app/utils/seo";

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

describe("cmsEntryDescription", () => {
  test("every written description fits and ends on a whole sentence", () => {
    for (const [key, byLocale] of Object.entries(CMS_DESCRIPTIONS as Record<string, Record<string, string>>)) {
      for (const [locale, text] of Object.entries(byLocale)) {
        expect(`${key} ${locale} ${text.length}`).toBe(`${key} ${locale} ${Math.min(text.length, 160)}`);
        expect(/[.!?]$/.test(text)).toBe(true);
        expect(toMetaDescription(text)).toBe(text);
      }
    }
  });

  test("finds an entry by collection, slug and language, else nothing", () => {
    expect(cmsEntryDescription("projects", { slug: "rush-coffee-logo", locale: "ru" })).toStartWith("RUSH");
    expect(cmsEntryDescription("projects", { slug: "rush-coffee-logo", locale: null })).toBe("");
    expect(cmsEntryDescription("news", { slug: "rush-coffee-logo", locale: "ru" })).toBe("");
    expect(cmsEntryDescription("projects", null)).toBe("");
  });
});
