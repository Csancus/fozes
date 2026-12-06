import { originalLabel, type Currency } from "@/lib/currency";

// Story 11.1 – deviza-tételnél a Ft-összeg mellé zárójelben az eredeti összeg: „(300 CZK)”.
export function OrigAmount({
  e,
  className,
}: {
  e: { currency?: Currency | null; originalAmount?: number | null };
  className?: string;
}) {
  const label = originalLabel(e);
  if (!label) return null;
  return (
    <span
      className={
        className ?? "ml-1 text-[11px] font-normal text-[var(--color-muted-foreground)] whitespace-nowrap"
      }
    >
      ({label})
    </span>
  );
}
