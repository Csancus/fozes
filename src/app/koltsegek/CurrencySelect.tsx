"use client";

import { CURRENCIES, CURRENCY_LABEL, type Currency } from "@/lib/currency";
import { cn } from "@/lib/cn";

// Story 11.1 – pénznem-választó az összeg mellé (natív select: kicsi, mobilon is jó).
export function CurrencySelect({
  value,
  onChange,
  name,
  className,
}: {
  value: Currency;
  onChange: (c: Currency) => void;
  name?: string;
  className?: string;
}) {
  return (
    <select
      name={name}
      value={value}
      onChange={(e) => onChange(e.target.value as Currency)}
      aria-label="Pénznem"
      className={cn(
        "rounded-lg border border-[var(--color-input)] bg-[var(--color-card)] text-[var(--color-foreground)] px-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[var(--color-ring)]",
        className
      )}
    >
      {CURRENCIES.map((c) => (
        <option key={c} value={c}>
          {CURRENCY_LABEL[c]}
        </option>
      ))}
    </select>
  );
}
