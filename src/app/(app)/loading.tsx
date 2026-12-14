export default function AppLoading() {
  return (
    <div className="animate-fade">
      <div className="mb-6 space-y-3">
        <div className="h-2.5 w-28 rounded-full bg-stone-200 dark:bg-slate-700" />
        <div className="h-8 w-72 max-w-full rounded-lg bg-stone-200 dark:bg-slate-700" />
        <div className="h-4 w-[30rem] max-w-full rounded bg-stone-100 dark:bg-slate-800" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={index}
            className="animate-pulse rounded-xl border border-stone-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="h-2.5 w-24 rounded bg-stone-200 dark:bg-slate-700" />
            <div className="mt-4 h-8 w-16 rounded bg-stone-200 dark:bg-slate-700" />
            <div className="mt-3 h-3 w-32 rounded bg-stone-100 dark:bg-slate-800" />
          </div>
        ))}
      </div>

      <div className="mt-6 animate-pulse rounded-xl border border-stone-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="h-3 w-40 rounded bg-stone-200 dark:bg-slate-700" />
        <div className="mt-5 space-y-3">
          <div className="h-10 rounded bg-stone-100 dark:bg-slate-800" />
          <div className="h-10 rounded bg-stone-100 dark:bg-slate-800" />
          <div className="h-10 rounded bg-stone-100 dark:bg-slate-800" />
          <div className="h-10 rounded bg-stone-100 dark:bg-slate-800" />
        </div>
      </div>
    </div>
  );
}
