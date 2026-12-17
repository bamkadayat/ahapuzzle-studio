export default function Loading() {
  return (
    <div role="status" className="animate-pulse space-y-5">
      <span className="sr-only">Loading</span>
      <div className="h-10 w-56 rounded-xl bg-olive/15" />
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="h-24 rounded-2xl bg-olive/10" />
        ))}
      </div>
      <div className="h-80 rounded-2xl bg-olive/10" />
    </div>
  );
}
