import { Check } from "lucide-react";
import { STATUS_LABEL, STATUSES, WORKFLOW_STATUSES, type Status } from "@/lib/domain";

export function WorkflowSteps({ status }: { status: Status }) {
  const steps: readonly Status[] = status === "IDEA" ? STATUSES : WORKFLOW_STATUSES;
  const current = steps.indexOf(status);
  return (
    <ol aria-label="Workflow progress" className="grid grid-cols-3 gap-2 text-xs font-semibold sm:auto-cols-fr sm:grid-flow-col sm:grid-cols-none">
      {steps.map((s, i) => (
        <li
          key={s}
          aria-current={i === current ? "step" : undefined}
          className={`flex min-h-9 items-center justify-center gap-1 rounded-lg border px-2 text-center ${
            i === current ? "border-olive bg-olive text-cornsilk" : i < current ? "border-transparent bg-olive/20" : ""
          }`}
        >
          {i < current && <Check aria-label="Done:" className="size-3.5 shrink-0" />}
          {STATUS_LABEL[s]}
        </li>
      ))}
    </ol>
  );
}
