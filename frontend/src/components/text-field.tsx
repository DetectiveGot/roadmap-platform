import { CircleAlert } from "lucide-react";
import { type Ref, useId } from "react";
import { cn } from "@/lib/cn";

type TextFieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
  error?: string;
  inputMode?: "url";
  ref?: Ref<HTMLInputElement>;
};

export function TextField({ label, onChange, error, ...props }: TextFieldProps) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <Label id={id} text={label} optional={!props.required} />
      <input
        id={id}
        autoComplete="off"
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(event) => onChange(event.target.value)}
        className={cn(boxStyles, "h-11", error && "border-danger")}
        {...props}
      />
      {error && (
        <p
          id={`${id}-error`}
          role="alert"
          className="flex items-center gap-1.5 text-sm text-danger"
        >
          <CircleAlert aria-hidden className="size-4 shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}

/** The same, for text that can take several lines. */
export function TextArea({
  label,
  onChange,
  ...props
}: Omit<TextFieldProps, "error" | "inputMode" | "ref">) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <Label id={id} text={label} optional={!props.required} />
      <textarea
        id={id}
        onChange={(event) => onChange(event.target.value)}
        className={cn(boxStyles, "h-22 resize-none py-2.5")}
        {...props}
      />
    </div>
  );
}

const boxStyles =
  "w-full rounded-md border border-edge bg-raised px-3 -outline-offset-1";

function Label({
  id,
  text,
  optional,
}: {
  id: string;
  text: string;
  optional: boolean;
}) {
  return (
    <label htmlFor={id} className="text-sm font-medium text-sub">
      {text}
      {optional && (
        <span className="font-normal text-muted">{" "}Optional</span>
      )}
    </label>
  );
}
