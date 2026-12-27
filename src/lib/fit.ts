import type { CSSProperties } from "react";

/** Letters in the longest word of a headline, for the .fit-words rule in globals.css. */
export function fitWords(text: string): CSSProperties {
  const longest = Math.max(1, ...text.split(/\s+/).map((w) => [...w].length));
  return { "--longest": longest } as CSSProperties;
}
