"use client";

import { useMemo, useState } from "react";
import { SubmitButton } from "@/components/ui/SubmitButton";
import {
  ColHead,
  COLLAPSED_W,
  ColumnToggle,
  useCollapsedColumns,
  useColumnVisibility,
  type ColumnDef,
} from "@/components/ui/ColumnToggle";
import { cn } from "@/lib/cn";
import { catColor } from "@/lib/expense-visuals";
import { X, Search, Undo2, Trash2, SlidersHorizontal, Plus } from "lucide-react";
import { CategorySelect } from "../CategorySelect";
import { ProjectSelect } from "../ProjectSelect";
import { CreatableSelect } from "../CreatableSelect";
import { Dropdown } from "@/components/ui/Dropdown";
import { createIncomeCategoryInline } from "../actions";
import type {
  Expense,
  ExpenseCategory,
  ExpenseKind,
  PaymentMethod,
  Person,
  Project,
  ExpenseGroup,
} from "@/lib/types";
import { formatAmountInput } from "@/lib/amount-input";
import { formatHuf, parseMoney, toCurrency, type Currency } from "@/lib/currency";
import { CurrencySelect } from "../CurrencySelect";
import { useFxRateMap } from "../useFxRate";

function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function fmtFt(n: number): string {
  return `${new Intl.NumberFormat("hu-HU").format(Math.round(n))} Ft`;
}

function toNum(v: string): number {
  return Number(v.replace(/\s/g, "").replace(",", "."));
}

