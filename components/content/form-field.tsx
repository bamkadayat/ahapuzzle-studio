import { TriangleAlert } from "lucide-react";
import { useId, type ReactNode } from "react";
import { labelClass } from "@/components/ui/field";

export function FieldError({ id, children }: { id: string; children?: string }) {
  return (
    children && (
      <p id={id} className="mt-1.5 flex gap-1.5 text-sm font-medium">
        <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-copper" /> {children}
      </p>
    )
  );
}

type Control = { id: string; "aria-invalid"?: true; "aria-describedby"?: string };

export function Field({ label, error, children }: { label: string; error?: string; children: (control: Control) => ReactNode }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      {children(error ? { id, "aria-invalid": true, "aria-describedby": `${id}-error` } : { id })}
      <FieldError id={`${id}-error`}>{error}</FieldError>
    </div>
  );
}
