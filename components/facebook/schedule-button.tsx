"use client";

import type { ReactNode } from "react";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { inputClass, labelClass } from "@/components/ui/field";
import { localInput } from "@/lib/dates";
import { SCHEDULE_MAX_DAYS, SCHEDULE_MIN_MINUTES, scheduleWindow } from "@/lib/schedule";
import { moveScheduleAction, scheduleAction } from "@/server/facebook/publish-actions";

/** Tomorrow at 18:00, a good time for a puzzle, unless a time is already chosen. */
function suggested(timeZone: string, current?: Date): string {
  if (current) return localInput(current, timeZone);
  return `${localInput(new Date(Date.now() + 86_400_000), timeZone).slice(0, 10)}T18:00`;
}

/**
 * Schedules an approved post on Facebook, or moves a scheduled one. The time
 * is read in the Studio's zone, and the server checks it again.
 */
export function ScheduleButton({
  contentId,
  version,
  current,
  pageName,
  timeZone,
  children,
}: {
  contentId: string;
  /** Only when scheduling: the text that was checked. */
  version?: Date;
  /** Only when moving: the time it is scheduled for now. */
  current?: Date;
  pageName: string;
  timeZone: string;
  children?: ReactNode;
}) {
  const moving = current !== undefined;
  const fieldId = `schedule-${contentId}`;
  const { earliest, latest } = scheduleWindow(new Date());
  const read = (dialog: HTMLDialogElement) => (dialog.querySelector(`#${CSS.escape(fieldId)}`) as HTMLInputElement).value;
  const field = (
    <div className="mt-4">
      <label htmlFor={fieldId} className={labelClass}>
        Date and time ({timeZone})
      </label>
      <input
        id={fieldId}
        type="datetime-local"
        required
        step={60}
        min={localInput(earliest, timeZone)}
        max={localInput(latest, timeZone)}
        defaultValue={suggested(timeZone, current)}
        className={inputClass}
        // The limits move with the clock, so the server's minute may differ from the browser's.
        suppressHydrationWarning
      />
      <p className="mt-1 text-xs">
        At least {SCHEDULE_MIN_MINUTES} minutes from now, and within {SCHEDULE_MAX_DAYS} days.
      </p>
    </div>
  );
  if (moving)
    return (
      <ConfirmButton
        label="Change date"
        title="Change the publishing time?"
        confirmLabel="Move it"
        busyLabel="Moving…"
        variant="secondary"
        action={moveScheduleAction}
        readRequest={(dialog) => ({ id: contentId, at: read(dialog) })}
      >
        Facebook will publish it on {pageName} at the new time instead.
        {field}
      </ConfirmButton>
    );
  return (
    <ConfirmButton
      label="Schedule"
      title={`Schedule on ${pageName}?`}
      confirmLabel="Schedule it"
      busyLabel="Scheduling…"
      action={scheduleAction}
      readRequest={(dialog) => ({ id: contentId, version: version!, at: read(dialog) })}
    >
      Facebook publishes it at that time by itself, even when Studio is closed. Until then you can change the time or cancel
      it here. This is exactly what will be posted:
      {children}
      {field}
    </ConfirmButton>
  );
}
