import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { inputClass, labelClass } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { PreviewAction } from "@/components/ui/preview-action";
import { FACEBOOK_PAGE } from "@/lib/defaults";
import { getTimeZone } from "@/server/data/content";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const timeZone = await getTimeZone();
  const zones = [...new Set(["UTC", ...Intl.supportedValuesOf("timeZone")])];
  return (
    <>
      <PageHeader title="Settings" />
      <div className="grid max-w-3xl gap-5">
        <Card title="Time zone">
          <label htmlFor="timezone" className={labelClass}>
            Used for the calendar and all post times
          </label>
          <select id="timezone" defaultValue={timeZone} className={inputClass}>
            {zones.map((z) => (
              <option key={z} value={z}>
                {z.replaceAll("_", " ")}
              </option>
            ))}
          </select>
          <p className="mt-2 mb-4 text-sm">Changes for daylight saving are automatic.</p>
          <PreviewAction label="Save time zone" title="Change the time zone?">
            Scheduled posts keep the same moment in time. Only the displayed time changes.
          </PreviewAction>
        </Card>
        <Card title="Default hashtags">
          <label htmlFor="hashtags" className={labelClass}>
            Added to new content
          </label>
          <input id="hashtags" defaultValue="#AhaPuzzle #ThinkSolveHaveFun" className={`${inputClass} mb-4`} />
          <PreviewAction label="Save hashtags" title="Save default hashtags?">
            Existing content won&apos;t change.
          </PreviewAction>
        </Card>
        <Card title="Publishing">
          <p className="font-semibold">Facebook: {FACEBOOK_PAGE}</p>
          <p className="mt-1 text-sm">The only network for now. Others can be added later.</p>
          <p className="mt-4 font-semibold">Manual, through Metricool</p>
          <p className="mt-1 text-sm">
            You post in Metricool, then confirm it here. Direct publishing needs Metricool&apos;s API, which is only in its
            Advanced and Custom plans.
          </p>
        </Card>
      </div>
    </>
  );
}
