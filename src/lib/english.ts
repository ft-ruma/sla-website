// Details people type into the website's forms are kept in English, whatever
// language the page is shown in (as in the registration forms). Latin letters,
// digits, spaces and punctuation pass; Sinhala, Tamil or any other script not.
const NON_ENGLISH_RE = /[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u;

export function isEnglishText(v: string): boolean {
  return !NON_ENGLISH_RE.test(v);
}
