/** Marks fake listings and orders added for demos by supabase/demo-seed.sql. */
export function DemoBadge() {
  return (
    <span
      className="shrink-0 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-muted-foreground uppercase ring-1 ring-border"
      title="Sample listing for the demo"
    >
      Demo
    </span>
  );
}
