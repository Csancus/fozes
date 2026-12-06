"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Input, Textarea, Field } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { catColor, catIcon, payIcon } from "@/lib/expense-visuals";
import { cn } from "@/lib/cn";
import { Check, Sparkles, Plus, AlertTriangle, Repeat, CalendarClock, FolderKanban, ClipboardCheck, Landmark } from "lucide-react";
import { useCategoryCreator } from "./useCategoryCreator";
import { createCategoryInline, createIncomeCategoryInline } from "./actions";
import type {
  Expense,
  ExpenseCategory,
  ExpenseKind,
  ExpenseNature,
  PaymentMethod,
  Person,
  Project,
  ExpenseGroup,
} from "@/lib/types";
import { formatAmountInput } from "@/lib/amount-input";
import { formatHuf, parseMoney, toCurrency, type Currency } from "@/lib/currency";
import { CurrencySelect } from "./CurrencySelect";
import { useFxRate } from "./useFxRate";

function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function todayStr(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

export function ExpenseForm({
  action,
  categories,
  paymentMethods,
  persons,
  projects,
  groups = [],
  merchantMap,
  knownMerchants,
  projectSuggest = { byCategory: {}, byMerchant: {} },
  initial,
  existing = [],
  incomeCategories = [],
  defaultKind,
}: {
  action: (fd: FormData) => void | Promise<void>;
  categories: ExpenseCategory[];
  paymentMethods: PaymentMethod[];
  persons: Person[];
  projects: Project[];
  groups?: ExpenseGroup[];
  merchantMap: Record<string, string>;
  knownMerchants: string[];
  projectSuggest?: {
    byCategory: Record<string, string>;
    byMerchant: Record<string, string>;
  };
  initial?: Expense | null;
  existing?: { slug: string; amount: number; day: string }[];
  incomeCategories?: ExpenseCategory[];
  defaultKind?: ExpenseKind;
}) {
  const [kind, setKind] = useState<ExpenseKind>(
    defaultKind ?? initial?.kind ?? "expense"
  );
  const income = kind === "income";
  const kindRef = useRef<ExpenseKind>(kind);
  kindRef.current = kind;
  const [catList, setCatList] = useState<ExpenseCategory[]>(categories);
  const [incomeCatList, setIncomeCatList] =
    useState<ExpenseCategory[]>(incomeCategories);
  const currentCats = income ? incomeCatList : catList;
  const [nature, setNature] = useState<ExpenseNature>(initial?.nature ?? "avg");
  // Story 11.1 – deviza-tételnél az eredeti összeget szerkesztjük, a Ft-ot a szerver számolja.
  const [currency, setCurrency] = useState<Currency>(toCurrency(initial?.currency));
  const [amountStr, setAmountStr] = useState(() => {
    const cur = toCurrency(initial?.currency);
    if (cur !== "HUF" && initial?.originalAmount != null) {
      return formatAmountInput(String(initial.originalAmount).replace(".", ","), cur);
    }
    return formatAmountInput(String(initial?.amount ?? ""), "HUF");
  });
  const [merchant, setMerchant] = useState(initial?.merchant ?? "");
  const [categoryId, setCategoryId] = useState<string | null>(
    initial?.categoryId ?? null
  );
  const [paymentMethodId, setPaymentMethodId] = useState<string | null>(
    initial?.paymentMethodId ??
      // Új bevételnél a varázslóban megjelölt bevétel-számlát ajánljuk,
      // ha csak egy ilyen van.
      (() => {
        if ((defaultKind ?? initial?.kind ?? "expense") !== "income") return null;
        const targets = paymentMethods.filter((p) => p.forIncome);
        return targets.length === 1 ? targets[0].id : null;
      })()
  );
  const [personId, setPersonId] = useState<string | null>(
    initial?.personId ?? null
  );
  const [projectId, setProjectId] = useState<string | null>(
    initial?.projectId ?? null
  );
  const [groupId, setGroupId] = useState<string | null>(initial?.groupId ?? null);
  const [autoApplied, setAutoApplied] = useState(false);
  const manual = useRef(!!initial?.categoryId);
  const catCreateFn = useMemo(
    () => (name: string) =>
      (kindRef.current === "income"
        ? createIncomeCategoryInline
        : createCategoryInline)(name),
    []
  );
  const { open: openCatModal, modal: catModal } = useCategoryCreator(catCreateFn);

  function switchKind(k: ExpenseKind) {
    if (k === kind) return;
    setKind(k);
    setCategoryId(null);
    manual.current = false;
    setAutoApplied(false);
  }

  const [dupWarn, setDupWarn] = useState(false);
  const confirmedRef = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);

  const [recurring, setRecurring] = useState(false);
  const [recurringDay, setRecurringDay] = useState<string>(
    String(new Date(initial?.spentAt ?? Date.now()).getDate())
  );
  const [review, setReview] = useState(initial?.review ?? false);
  const [planned, setPlanned] = useState(initial?.planned ?? false);
  const [tax, setTax] = useState(initial?.tax ?? false);

  async function addCategoryInline() {
    const cat = await openCatModal();
    if (cat) {
      if (income) setIncomeCatList((cur) => [...cur, cat]);
      else setCatList((cur) => [...cur, cat]);
      manual.current = true;
      setAutoApplied(false);
      setCategoryId(cat.id);
    }
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    if (initial || income || confirmedRef.current || currency !== "HUF") return; // szerkesztésnél / bevételnél / megerősítés után nincs check
    const fd = new FormData(e.currentTarget);
    const amt = Math.round(
      Number(String(fd.get("amount") ?? "").replace(/\s/g, "").replace(",", "."))
    );
    const s = slugify(String(fd.get("merchant") ?? ""));
    const day = String(fd.get("spentAt") ?? "");
    const isDup =
      amt > 0 &&
      !!s &&
      existing.some((x) => x.slug === s && x.amount === amt && x.day === day);
    if (isDup) {
      e.preventDefault();
      setDupWarn(true);
    }
  }

  const dateDefault = useMemo(() => {
    if (initial?.spentAt) {
      const d = new Date(initial.spentAt);
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      return `${d.getFullYear()}-${m}-${day}`;
    }
    return todayStr();
  }, [initial?.spentAt]);
  const [day, setDay] = useState(dateDefault);
  const rate = useFxRate(currency, day);
  const foreignAmount = currency === "HUF" ? 0 : parseMoney(amountStr);

  // Projekt automatikus felajánlása a tanult gyakoriságból (kategória/megnevezés
  // → projekt, ha ≥3-szor volt így). Csak üres projektet tölt ki, kiadásnál.
  function applyProjectSuggest(catId: string | null, merchantVal: string) {
    if (kind !== "expense" || projectId) return;
    const sug =
      projectSuggest.byMerchant[slugify(merchantVal)] ??
      (catId ? projectSuggest.byCategory[catId] : undefined);
    if (sug && projects.some((p) => p.id === sug)) setProjectId(sug);
  }

  function onMerchantChange(v: string) {
    setMerchant(v);
    let effectiveCat = categoryId;
    if (!manual.current) {
      const mapped = merchantMap[slugify(v)];
      if (mapped && currentCats.some((c) => c.id === mapped)) {
        setCategoryId(mapped);
        setAutoApplied(true);
        effectiveCat = mapped;
      } else if (autoApplied) {
        setAutoApplied(false);
      }
    }
    applyProjectSuggest(effectiveCat, v);
  }

  function pick(id: string) {
    manual.current = true;
    setAutoApplied(false);
    const next = categoryId === id ? null : id;
    setCategoryId(next);
    applyProjectSuggest(next, merchant);
  }

  return (
    <form ref={formRef} action={action} onSubmit={onSubmit} className="space-y-5">
      {catModal}
      {initial?.id && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="nature" value={nature} />
      <input type="hidden" name="review" value={review ? "on" : ""} />
      <input type="hidden" name="categoryId" value={categoryId ?? ""} />
      <input type="hidden" name="paymentMethodId" value={paymentMethodId ?? ""} />
      <input type="hidden" name="personId" value={personId ?? ""} />
      <input type="hidden" name="projectId" value={projectId ?? ""} />
      <input type="hidden" name="groupId" value={groupId ?? ""} />

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => switchKind("expense")}
          className={cn(
            "h-11 rounded-xl text-sm font-semibold border transition",
            !income
              ? "bg-[var(--color-primary)] text-white border-transparent"
              : "border-[var(--color-border)] text-[var(--color-muted-foreground)] hover:bg-[var(--color-muted)]"
          )}
        >
          Kiadás
        </button>
        <button
          type="button"
          onClick={() => switchKind("income")}
          className={cn(
            "h-11 rounded-xl text-sm font-semibold border transition",
            income
              ? "bg-emerald-600 text-white border-transparent"
              : "border-[var(--color-border)] text-[var(--color-muted-foreground)] hover:bg-[var(--color-muted)]"
          )}
        >
          Bevétel
        </button>
      </div>

      <Field
        label={income ? "Forrás" : "Megnevezés"}
        required
        hint={income ? "pl. Munkahely, Ügyfél" : "pl. Lidl, Shell, Spotify"}
      >
        <Input
          name="merchant"
          required
          value={merchant}
          onChange={(e) => onMerchantChange(e.target.value)}
          list="known-merchants"
          placeholder={income ? "Honnan jött a bevétel" : "Bolt vagy szolgáltató neve"}
          autoFocus={!initial}
        />
        <datalist id="known-merchants">
          {knownMerchants.map((m) => (
            <option key={m} value={m} />
          ))}
        </datalist>
      </Field>

      <Field label="Összeg" required>
        <div className="flex gap-2">
          <Input
            name="amount"
            inputMode={currency === "HUF" ? "numeric" : "decimal"}
            required
            value={amountStr}
            onChange={(e) => setAmountStr(formatAmountInput(e.target.value, currency))}
            placeholder={currency === "HUF" ? "pl. 4 990" : "pl. 12,50"}
            className={cn(
              "text-2xl font-bold h-14 tabular-nums",
              income && "text-emerald-600 dark:text-emerald-400"
            )}
          />
          <CurrencySelect
            name="currency"
            value={currency}
            onChange={(c) => {
              setCurrency(c);
              setAmountStr((s) => formatAmountInput(s, c));
            }}
            className="h-14 w-24 shrink-0 text-base"
          />
        </div>
        {currency !== "HUF" && (
          <p className="mt-1.5 text-xs text-[var(--color-muted-foreground)] tabular-nums">
            {rate == null
              ? "Árfolyam betöltése…"
              : `≈ ${formatHuf(foreignAmount * rate)} · MNB középárfolyam a tétel napján: ${rate.toLocaleString("hu-HU")} Ft / ${currency}`}
          </p>
        )}
      </Field>

      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-medium">Kategória</span>
          {autoApplied && (
            <span className="inline-flex items-center gap-1 text-[11px] text-[var(--color-primary)]">
              <Sparkles className="w-3 h-3" /> automatikusan
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {currentCats.map((c) => {
            const col = catColor(c.color);
            const Icon = catIcon(c.icon);
            const active = categoryId === c.id;
            return (
              <button
                type="button"
                key={c.id}
                onClick={() => pick(c.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full pl-2.5 pr-3 h-9 text-[13px] font-medium border transition",
                  active
                    ? cn(col.soft, col.text, "border-transparent ring-2", col.ring)
                    : "border-[var(--color-border)] text-[var(--color-foreground)] hover:bg-[var(--color-muted)]"
                )}
              >
                <Icon className={cn("w-4 h-4", active ? col.text : "text-[var(--color-muted-foreground)]")} />
                {c.name}
                {active && <Check className="w-3.5 h-3.5" />}
              </button>
            );
          })}
          <button
            type="button"
            onClick={addCategoryInline}
            className="inline-flex items-center gap-1 rounded-full pl-2 pr-3 h-9 text-[13px] font-medium border border-dashed border-[var(--color-border)] text-[var(--color-muted-foreground)] hover:border-[var(--color-primary)]/50 hover:text-[var(--color-primary)] transition"
          >
            <Plus className="w-4 h-4" />
            Új kategória
          </button>
        </div>
      </div>

      <div>
        <span className="block text-sm font-medium mb-2">
          {income ? "Hová érkezett" : "Miből fizetted"}
        </span>
        <div className="flex flex-wrap gap-2">
          {paymentMethods.map((pm) => {
            const col = catColor(pm.color);
            const Icon = payIcon(pm.kind);
            const active = paymentMethodId === pm.id;
            return (
              <button
                type="button"
                key={pm.id}
                onClick={() =>
                  setPaymentMethodId((cur) => (cur === pm.id ? null : pm.id))
                }
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full pl-2.5 pr-3 h-9 text-[13px] font-medium border transition",
                  active
                    ? cn(col.soft, col.text, "border-transparent ring-2", col.ring)
                    : "border-[var(--color-border)] text-[var(--color-foreground)] hover:bg-[var(--color-muted)]"
                )}
              >
                <Icon className={cn("w-4 h-4", active ? col.text : "text-[var(--color-muted-foreground)]")} />
                {pm.name}
                {pm.last4 && (
                  <span className="opacity-60 tabular-nums">··{pm.last4}</span>
                )}
                {active && <Check className="w-3.5 h-3.5" />}
              </button>
            );
          })}
          <AddLink href="/koltsegek/beallitasok" label="Kártya" />
        </div>
      </div>

      <div>
        <span className="block text-sm font-medium mb-2">
          {income ? "Kinek jött" : "Ki költötte"}
        </span>
        <div className="flex flex-wrap gap-2">
          {persons.map((p) => {
            const col = catColor(p.color);
            const active = personId === p.id;
            return (
              <button
                type="button"
                key={p.id}
                onClick={() => setPersonId((cur) => (cur === p.id ? null : p.id))}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full pl-2.5 pr-3 h-9 text-[13px] font-medium border transition",
                  active
                    ? cn(col.soft, col.text, "border-transparent ring-2", col.ring)
                    : "border-[var(--color-border)] text-[var(--color-foreground)] hover:bg-[var(--color-muted)]"
                )}
              >
                <span className={cn("w-2.5 h-2.5 rounded-full", col.dot)} />
                {p.name}
                {active && <Check className="w-3.5 h-3.5" />}
              </button>
            );
          })}
          <AddLink
            href="/koltsegek/beallitasok"
            label={persons.length ? "Személy" : "Add hozzá (Anikó, Csanád…)"}
          />
        </div>
      </div>

      <div>
        <span className="block text-sm font-medium mb-2">Projekt</span>
        <div className="flex flex-wrap gap-2">
          {projects.map((pr) => {
            const col = catColor(pr.color);
            const active = projectId === pr.id;
            return (
              <button
                type="button"
                key={pr.id}
                onClick={() => setProjectId((cur) => (cur === pr.id ? null : pr.id))}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full pl-2.5 pr-3 h-9 text-[13px] font-medium border transition",
                  active
                    ? cn(col.soft, col.text, "border-transparent ring-2", col.ring)
                    : "border-[var(--color-border)] text-[var(--color-foreground)] hover:bg-[var(--color-muted)]"
                )}
              >
                <span className={cn("w-2.5 h-2.5 rounded-full", col.dot)} />
                {pr.name}
                {active && <Check className="w-3.5 h-3.5" />}
              </button>
            );
          })}
          <AddLink
            href="/koltsegek/beallitasok"
            label={projects.length ? "Projekt" : "Add hozzá (pl. Autóvásárlás)"}
          />
        </div>
      </div>

      {!income && (
        <div>
          <span className="block text-sm font-medium mb-2">
            Beleszámít a havi kiadásokba?
          </span>
          <div className="grid grid-cols-2 gap-2">
            <NatureBtn
              active={nature === "avg"}
              onClick={() => setNature("avg")}
              icon={<CalendarClock className="w-4 h-4" />}
              title="Havi átlagos"
              desc="Igen — beleszámít a havi átlagba"
            />
            <NatureBtn
              active={nature === "project"}
              onClick={() => setNature("project")}
              icon={<FolderKanban className="w-4 h-4" />}
              title="Eseti projekt"
              desc="Nem — kimarad (autó, nyaralás)"
            />
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Field label="Dátum">
          <Input
            type="date"
            name="spentAt"
            value={day}
            onChange={(e) => setDay(e.target.value)}
          />
        </Field>
      </div>

      {!initial && (
        <div className="rounded-xl border border-[var(--color-border)] p-3.5">
          <label className="flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={recurring}
              onChange={(e) => setRecurring(e.target.checked)}
              className="w-4 h-4 accent-[var(--color-primary)]"
            />
            <span className="text-sm font-medium flex items-center gap-1.5">
              <Repeat className="w-4 h-4 text-[var(--color-muted-foreground)]" />
              {income ? "Ismétlődő havonta (pl. fizetés)" : "Ismétlődő havonta"}
            </span>
          </label>
          {recurring && (
            <div className="mt-3 flex items-center gap-2 text-sm">
              <span className="text-[var(--color-muted-foreground)]">Minden hónap</span>
              <input
                inputMode="numeric"
                value={recurringDay}
                onChange={(e) => setRecurringDay(e.target.value)}
                className="w-16 h-9 rounded-lg border border-[var(--color-input)] bg-[var(--color-card)] px-2 text-center tabular-nums focus:outline-none focus:ring-2 focus:ring-[var(--color-ring)]"
              />
              <span className="text-[var(--color-muted-foreground)]">napján.</span>
            </div>
          )}
          <input type="hidden" name="recurring" value={recurring ? "on" : ""} />
          <input type="hidden" name="recurringDay" value={recurringDay} />
        </div>
      )}

      <div>
        <span className="block text-sm font-medium mb-2">Csoport</span>
        <div className="flex flex-wrap gap-2">
          {groups.map((g) => {
            const col = catColor(g.color);
            const active = groupId === g.id;
            return (
              <button
                type="button"
                key={g.id}
                onClick={() => setGroupId((cur) => (cur === g.id ? null : g.id))}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full pl-2.5 pr-3 h-9 text-[13px] font-medium border transition",
                  active
                    ? cn(col.soft, col.text, "border-transparent ring-2", col.ring)
                    : "border-[var(--color-border)] text-[var(--color-foreground)] hover:bg-[var(--color-muted)]"
                )}
              >
                <span className={cn("w-2.5 h-2.5 rounded-full", col.dot)} />
                {g.name}
                {active && <Check className="w-3.5 h-3.5" />}
              </button>
            );
          })}
          <AddLink
            href="/koltsegek/beallitasok"
            label={groups.length ? "Csoport" : "Add hozzá (pl. Nyaralás elszámolás)"}
          />
        </div>
      </div>

      <label
        className={cn(
          "flex items-center gap-2.5 cursor-pointer rounded-xl border p-3.5 transition",
          review
            ? "border-amber-400/70 bg-amber-50 dark:bg-amber-500/10"
            : "border-[var(--color-border)]"
        )}
      >
        <input
          type="checkbox"
          checked={review}
          onChange={(e) => setReview(e.target.checked)}
          className="w-4 h-4 accent-amber-500"
        />
        <span className="text-sm font-medium flex items-center gap-1.5">
          <ClipboardCheck className="w-4 h-4 text-amber-500" />
          Felülvizsgálat — ezt még ellenőrizni kell
        </span>
      </label>

      <input type="hidden" name="planned" value={planned ? "on" : ""} />
      <label
        className={cn(
          "flex items-center gap-2.5 cursor-pointer rounded-xl border p-3.5 transition",
          planned
            ? "border-indigo-400/70 bg-indigo-50 dark:bg-indigo-500/10"
            : "border-[var(--color-border)]"
        )}
      >
        <input
          type="checkbox"
          checked={planned}
          onChange={(e) => setPlanned(e.target.checked)}
          className="w-4 h-4 accent-indigo-500"
        />
        <span className="text-sm font-medium flex items-center gap-1.5">
          <CalendarClock className="w-4 h-4 text-indigo-500" />
          Jövőbeni terv — még nem valós tétel
        </span>
      </label>

      <input type="hidden" name="tax" value={tax ? "on" : ""} />
      <label
        className={cn(
          "flex items-center gap-2.5 cursor-pointer rounded-xl border p-3.5 transition",
          tax
            ? "border-rose-400/70 bg-rose-50 dark:bg-rose-500/10"
            : "border-[var(--color-border)]"
        )}
      >
        <input
          type="checkbox"
          checked={tax}
          onChange={(e) => setTax(e.target.checked)}
          className="w-4 h-4 accent-rose-500"
        />
        <span className="text-sm font-medium flex items-center gap-1.5">
          <Landmark className="w-4 h-4 text-rose-500" />
          Adó — beleszámít a „Bevétel − adók" összegbe
        </span>
      </label>

      <Field label="Megjegyzés">
        <Textarea
          name="note"
          defaultValue={initial?.note ?? ""}
          placeholder="Nem kötelező"
          className="min-h-20"
        />
      </Field>

      {dupWarn && (
        <div className="rounded-xl border border-amber-400/70 bg-amber-50 dark:bg-amber-500/10 p-3.5 text-sm">
          <p className="flex items-start gap-2 text-amber-800 dark:text-amber-300">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>
              Ezen a napon már van <strong>{merchant}</strong> tétel ugyanennyiért.
              Biztosan nem duplikáció?
            </span>
          </p>
          <div className="mt-3 flex gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => {
                confirmedRef.current = true;
                setDupWarn(false);
                formRef.current?.requestSubmit();
              }}
            >
              Mégis rögzítem
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => setDupWarn(false)}
            >
              Mégse
            </Button>
          </div>
        </div>
      )}

      <SubmitButton size="lg" fullWidth pendingText={initial ? "Mentés…" : "Rögzítés…"}>
        {initial ? "Mentés" : income ? "Bevétel rögzítése" : "Kiadás rögzítése"}
      </SubmitButton>
    </form>
  );
}

function NatureBtn({
  active,
  onClick,
  icon,
  title,
  desc,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  title: string;
  desc: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex flex-col items-start gap-0.5 rounded-xl border p-3 text-left transition",
        active
          ? "border-[var(--color-primary)] bg-[var(--color-primary-soft)] ring-1 ring-[var(--color-primary)]/40"
          : "border-[var(--color-border)] hover:bg-[var(--color-muted)]"
      )}
    >
      <span
        className={cn(
          "flex items-center gap-1.5 text-sm font-medium",
          active ? "text-[var(--color-primary)]" : "text-[var(--color-foreground)]"
        )}
      >
        {icon}
        {title}
      </span>
      <span className="text-[11px] text-[var(--color-muted-foreground)]">{desc}</span>
    </button>
  );
}

function AddLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1 rounded-full pl-2 pr-3 h-9 text-[13px] font-medium border border-dashed border-[var(--color-border)] text-[var(--color-muted-foreground)] hover:border-[var(--color-primary)]/50 hover:text-[var(--color-primary)] transition"
    >
      <Plus className="w-4 h-4" />
      {label}
    </Link>
  );
}
