/**
 * Screens the app's few free-text fields for things that look like personal
 * information. It catches recognisable patterns only. It cannot recognise a
 * person's name, so the forms also remind the user not to enter one.
 */
const RULES: [RegExp, string][] = [
  [/\S+@\S+\.\S+/, "an email address"],
  [/\b\d{3}[-\s.]\d{2}[-\s.]\d{4}\b/, "a Social Security number"],
  [/(?:\+?1[-\s.]?)?\(?\b\d{3}\)?[-\s.]?\d{3}[-\s.]?\d{4}\b/, "a phone number"],
  [/\d{7,}/, "an ID or account number"],
  [/\b\d{1,2}[/.-]\d{1,2}[/.-](?:19|20)?\d{2}\b/, "a full date"],
  [/\b(?:19|20)\d{2}-\d{1,2}-\d{1,2}\b/, "a full date"],
  [/\b(?:dob|d\.o\.b|date of birth|born on)\b/i, "a date of birth"],
  [
    /\b\d+[a-z]?(?:-\d+)?\s+(?:[a-z0-9.]+\s+){1,3}(?:street|st|avenue|ave|road|rd|boulevard|blvd|lane|drive|parkway|pkwy|terrace)\b/i,
    "a street address",
  ],
  [/\b(?:Mr|Mrs|Ms|Miss|Mx)\.?\s+[A-Z][a-z]/, "a person's name"],
];

/** Describes the problem, or returns null when the text looks fine. */
export function findPersonalInfo(text: string): string | null {
  return RULES.find(([pattern]) => pattern.test(text))?.[1] ?? null;
}

export const MAX_TEXT = 120;

/** Error message for a free-text value, or null if acceptable. */
export function textError(text: string): string | null {
  const value = text.trim();
  if (!value) return "Enter a short description.";
  if (value.length > MAX_TEXT) return `Keep it under ${MAX_TEXT} characters.`;
  const found = findPersonalInfo(value);
  return found ? `This looks like ${found}. Remove it before saving.` : null;
}
