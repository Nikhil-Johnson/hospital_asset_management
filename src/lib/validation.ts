export const bounds = {
  hospitalCode: [2, 20], name: [2, 100], title: [2, 120], person: [2, 80], address: [5, 300],
  identifier: [1, 60], spareCode: [2, 40], order: [1, 40], department: [1, 10],
  email: [5, 120], phone: [7, 20], floor: [2, 50], key: [1, 40],
  text: [1, 500], note: [2, 1000], description: [5, 1000], justification: [10, 1000],
} as const;
export type Rule = keyof typeof bounds;
export const clean = (value: string) => value.trim().replace(/[ \t]+/g, " ");

export function validateText(raw: string, rule: Rule, required = false): string {
  if (!raw && !required) return "";
  const value = clean(raw);
  if (!value) return "Enter a value.";
  const [min, max] = bounds[rule];
  if (value.length < min || raw.length > max) return "Use " + min + " to " + max + " characters.";
  if (/(.)\1{10}/u.test(value)) return "Avoid long runs of the same character.";
  switch (rule) {
    case "hospitalCode":
      return /^[A-Z0-9]+(?:-[A-Z0-9]+)*$/.test(value) && /[A-Z]/.test(value) ? "" : "Use letters, digits and single hyphens, such as GMCH-03.";
    case "floor": case "name": case "title": case "person": case "address":
      return /\p{L}[\s\S]*\p{L}/u.test(value) ? "" : "Include at least two letters.";
    case "department": case "identifier": case "spareCode": case "order":
      return /^[a-z0-9./_ -]+$/i.test(value) && /[a-z0-9]/i.test(value)
        ? "" : "Use letters or numbers with spaces, dots, slashes, hyphens or underscores.";
    case "email":
      return /^[a-z0-9_%+-]+(?:\.[a-z0-9_%+-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(value)
        ? "" : "Enter a valid email address.";
    case "phone":
      return /^\+?[\d ()-]+$/.test(value) && /^\d{7,15}$/.test(value.replace(/\D/g, ""))
        ? "" : "Enter 7 to 15 digits, with an optional leading +, spaces, hyphens or parentheses.";
    case "key":
      return /^[a-z][a-z0-9_]*$/.test(value) ? "" : "Start with a lowercase letter and use lowercase letters, digits or underscores.";
    case "text":
      return /[\p{L}\p{N}]/u.test(value) ? "" : "Include letters or numbers.";
    default:
      return /\p{L}/u.test(value) ? "" : "Include at least one letter.";
  }
}
