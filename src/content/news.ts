import type { NewsItem } from "./types";

// No built-in news: editors publish articles in /admin/news. This list is
// what the website shows without a database, so it stays empty rather than
// show made-up stories. Newest first if entries are ever added here.
export const NEWS: NewsItem[] = [];
