import type { ReelScene, ReelScript } from "@/lib/domain";

const PARTS: { key: Exclude<keyof ReelScene, "seconds">; label: string }[] = [
  { key: "narration", label: "Narration" },
  { key: "onScreenText", label: "Text on screen" },
  { key: "visual", label: "What is shown" },
];

export function ScriptView({ script }: { script: ReelScript }) {
  return (
    <div className="text-sm">
      {script.hook && (
        <p className="wrap-anywhere">
          <span className="font-semibold">Hook:</span> {script.hook}
        </p>
      )}
      <ol className="mt-3 grid gap-3">
        {script.scenes.map((scene, i) => (
          <li key={i} className="rounded-xl border p-3">
            <p className="font-semibold">
              Scene {i + 1}
              {scene.seconds !== null && ` (${scene.seconds} s)`}
            </p>
            <dl>
              {PARTS.filter(({ key }) => scene[key]).map(({ key, label }) => (
                <div key={key} className="mt-1">
                  <dt className="inline font-medium">{label}: </dt>
                  <dd className="inline wrap-anywhere whitespace-pre-line">{scene[key]}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ol>
    </div>
  );
}
