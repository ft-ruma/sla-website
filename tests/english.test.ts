import { describe, expect, it } from "vitest";
import { isEnglishText } from "@/lib/english";

describe("English-only answers", () => {
  it("passes English, numbers and punctuation", () => {
    for (const ok of ["M", "Yes, a room for 2 nights", "No. 12/3, 1st Lane", "10.85", "", "José", "yes"]) expect(isEnglishText(ok), ok).toBe(true);
  });
  it("refuses Sinhala, Tamil and other scripts", () => {
    for (const bad of ["මධ්‍යම", "Size M ප්‍රමාණය", "நடுத்தர", "Средний", "中号"]) expect(isEnglishText(bad), bad).toBe(false);
  });
});
