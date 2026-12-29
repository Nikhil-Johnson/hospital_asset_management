import { useId, useLayoutEffect, useRef, useState, type InputHTMLAttributes } from "react";
import { numericDraft, numericError, type NumericRule } from "@/lib/numbers";
import { inputClass } from "./Form";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "inputMode" | "value" | "onChange" | "min" | "max" | "maxLength"> & {
  value: string;
  rule: NumericRule;
  onValueChange: (value: string) => void;
};

export function NumericInput({ value, rule, onValueChange, className = inputClass, ...props }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const [touched, setTouched] = useState(false);
  const [rejected, setRejected] = useState(false);
  const error = numericError(value, rule, props.required);
  const message = rejected ? numericError("", rule, true) : touched && error;

  useLayoutEffect(() => {
    input.current?.setCustomValidity(error);
  }, [error]);

  return (
    <div className="min-w-0">
      <input
        {...props}
        ref={input}
        type="text"
        inputMode={rule.integer ? "numeric" : "decimal"}
        value={value}
        className={className}
        aria-invalid={Boolean(message)}
        aria-describedby={message ? errorId : undefined}
        onInvalid={() => setTouched(true)}
        onBlur={() => {
          setTouched(true);
          setRejected(false);
        }}
        onPaste={event => {
          const raw = event.clipboardData.getData("text");
          if (!raw || numericDraft(raw, rule) === null) {
            event.preventDefault();
            setRejected(true);
          }
        }}
        onChange={event => {
          const draft = numericDraft(event.target.value, rule);
          setRejected(draft === null);
          if (draft === null) return;
          setTouched(true);
          onValueChange(draft);
        }}
      />
      {message && <p role="alert" id={errorId} className="mt-1 text-xs text-[#991B1B]">{message}</p>}
    </div>
  );
}
