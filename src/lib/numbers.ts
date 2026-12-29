export type NumericRule = {
  min: number;
  max: number;
  integer?: boolean;
  maxDecimals?: number;
  maxLength?: number;
  allowNegative?: boolean;
  nonZero?: boolean;
};

export const limits = {
  indent: { min: 1, max: 500, integer: true },
  amount: { min: 0.01, max: 1_000_000_000 },
  lifespan: { min: 1, max: 50, integer: true },
  purchase: { min: 0.01, max: 500_000_000 },
  downtime: { min: 0, max: 8760 },
  reorder: { min: 0, max: 100_000, integer: true },
  unitCost: { min: 0.01, max: 10_000_000 },
  stock: { min: 1, max: 100_000, integer: true },
  adjustment: { min: -100_000, max: 100_000, integer: true, allowNegative: true, nonZero: true },
  salvage: { min: 0, max: 100_000_000 },
  hours: { min: 0.1, max: 24 },
  cases: { min: 1, max: 1000, integer: true },
  custom: { min: 0, max: 999_999_999_999_999, maxDecimals: 6, maxLength: 15 },
} satisfies Record<string, NumericRule>;

export function numericDraft(raw: string, rule: NumericRule): string | null {
  const sign = rule.allowNegative && raw.startsWith("-") ? "-" : "";
  const unsigned = raw.slice(sign.length);
  if (!unsigned) return sign;
  if (!/^\d*\.?\d*$/.test(unsigned) || (rule.integer && unsigned.includes("."))) return null;
  const [whole, fraction] = unsigned.split(".");
  if (fraction && fraction.length > (rule.maxDecimals ?? 2)) return null;
  const value = sign + (whole || "0").replace(/^0+(?=\d)/, "") + (fraction === undefined ? "" : "." + fraction);
  // Allow one excess integer digit so a value like 1000 stays visibly invalid
  // instead of silently turning into a valid quantity of 100.
  const length = rule.maxLength ?? String(rule.max).length + (rule.integer ? 1 : 3) + sign.length;
  return value.length <= length ? value : null;
}

export function numericError(value: string, rule: NumericRule, required = false) {
  if (value === "" && !required) return "";
  const number = Number(value);
  if (!value || numericDraft(value, rule) === null || !Number.isFinite(number) ||
      number < rule.min || number > rule.max || (rule.nonZero && !number)) {
    const range = [rule.min, rule.max].map(n => n.toLocaleString("en-IN")).join(" to ");
    const kind = rule.integer ? "a whole number" : `a number (up to ${rule.maxDecimals ?? 2} decimals)`;
    return `Enter ${kind} from ${range}${rule.nonZero ? ", excluding zero" : ""}.`;
  }
  return "";
}

export function assertNumber(value: number, rule: NumericRule) {
  const message = numericError(String(value), rule, true);
  if (message) throw new Error(message);
}
