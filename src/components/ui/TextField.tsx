import { useId, useLayoutEffect, useRef, useState, type InputHTMLAttributes } from "react";
import { bounds, clean, validateText, type Rule } from "@/lib/validation";

type Props = Pick<InputHTMLAttributes<HTMLInputElement>, "id" | "name" | "required" | "disabled" | "className" | "placeholder" | "autoComplete" | "list" | "type" | "aria-label"> & {
  value: string;
  rule: Rule;
  rows?: number;
  multiline?: boolean;
  onValueChange: (value: string) => void;
};

export function TextField({ rule, value, multiline, rows, onValueChange, ...props }: Props) {
  const field = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const [touched, setTouched] = useState(false);
  const id = useId();
  const error = validateText(value, rule, props.required);
  useLayoutEffect(() => { field.current?.setCustomValidity(error); }, [error]);
  const shared = {
    ...props, value, minLength: bounds[rule][0], maxLength: bounds[rule][1],
    ref: (node: typeof field.current) => { field.current = node; },
    "aria-invalid": Boolean(touched && error),
    "aria-describedby": touched && error ? id : undefined,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      onValueChange(e.target.value.replace(/[ \t]+/g, " "));
    },
    onBlur: () => {
      setTouched(true);
      if (value !== clean(value)) onValueChange(clean(value));
    },
    onInvalid: () => setTouched(true),
  };
  return (
    <>
      {multiline ? <textarea {...shared} rows={rows} /> : <input {...shared} />}
      {touched && error && <p id={id} role="alert" className="mt-1 text-xs text-rose-700">{error}</p>}
    </>
  );
}