function tsToDay(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

function todayStr(): string {
  return tsToDay(Date.now());
}

const monthLabelFmt = new Intl.DateTimeFormat("hu-HU", {
  year: "numeric",
  month: "short",
});
function monthKeyToDate(k: string): Date {
  const [y, m] = k.split("-").map(Number);
  return new Date(y, (m || 1) - 1, 1);
}

type Row = {
  key: string; // React kulcs + belső azonosítás — új (nem mentett) sornál nem egyezik az id-vel
  id: string; // valós szerver id; üres string = még nem mentett, új sor
  kind: ExpenseKind;
  amount: string; // HUF-nál Ft, devizánál az eredeti összeg (Story 11.1)
  currency: Currency;
  merchant: string;
  categoryId: string;
  paymentMethodId: string;
  personId: string;
  projectId: string;
  groupId: string;
  nature: string;
  review: boolean;
  planned: boolean;
  tax: boolean;
  spentAt: string;
  note: string;
};

function toRow(e: Expense): Row {
  return {
    key: e.id,
    id: e.id,
    kind: e.kind ?? "expense",
    currency: toCurrency(e.currency),
    amount:
      toCurrency(e.currency) !== "HUF" && e.originalAmount != null
        ? formatAmountInput(String(e.originalAmount).replace(".", ","), toCurrency(e.currency))
        : formatAmountInput(String(e.amount), "HUF"),
    merchant: e.merchant,
    categoryId: e.categoryId ?? "",
    paymentMethodId: e.paymentMethodId ?? "",
    personId: e.personId ?? "",
    projectId: e.projectId ?? "",
    groupId: e.groupId ?? "",
    nature: e.nature ?? "avg",
    review: e.review ?? false,
    planned: e.planned ?? false,
    tax: e.tax ?? false,
    spentAt: tsToDay(e.spentAt),
    note: e.note ?? "",
  };
}

let newRowCounter = 0;
function emptyRow(): Row {
  newRowCounter += 1;
  return {
    key: `new-${newRowCounter}`,
    id: "",
    kind: "expense",
    amount: "",
    currency: "HUF",
    merchant: "",
    categoryId: "",
    paymentMethodId: "",
    personId: "",
    projectId: "",
    groupId: "",
    nature: "avg",
    review: false,
    planned: false,
    tax: false,
    spentAt: todayStr(),
    note: "",
  };
}

function serialize(r: Row): string {
  return JSON.stringify([
    r.kind,
    r.amount.trim(),
    r.currency,
    r.merchant.trim(),
    r.categoryId,
    r.paymentMethodId,
    r.personId,
    r.projectId,
    r.groupId,
    r.nature,
    r.review,
    r.planned,
    r.tax,
    r.spentAt,
    r.note,
  ]);
}

const ctrl =
  "h-9 w-full rounded-lg border border-[var(--color-input)] bg-[var(--color-card)] px-2 text-[13px] focus:outline-none focus:ring-2 focus:ring-[var(--color-ring)] focus:border-[var(--color-primary)]";

const COL_W: Record<string, number> = {
  kind: 110,
  date: 140,
  amount: 180,
  merchant: 224,
  category: 160,
  nature: 130,
  payment: 150,
  person: 120,
  project: 130,
  group: 140,
  review: 120,
  planned: 100,
  tax: 80,
  note: 200,
};

export function ExpenseTable({
  action,
  showAll = false,
  expenses,
  categories,
  incomeCategories = [],
  paymentMethods,
  persons,
  projects,
  groups = [],
  merchantMap,
  knownMerchants,
}: {
  showAll?: boolean;
  action: (fd: FormData) => void | Promise<void>;
  expenses: Expense[];
  categories: ExpenseCategory[];
  incomeCategories?: ExpenseCategory[];
  paymentMethods: PaymentMethod[];
  persons: Person[];
  projects: Project[];
  groups?: ExpenseGroup[];
  merchantMap: Record<string, string>;
  knownMerchants: string[];
}) {
  const allItems = expenses;

  // Elérhető oszlopok (a személy/projekt csak ha van ilyen adat).
  const allColumns: ColumnDef[] = useMemo(() => {
    const cols: ColumnDef[] = [
      { key: "kind", label: "Típus", alwaysOn: true },
      { key: "date", label: "Dátum" },
      { key: "merchant", label: "Megnevezés", alwaysOn: true },
      { key: "amount", label: "Összeg", alwaysOn: true },
      { key: "category", label: "Kategória" },
      { key: "nature", label: "Jelleg" },
      { key: "payment", label: "Fizetés" },
    ];
    cols.push({ key: "person", label: "Ki(nek)" });
    cols.push({ key: "project", label: "Projekt" });
    cols.push({ key: "group", label: "Csoport" });
    cols.push({ key: "review", label: "Felülvizsgálat" });
    cols.push({ key: "planned", label: "Jövőbeni terv" });
    cols.push({ key: "tax", label: "Adó" });
    cols.push({ key: "note", label: "Megjegyzés" });
    return cols;
  }, []);

  const { isVisible, hidden, toggle, ready: colsReady } = useColumnVisibility(
    "cols:koltsegek-tabla-v2",
    allColumns
  );
  const { isCollapsed, toggleCollapsed, cellClass, ready: collapsedReady } = useCollapsedColumns("cols-collapsed:tabla");

  const [catList, setCatList] = useState<ExpenseCategory[]>(categories);
  const [projList, setProjList] = useState<Project[]>(projects);
  const [payList, setPayList] = useState(paymentMethods);
  const [personList, setPersonList] = useState(persons);
  const [groupList, setGroupList] = useState(groups);
  const [incomeCatList, setIncomeCatList] = useState<ExpenseCategory[]>(incomeCategories);
  const [rows, setRows] = useState<Row[]>(() => allItems.map(toRow));
  const [deleted, setDeleted] = useState<Set<string>>(new Set());
  const [month, setMonth] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [kindF, setKindF] = useState<ExpenseKind | "all">("all");
  const [natureF, setNatureF] = useState<"all" | "avg" | "project">("all");
  const [reviewF, setReviewF] = useState(false);
  const [plannedF, setPlannedF] = useState<"all" | "planned" | "real">("all");
  const [cats, setCats] = useState<Set<string>>(new Set());
  const [pays, setPays] = useState<Set<string>>(new Set());
  const [people, setPeople] = useState<Set<string>>(new Set());
  const [projs, setProjs] = useState<Set<string>>(new Set());
  const [grps, setGrps] = useState<Set<string>>(new Set());

  function toggleSet(set: Set<string>, setter: (s: Set<string>) => void, id: string) {
    const next = new Set(set);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setter(next);
  }
  const filterCount =
    (kindF !== "all" ? 1 : 0) +
    (natureF !== "all" ? 1 : 0) +
    (reviewF ? 1 : 0) +
    (plannedF !== "all" ? 1 : 0) +
    cats.size +
    pays.size +
    people.size +
    projs.size +
    grps.size;

  const original = useMemo(() => {
    const m = new Map<string, string>();
    allItems.forEach((e) => m.set(e.id, serialize(toRow(e))));
    return m;
  }, [allItems]);

  const months = useMemo(() => {
    const set = new Set<string>();
    rows.forEach((r) => set.add(r.spentAt.slice(0, 7)));
    return [...set].filter(Boolean).sort().reverse();
  }, [rows]);

  function update(key: string, patch: Partial<Row>) {
    setRows((cur) =>
      cur.map((r) => {
        if (r.key !== key) return r;
        const next = { ...r, ...patch };
        // Típusváltáskor a kategória ürül (más a készlet), és a jelleg alap.
        if (patch.kind !== undefined && patch.kind !== r.kind) {
          next.categoryId = "";
          if (patch.kind === "income") next.nature = "avg";
        }
        if (next.kind === "expense" && patch.merchant !== undefined && !next.categoryId) {
          const mapped = merchantMap[slugify(patch.merchant)];
          if (mapped && catList.some((c) => c.id === mapped)) {
            next.categoryId = mapped;
          }
        }
        return next;
      })
    );
  }

  function markDeleted(id: string) {
    setDeleted((cur) => new Set(cur).add(id));
  }
  function undoDelete(id: string) {
    setDeleted((cur) => {
      const n = new Set(cur);
      n.delete(id);
      return n;
    });
  }
  // Új (még nem mentett) sor azonnali eltávolítása — nincs mit visszavonni.
  function removeNewRow(key: string) {
    setRows((cur) => cur.filter((r) => r.key !== key));
  }
  // Story 10.13: az új sor az aktív szűrők egyértelmű értékeit kapja (pl. szűrés Raiffeisenre →
  // az új tétel fizetési módja Raiffeisen), és szűrőtől függetlenül mindig látszik.
  function newRow(): Row {
    const one = (s: Set<string>) => (s.size === 1 ? [...s][0] : "");
    const r = emptyRow();
    if (kindF !== "all") r.kind = kindF;
    if (natureF !== "all") r.nature = natureF;
    if (plannedF === "planned") r.planned = true;
    if (reviewF) r.review = true;
    r.categoryId = one(cats);
    r.paymentMethodId = one(pays);
    r.personId = one(people);
    r.projectId = one(projs);
    r.groupId = one(grps);
    return r;
  }
  function addRowTop() {
    setMonth("all");
    setRows((cur) => [newRow(), ...cur]);
  }
  function addRowBottom() {
    setMonth("all");
    setRows((cur) => [...cur, newRow()]);
  }

  const q = search.trim().toLowerCase();
  const visible = rows.filter((r) => {
    if (!r.id) return true; // új, még nem mentett sor: a szűrők nem rejtik el
    if (month !== "all" && r.spentAt.slice(0, 7) !== month) return false;
    if (kindF !== "all" && (r.kind ?? "expense") !== kindF) return false;
    if (natureF !== "all" && !((r.kind ?? "expense") === "expense" && r.nature === natureF)) return false;
    if (reviewF && !r.review) return false;
    if (plannedF === "planned" && !r.planned) return false;
    if (plannedF === "real" && r.planned) return false;
    if (cats.size && !(r.categoryId && cats.has(r.categoryId))) return false;
    if (pays.size && !(r.paymentMethodId && pays.has(r.paymentMethodId))) return false;
    if (people.size && !(r.personId && people.has(r.personId))) return false;
    if (projs.size && !(r.projectId && projs.has(r.projectId))) return false;
    if (grps.size && !(r.groupId && grps.has(r.groupId))) return false;
    if (q && !r.merchant.toLowerCase().includes(q)) return false;
    return true;
  });

  const dirty = rows.filter(
    (r) => !deleted.has(r.id) && serialize(r) !== original.get(r.id)
  );
  // hiányos sor (összeg, név vagy dátum nélkül) nem mehet a szerverre – az üres dátumból „ma” lenne
  const rowValue = (r: Row) => (r.currency === "HUF" ? toNum(r.amount) : parseMoney(r.amount));
  const isComplete = (r: Row) => rowValue(r) > 0 && !!r.merchant.trim() && !!r.spentAt;
  const validDirty = dirty.filter(isComplete);
  // a még üres, kitöltetlen új sor nem hiba
  const invalidDirty = dirty.filter((r) => !isComplete(r) && (r.id || r.amount || r.merchant.trim()));
  const changeCount = validDirty.length + deleted.size;

  const payload = JSON.stringify(
    validDirty.map((r) => ({
      id: r.id,
      kind: r.kind,
      amount: r.amount,
      currency: r.currency,
      merchant: r.merchant,
      categoryId: r.categoryId,
      paymentMethodId: r.paymentMethodId,
      personId: r.personId,
      projectId: r.projectId,
      groupId: r.groupId,
      nature: r.nature,
      review: r.review,
      planned: r.planned,
      tax: r.tax,
      spentAt: r.spentAt,
      note: r.note,
    }))
  );
  const deletedPayload = JSON.stringify([...deleted]);

  const showPerson = isVisible("person");
  const showProject = isVisible("project");
  const showGroup = isVisible("group");
  const minW =
    40 +
    allColumns.reduce((s, c) => s + (isVisible(c.key) ? (isCollapsed(c.key) ? COLLAPSED_W : COL_W[c.key] ?? 120) : 0), 0);

  // Story 11.1 – deviza-sor Ft-értéke: változatlan sornál a mentett Ft, különben a napi árfolyammal becsült.
  const rates = useFxRateMap(
    visible.filter((r) => r.currency !== "HUF").map((r) => ({ currency: r.currency, ymd: r.spentAt }))
  );
  const savedHuf = useMemo(() => new Map(allItems.map((e) => [e.id, e.amount] as const)), [allItems]);
  const rowHuf = (r: Row): number => {
    if (r.currency === "HUF") return toNum(r.amount) || 0;
    if (r.id && serialize(r) === original.get(r.id)) return savedHuf.get(r.id) ?? 0;
    const rate = rates[`${r.currency}|${r.spentAt}`];
    return rate ? parseMoney(r.amount) * rate : 0;
  };
  const visibleTotal = visible
    .filter((r) => !deleted.has(r.id))
    .reduce((s, r) => s + (r.kind === "income" ? 1 : -1) * rowHuf(r), 0);

  return (
    <form action={action} className="mt-5">
      <input type="hidden" name="rows" value={payload} />
      <input type="hidden" name="deletedIds" value={deletedPayload} />
      {showAll && <input type="hidden" name="minden" value="1" />}

      <datalist id="table-merchants">
        {knownMerchants.map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>

      {/* Szűrők */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setShowFilters((v) => !v)}
          className="shrink-0 inline-flex items-center gap-2 h-10 px-3 rounded-xl border border-[var(--color-border)] text-sm font-medium hover:bg-[var(--color-muted)] transition"
        >
          <SlidersHorizontal className="w-4 h-4" />
          Szűrők
          {filterCount > 0 && (
            <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-[var(--color-primary)] text-white text-[11px]">
              {filterCount}
            </span>
          )}
        </button>
        <div className="relative flex-1 min-w-[160px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-muted-foreground)]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Keresés (megnevezés)…"
            className="w-full h-10 rounded-xl border border-[var(--color-input)] bg-[var(--color-background)] pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-ring)]"
          />
        </div>
        <ColumnToggle columns={allColumns} hidden={hidden} onToggle={toggle} />
      </div>

      <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
        <MonthChip active={month === "all"} onClick={() => setMonth("all")}>
          Összes
        </MonthChip>
        {months.map((m) => (
          <MonthChip key={m} active={month === m} onClick={() => setMonth(m)}>
            {monthLabelFmt.format(monthKeyToDate(m))}
          </MonthChip>
        ))}
      </div>

      {showFilters && (
        <div className="mt-3 space-y-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-card)] p-4">
          <TChipGroup label="Típus">
            {(["all", "expense", "income"] as const).map((k) => (
              <TChip key={k} active={kindF === k} onClick={() => setKindF(k)}>
                {k === "all" ? "Mind" : k === "expense" ? "Kiadás" : "Bevétel"}
              </TChip>
            ))}
          </TChipGroup>
          <TChipGroup label="Jelleg">
            {(["all", "avg", "project"] as const).map((n) => (
              <TChip key={n} active={natureF === n} onClick={() => setNatureF(n)}>
                {n === "all" ? "Mind" : n === "avg" ? "Havi átlagos" : "Eseti projekt"}
              </TChip>
            ))}
          </TChipGroup>
          <TChipGroup label="Felülvizsgálat">
            <TChip active={!reviewF} onClick={() => setReviewF(false)}>
              Mind
            </TChip>
            <TChip active={reviewF} onClick={() => setReviewF(true)}>
              Csak felülvizsgálandó
            </TChip>
          </TChipGroup>
          <TChipGroup label="Jövőbeni terv">
            {(["all", "real", "planned"] as const).map((p) => (
              <TChip key={p} active={plannedF === p} onClick={() => setPlannedF(p)}>
                {p === "all" ? "Mind" : p === "real" ? "Csak valós" : "Csak terv"}
              </TChip>
            ))}
          </TChipGroup>
          {(catList.length > 0 || incomeCatList.length > 0) && (
            <TChipGroup label="Kategória">
              {[...catList, ...incomeCatList].map((c) => (
                <DotChip key={c.id} color={c.color} active={cats.has(c.id)} onClick={() => toggleSet(cats, setCats, c.id)}>
                  {c.name}
                </DotChip>
              ))}
            </TChipGroup>
          )}
          {payList.length > 0 && (
            <TChipGroup label="Fizetés">
              {payList.map((p) => (
                <DotChip key={p.id} color={p.color} active={pays.has(p.id)} onClick={() => toggleSet(pays, setPays, p.id)}>
                  {p.name}
                </DotChip>
              ))}
            </TChipGroup>
          )}
          {personList.length > 0 && (
            <TChipGroup label="Ki(nek)">
              {personList.map((p) => (
                <DotChip key={p.id} color={p.color} active={people.has(p.id)} onClick={() => toggleSet(people, setPeople, p.id)}>
                  {p.name}
                </DotChip>
              ))}
            </TChipGroup>
          )}
          {projList.length > 0 && (
            <TChipGroup label="Projekt">
              {projList.map((p) => (
                <DotChip key={p.id} color={p.color} active={projs.has(p.id)} onClick={() => toggleSet(projs, setProjs, p.id)}>
                  {p.name}
                </DotChip>
              ))}
            </TChipGroup>
          )}
          {groupList.length > 0 && (
            <TChipGroup label="Csoport">
              {groupList.map((g) => (
                <DotChip key={g.id} color={g.color} active={grps.has(g.id)} onClick={() => toggleSet(grps, setGrps, g.id)}>
                  {g.name}
                </DotChip>
              ))}
            </TChipGroup>
          )}
          {filterCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setKindF("all");
                setNatureF("all");
                setReviewF(false);
                setPlannedF("all");
                setCats(new Set());
                setPays(new Set());
                setPeople(new Set());
                setProjs(new Set());
                setGrps(new Set());
              }}
              className="text-sm text-[var(--color-primary)] font-medium"
            >
              Szűrők törlése
            </button>
          )}
        </div>
      )}

      <div className="mt-4 flex justify-end">
        <button
          type="button"
          onClick={addRowTop}
          className="relative touch-hit inline-flex items-center gap-1.5 text-sm font-medium text-[var(--color-primary)] hover:brightness-110"
        >
          <Plus className="w-4 h-4" /> Új tétel
        </button>
      </div>

      <div className="mt-2 sticky-table -mx-5 px-5">
        <table
          className={cn(
            "border-separate border-spacing-x-1.5 border-spacing-y-1.5 transition-opacity duration-150",
            !(colsReady && collapsedReady) && "opacity-0"
          )}
          style={{ minWidth: `${minW}px` }}
        >
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-wider text-[var(--color-muted-foreground)]">
              <ColHead label="Típus" collapsed={isCollapsed("kind")} onToggle={() => toggleCollapsed("kind")} className="w-28" />
              {isVisible("date") && <ColHead label="Dátum" collapsed={isCollapsed("date")} onToggle={() => toggleCollapsed("date")} className="w-36" />}
              <ColHead label="Megnevezés" collapsed={isCollapsed("merchant")} onToggle={() => toggleCollapsed("merchant")} className="w-56" />
              <ColHead label="Összeg" collapsed={isCollapsed("amount")} onToggle={() => toggleCollapsed("amount")} className="w-44" />
              {isVisible("category") && <ColHead label="Kategória" collapsed={isCollapsed("category")} onToggle={() => toggleCollapsed("category")} className="w-40" />}
              {isVisible("nature") && <ColHead label="Jelleg" collapsed={isCollapsed("nature")} onToggle={() => toggleCollapsed("nature")} className="w-32" />}
              {isVisible("payment") && <ColHead label="Fizetés" collapsed={isCollapsed("payment")} onToggle={() => toggleCollapsed("payment")} className="w-36" />}
              {showPerson && <ColHead label="Ki(nek)" collapsed={isCollapsed("person")} onToggle={() => toggleCollapsed("person")} className="w-28" />}
              {showProject && <ColHead label="Projekt" collapsed={isCollapsed("project")} onToggle={() => toggleCollapsed("project")} className="w-32" />}
              {showGroup && <ColHead label="Csoport" collapsed={isCollapsed("group")} onToggle={() => toggleCollapsed("group")} className="w-36" />}
              {isVisible("review") && <ColHead label="Felülvizsg." collapsed={isCollapsed("review")} onToggle={() => toggleCollapsed("review")} className="w-28" center />}
              {isVisible("planned") && <ColHead label="Terv" collapsed={isCollapsed("planned")} onToggle={() => toggleCollapsed("planned")} className="w-24" center />}
              {isVisible("tax") && <ColHead label="Adó" collapsed={isCollapsed("tax")} onToggle={() => toggleCollapsed("tax")} className="w-20" center />}
              {isVisible("note") && <ColHead label="Megjegyzés" collapsed={isCollapsed("note")} onToggle={() => toggleCollapsed("note")} className="w-48" />}
              <th className="w-7" />
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => {
              const isDeleted = deleted.has(r.id);
              const isDirty =
                !isDeleted && serialize(r) !== original.get(r.id);
              return (
                <tr
                  key={r.key}
                  className={cn(
                    "align-top",
                    isDeleted && "opacity-40",
                    r.planned && !isDeleted && "bg-indigo-500/[0.06]",
                    isDirty && "ring-1 ring-[var(--color-primary)]/30 rounded-lg",
                    isDirty && invalidDirty.includes(r) && "ring-red-500/60 bg-red-500/[0.05]"
                  )}
                >
                  <td className={cellClass("kind")}>
                    <Dropdown ariaLabel="Típus" value={r.kind} disabled={isDeleted} onChange={(v) => update(r.key, { kind: v as ExpenseKind })} options={[{ value: "expense", label: "Kiadás" }, { value: "income", label: "Bevétel" }]} emptyOption={false} className={cn(
                        ctrl,
                        "appearance-none font-medium",
                        r.kind === "income" && "text-emerald-600 dark:text-emerald-400"
                      )} />
                  </td>
                  {isVisible("date") && (
                    <td className={cellClass("date")}>
                      <input
                        type="date"
                        min="1970-01-01"
                        max="2099-12-31"
                        value={r.spentAt}
                        disabled={isDeleted}
                        onChange={(e) => update(r.key, { spentAt: e.target.value })}
                        className={ctrl}
                      />
                    </td>
                  )}
                  <td className={cellClass("merchant")}>
                    <input
                      value={r.merchant}
                      disabled={isDeleted}
                      onChange={(e) => update(r.key, { merchant: e.target.value })}
                      list="table-merchants"
                      className={ctrl}
                    />
                  </td>
                  <td className={cellClass("amount")}>
                    <div className="flex gap-1">
                      <input
                        inputMode="decimal"
                        value={r.amount}
                        disabled={isDeleted}
                        onChange={(e) =>
                          update(r.key, { amount: formatAmountInput(e.target.value, r.currency) })
                        }
                        className={cn(ctrl, "tabular-nums font-medium min-w-[6.5rem]")}
                      />
                      <CurrencySelect
                        value={r.currency}
                        onChange={(c) =>
                          update(r.key, { currency: c, amount: formatAmountInput(r.amount, c) })
                        }
                        className="h-9 w-[58px] shrink-0 px-1 text-[12px]"
                      />
                    </div>
                    {r.currency !== "HUF" && rowValue(r) > 0 && (
                      <p className="mt-0.5 text-[11px] text-[var(--color-muted-foreground)] tabular-nums">
                        {rowHuf(r) ? `= ${formatHuf(rowHuf(r))}` : "árfolyam…"}
                      </p>
                    )}
                  </td>
                  {isVisible("category") && (
                    <td className={cellClass("category")}>
                      <CategorySelect
                        categories={r.kind === "income" ? incomeCatList : catList}
                        value={r.categoryId}
                        onChange={(id) => update(r.key, { categoryId: id })}
                        onCreated={(c) =>
                          r.kind === "income"
                            ? setIncomeCatList((cur) => [...cur, c])
                            : setCatList((cur) => [...cur, c])
                        }
                        createFn={r.kind === "income" ? createIncomeCategoryInline : undefined}
                        disabled={isDeleted}
                        className={cn(ctrl, "appearance-none")}
                      />
                    </td>
                  )}
                  {isVisible("nature") && (
                    <td className={cellClass("nature")}>
                      {r.kind === "income" ? (
                        <div className={cn(ctrl, "flex items-center text-[var(--color-muted-foreground)]")}>—</div>
                      ) : (
                        <Dropdown ariaLabel="Jelleg" value={r.nature} disabled={isDeleted} onChange={(v) => update(r.key, { nature: v })} options={[{ value: "avg", label: "Havi átlagos" }, { value: "project", label: "Eseti projekt" }]} emptyOption={false} className={cn(ctrl, "appearance-none")} />
                      )}
                    </td>
                  )}
                  {isVisible("payment") && (
                    <td className={cellClass("payment")}>
                      <CreatableSelect kind="payment" items={payList} value={r.paymentMethodId} disabled={isDeleted} onChange={(v) => update(r.key, { paymentMethodId: v })} onCreated={(x) => setPayList((cur) => [...cur, x])} className={cn(ctrl, "appearance-none")} />
                    </td>
                  )}
                  {showPerson && (
                    <td className={cellClass("person")}>
                      <CreatableSelect kind="person" items={personList} value={r.personId} disabled={isDeleted} onChange={(v) => update(r.key, { personId: v })} onCreated={(x) => setPersonList((cur) => [...cur, x])} className={cn(ctrl, "appearance-none")} />
                    </td>
                  )}
                  {showProject && (
                    <td className={cellClass("project")}>
                      <ProjectSelect
                        projects={projList}
                        value={r.projectId}
                        disabled={isDeleted}
                        onChange={(id) => update(r.key, { projectId: id })}
                        onCreated={(p) => setProjList((cur) => [...cur, p])}
                        className={cn(ctrl, "appearance-none")}
                      />
                    </td>
                  )}
                  {showGroup && (
                    <td className={cellClass("group")}>
                      <CreatableSelect kind="group" items={groupList} value={r.groupId} disabled={isDeleted} onChange={(v) => update(r.key, { groupId: v })} onCreated={(x) => setGroupList((cur) => [...cur, x])} className={cn(ctrl, "appearance-none")} />
                    </td>
                  )}
                  {isVisible("review") && (
                    <td className={cellClass("review")}>
                      <div className={cn(ctrl, "flex items-center justify-center")}>
                        <input
                          type="checkbox"
                          checked={r.review}
                          disabled={isDeleted}
                          onChange={(e) => update(r.key, { review: e.target.checked })}
                          className="w-4 h-4 accent-amber-500"
                          aria-label="Felülvizsgálat"
                        />
                      </div>
                    </td>
                  )}
                  {isVisible("planned") && (
                    <td className={cellClass("planned")}>
                      <div className={cn(ctrl, "flex items-center justify-center")}>
                        <input
                          type="checkbox"
                          checked={r.planned}
                          disabled={isDeleted}
                          onChange={(e) => update(r.key, { planned: e.target.checked })}
                          className="w-4 h-4 accent-indigo-500"
                          aria-label="Jövőbeni terv"
                        />
                      </div>
                    </td>
                  )}
                  {isVisible("tax") && (
                    <td className={cellClass("tax")}>
                      <div className={cn(ctrl, "flex items-center justify-center")}>
                        <input
                          type="checkbox"
                          checked={r.tax}
                          disabled={isDeleted}
                          onChange={(e) => update(r.key, { tax: e.target.checked })}
                          className="w-4 h-4 accent-rose-500"
                          aria-label="Adó"
                        />
                      </div>
                    </td>
                  )}
                  {isVisible("note") && (
                    <td className={cellClass("note")}>
                      <input
                        value={r.note}
                        disabled={isDeleted}
                        onChange={(e) => update(r.key, { note: e.target.value })}
                        placeholder="Megjegyzés"
                        className={ctrl}
                      />
                    </td>
                  )}
                  <td className="pt-0.5">
                    {isDeleted ? (
                      <button
                        type="button"
                        onClick={() => undoDelete(r.id)}
                        className="h-9 w-9 flex items-center justify-center text-[var(--color-muted-foreground)] hover:text-[var(--color-primary)]"
                        aria-label="Törlés visszavonása"
                      >
                        <Undo2 className="w-4 h-4" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => (r.id ? markDeleted(r.id) : removeNewRow(r.key))}
                        className="h-9 w-9 flex items-center justify-center text-[var(--color-muted-foreground)] hover:text-red-600"
                        aria-label="Törlés"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {visible.length === 0 && (
        <p className="py-10 text-center text-sm text-[var(--color-muted-foreground)]">
          Nincs a szűrőnek megfelelő tétel.
        </p>
      )}

      <div className="mt-2">
        <button
          type="button"
          onClick={addRowBottom}
          className="relative touch-hit inline-flex items-center gap-1.5 text-sm font-medium text-[var(--color-primary)] hover:brightness-110"
        >
          <Plus className="w-4 h-4" /> Új tétel
        </button>
      </div>

      <div className="mt-6 sticky bottom-[var(--bottom-nav-h)] -mx-5 px-5 py-3 bg-[var(--color-background)]/95 backdrop-blur-md border-t border-[var(--color-border)]">
        <div className="flex items-center justify-between gap-3">
          <div className="text-sm">
            <span className="font-semibold tabular-nums">
              egyenleg {visibleTotal >= 0 ? "+" : ""}{fmtFt(visibleTotal)}
            </span>
            <span className="text-[var(--color-muted-foreground)]">
              {" "}
              · {visible.filter((r) => !deleted.has(r.id)).length} tétel
              {deleted.size > 0 && (
                <span className="text-red-600">
                  {" "}
                  · {deleted.size} törlésre
                </span>
              )}
            </span>
          </div>
          {invalidDirty.length > 0 && (
            <span className="text-xs text-red-600 dark:text-red-400">
              {invalidDirty.length} hiányos sor nem kerül mentésre (összeg, név és dátum kell)
            </span>
          )}
          <SubmitButton
            disabled={changeCount === 0}
            leftIcon={
              deleted.size > 0 ? <Trash2 className="w-4 h-4" /> : undefined
            }
          >
            {changeCount === 0
              ? "Nincs változás"
              : `${changeCount} változás mentése`}
          </SubmitButton>
        </div>
      </div>
    </form>
  );
}

function MonthChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "shrink-0 h-9 px-3.5 rounded-full text-sm font-medium border transition whitespace-nowrap",
        active
          ? "bg-[var(--color-primary)] text-white border-transparent"
          : "border-[var(--color-border)] text-[var(--color-muted-foreground)] hover:bg-[var(--color-muted)]"
      )}
    >
      {children}
    </button>
  );
}

function TChipGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs font-medium text-[var(--color-muted-foreground)] mb-1.5">{label}</p>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

function TChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "h-8 px-3 rounded-full text-[13px] font-medium border transition",
        active
          ? "bg-[var(--color-primary)] text-white border-transparent"
          : "border-[var(--color-border)] text-[var(--color-muted-foreground)] hover:bg-[var(--color-muted)]"
      )}
    >
      {children}
    </button>
  );
}

function DotChip({
  color,
  active,
  onClick,
  children,
}: {
  color: string;
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  const col = catColor(color);
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full pl-2 pr-2.5 h-8 text-[13px] font-medium border transition",
        active
          ? cn(col.soft, col.text, "border-transparent ring-1", col.ring)
          : "border-[var(--color-border)] text-[var(--color-muted-foreground)] hover:bg-[var(--color-muted)]"
      )}
    >
      <span className={cn("w-2 h-2 rounded-full", col.dot)} />
      {children}
    </button>
  );
}
