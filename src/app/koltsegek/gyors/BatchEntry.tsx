"use client";

import { useEffect, useMemo, useState } from "react";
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
import { Plus, X, CopyPlus, Undo2 } from "lucide-react";
import { removeRowWithUndo, restoreRow, type Removed } from "@/lib/row-undo";
import { CategorySelect } from "../CategorySelect";
import { ProjectSelect } from "../ProjectSelect";
import { CreatableSelect } from "../CreatableSelect";
import { Dropdown } from "@/components/ui/Dropdown";
import type {
  ExpenseCategory,
  ExpenseKind,
  PaymentMethod,
  Person,
  Project,
  ExpenseGroup,
} from "@/lib/types";
import {
  createCategoryInline,
  createIncomeCategoryInline,
} from "../actions";
import { formatAmountInput } from "@/lib/amount-input";
import { formatHuf, parseMoney, type Currency } from "@/lib/currency";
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

function todayStr(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

function fmtFt(n: number): string {
  return `${new Intl.NumberFormat("hu-HU").format(Math.round(n))} Ft`;
}

function toNum(v: string): number {
  return Number(v.replace(/\s/g, "").replace(",", "."));
}

type Row = {
  key: string;
  kind: ExpenseKind;
  amount: string;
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
  recurring: boolean;
  spentAt: string;
  note: string;
};

let counter = 0;
function emptyRow(kind: ExpenseKind = "expense"): Row {
  counter += 1;
  return {
    key: `r${counter}`,
    kind,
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
    recurring: false,
    spentAt: todayStr(),
    note: "",
  };
}

const ctrl =
  "h-9 w-full rounded-lg border border-[var(--color-input)] bg-[var(--color-card)] px-2 text-[13px] focus:outline-none focus:ring-2 focus:ring-[var(--color-ring)] focus:border-[var(--color-primary)]";

const COL_W: Record<string, number> = {
  kind: 110,
  amount: 180,
  merchant: 224,
  category: 160,
  nature: 130,
  payment: 150,
  person: 120,
  project: 130,
  group: 140,
  review: 120,
  planned: 110,
  tax: 90,
  recurring: 120,
  date: 150,
  note: 200,
};

export function BatchEntry({
  action,
  categories,
  incomeCategories = [],
  paymentMethods,
  persons,
  projects,
  groups = [],
  merchantMap,
  knownMerchants,
  projectSuggest = { byCategory: {}, byMerchant: {} },
  initialRows,
  defaultPersonId = "",
}: {
  action: (fd: FormData) => void | Promise<void>;
  categories: ExpenseCategory[];
  incomeCategories?: ExpenseCategory[];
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
  initialRows?: Array<Partial<Omit<Row, "key">>>;
  /** a „Ki(nek)” alapértéke új soroknál (Story 10.3) */
  defaultPersonId?: string;
}) {
  const blankRow = (kind: ExpenseKind = "expense"): Row => ({
    ...emptyRow(kind),
    personId: defaultPersonId && persons.some((p) => p.id === defaultPersonId) ? defaultPersonId : "",
  });
  const [catList, setCatList] = useState<ExpenseCategory[]>(categories);
  const [projList, setProjList] = useState<Project[]>(projects);
  const [payList, setPayList] = useState(paymentMethods);
  const [personList, setPersonList] = useState(persons);
  const [groupList, setGroupList] = useState(groups);
  const [incomeCatList, setIncomeCatList] =
    useState<ExpenseCategory[]>(incomeCategories);
  const [rows, setRows] = useState<Row[]>(() => {
    if (initialRows && initialRows.length) {
      return initialRows.map((seed) => ({
        ...blankRow((seed.kind as ExpenseKind) ?? "expense"),
        ...Object.fromEntries(Object.entries(seed).filter(([, v]) => v !== "" && v !== undefined)),
      }));
    }
    return [blankRow(), blankRow(), blankRow(), blankRow(), blankRow()];
  });

  const allColumns: ColumnDef[] = useMemo(() => {
    const cols: ColumnDef[] = [
      { key: "kind", label: "Típus", alwaysOn: true },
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
    cols.push({ key: "recurring", label: "Ismétlődő" });
    cols.push({ key: "date", label: "Dátum" });
    cols.push({ key: "note", label: "Megjegyzés" });
    return cols;
  }, []);

  const { isVisible, hidden, toggle, ready: colsReady } = useColumnVisibility(
    "cols:gyors-unified-v2",
    allColumns
  );
  const { isCollapsed, toggleCollapsed, cellClass, ready: collapsedReady } = useCollapsedColumns("cols-collapsed:gyors");

  function update(key: string, patch: Partial<Row>) {
    setRows((cur) =>
      cur.map((r) => {
        if (r.key !== key) return r;
        const next = { ...r, ...patch };
        if (
          next.kind === "expense" &&
          patch.merchant !== undefined &&
          !next.categoryId
        ) {
          const mapped = merchantMap[slugify(patch.merchant)];
          if (mapped && catList.some((c) => c.id === mapped)) {
            next.categoryId = mapped;
          }
        }
        // Projekt automatikus felajánlása (megnevezés/kategória → projekt, ≥3x).
        if (
          next.kind === "expense" &&
          !next.projectId &&
          (patch.merchant !== undefined || patch.categoryId !== undefined)
        ) {
          const sug =
            projectSuggest.byMerchant[slugify(next.merchant)] ??
            (next.categoryId
              ? projectSuggest.byCategory[next.categoryId]
              : undefined);
          if (sug && projList.some((p) => p.id === sug)) next.projectId = sug;
        }
        // Típusváltáskor a kategória ürül (más a készlet).
        if (patch.kind !== undefined && patch.kind !== r.kind) {
          next.categoryId = "";
        }
        return next;
      })
    );
  }

  // Story 10.18 – a törölt sorok veremben, a „Visszavonás” (vagy Ctrl+Z mezőn kívül) visszateszi őket.
  const [undoStack, setUndoStack] = useState<Removed<Row>[]>([]);

  function removeRow(key: string) {
    if (rows.length <= 1) return;
    const { rows: next, removed } = removeRowWithUndo(rows, key);
    if (!removed) return;
    setRows(next);
    setUndoStack((st) => [...st, removed]);
  }

  function undoRemove() {
    const last = undoStack[undoStack.length - 1];
    if (!last) return;
    setUndoStack((st) => st.slice(0, -1));
    setRows((cur) => restoreRow(cur, last));
  }

  useEffect(() => {
    if (undoStack.length === 0) return;
    function onKey(e: KeyboardEvent) {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.key.toLowerCase() !== "z") return;
      const t = e.target as HTMLElement | null;
      // mezőben a böngésző saját szöveg-visszavonása marad
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      e.preventDefault();
      undoRemove();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function addRow() {
    setRows((cur) => [...cur, blankRow(cur[cur.length - 1]?.kind ?? "expense")]);
  }

  function addRowLikeLast() {
    setRows((cur) => {
      const last = cur[cur.length - 1];
      const r = blankRow(last?.kind ?? "expense");
      if (last) {
        r.spentAt = last.spentAt;
        r.currency = last.currency;
        r.paymentMethodId = last.paymentMethodId;
        r.personId = last.personId;
        r.projectId = last.projectId;
        r.nature = last.nature;
      }
      return [...cur, r];
    });
  }

  // Story 11.1 – deviza-sorok Ft-értéke a sor napi MNB-árfolyamán (előnézet; a szerver számol véglegesen).
  const rates = useFxRateMap(rows.map((r) => ({ currency: r.currency, ymd: r.spentAt })));
  const rowHuf = (r: Row): number => {
    if (r.currency === "HUF") return toNum(r.amount);
    const rate = rates[`${r.currency}|${r.spentAt}`];
    return rate ? parseMoney(r.amount) * rate : 0;
  };
  const rowValue = (r: Row) => (r.currency === "HUF" ? toNum(r.amount) : parseMoney(r.amount));
  const valid = useMemo(
    () => rows.filter((r) => rowValue(r) > 0 && r.merchant.trim()),
    [rows]
  );
  const expenseTotal = valid
    .filter((r) => r.kind === "expense")
    .reduce((s, r) => s + rowHuf(r), 0);
  const incomeTotal = valid
    .filter((r) => r.kind === "income")
    .reduce((s, r) => s + rowHuf(r), 0);

  const payload = JSON.stringify(
    valid.map((r) => ({
      kind: r.kind,
      amount: r.amount,
      currency: r.currency,
      merchant: r.merchant,
      categoryId: r.categoryId,
      paymentMethodId: r.paymentMethodId,
      personId: r.personId,
      projectId: r.projectId,
      nature: r.kind === "income" ? "avg" : r.nature,
      review: r.review,
      planned: r.planned,
      tax: r.tax,
      recurring: r.recurring,
      groupId: r.groupId,
      spentAt: r.spentAt,
      note: r.note,
    }))
  );

  const showPerson = isVisible("person");
  const showProject = isVisible("project");
  const showGroup = isVisible("group");

  const minW =
    64 +
    allColumns.reduce((s, c) => s + (isVisible(c.key) ? (isCollapsed(c.key) ? COLLAPSED_W : COL_W[c.key] ?? 120) : 0), 0);

  return (
    <form action={action} className="mt-5">
      <input type="hidden" name="rows" value={payload} />

      <datalist id="batch-merchants">
        {knownMerchants.map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>

      <div className="flex justify-end mb-2">
        <ColumnToggle columns={allColumns} hidden={hidden} onToggle={toggle} />
      </div>

      <div className="sticky-table -mx-5 px-5">
        <table
          className={cn(
            "border-separate border-spacing-x-1.5 border-spacing-y-1.5 transition-opacity duration-150",
            !(colsReady && collapsedReady) && "opacity-0"
          )}
          style={{ minWidth: `${minW}px` }}
        >
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-wider text-[var(--color-muted-foreground)]">
              <th className="font-semibold w-7" />
              <ColHead label="Típus" collapsed={isCollapsed("kind")} onToggle={() => toggleCollapsed("kind")} className="w-28" />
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
              {isVisible("recurring") && <ColHead label="Ismétlődő" collapsed={isCollapsed("recurring")} onToggle={() => toggleCollapsed("recurring")} className="w-28" center />}
              {isVisible("date") && <ColHead label="Dátum" collapsed={isCollapsed("date")} onToggle={() => toggleCollapsed("date")} className="w-36" />}
              {isVisible("note") && <ColHead label="Megjegyzés" collapsed={isCollapsed("note")} onToggle={() => toggleCollapsed("note")} className="w-48" />}
              <th className="w-7" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const inc = r.kind === "income";
              const rowCats = inc ? incomeCatList : catList;
              return (
                <tr key={r.key} className="align-top">
                  <td className="text-xs text-[var(--color-muted-foreground)] tabular-nums pt-2">
                    {i + 1}.
                  </td>
                  <td className={cellClass("kind")}>
                    <Dropdown ariaLabel="Típus" value={r.kind} onChange={(v) => update(r.key, { kind: v as ExpenseKind })} options={[{ value: "expense", label: "Kiadás" }, { value: "income", label: "Bevétel" }]} emptyOption={false} className={cn(
                        ctrl,
                        "appearance-none font-medium",
                        inc && "text-emerald-600 dark:text-emerald-400"
                      )} />
                  </td>
                  <td className={cellClass("merchant")}>
                    <input
                      value={r.merchant}
                      onChange={(e) => update(r.key, { merchant: e.target.value })}
                      list="batch-merchants"
                      placeholder={inc ? "pl. Munkahely" : "pl. Lidl"}
                      className={ctrl}
                    />
                  </td>
                  <td className={cellClass("amount")}>
                    <div className="flex gap-1">
                      <input
                        inputMode="decimal"
                        value={r.amount}
                        onChange={(e) =>
                          update(r.key, { amount: formatAmountInput(e.target.value, r.currency) })
                        }
                        placeholder="0"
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
                    {r.currency !== "HUF" && parseMoney(r.amount) > 0 && (
                      <p className="mt-0.5 text-[11px] text-[var(--color-muted-foreground)] tabular-nums">
                        {rates[`${r.currency}|${r.spentAt}`] ? `≈ ${formatHuf(rowHuf(r))}` : "árfolyam…"}
                      </p>
                    )}
                  </td>
                  {isVisible("category") && (
                    <td className={cellClass("category")}>
                      <CategorySelect
                        categories={rowCats}
                        value={r.categoryId}
                        onChange={(id) => update(r.key, { categoryId: id })}
                        createFn={inc ? createIncomeCategoryInline : undefined}
                        onCreated={(c) =>
                          inc
                            ? setIncomeCatList((cur) => [...cur, c])
                            : setCatList((cur) => [...cur, c])
                        }
                        className={cn(ctrl, "appearance-none")}
                      />
                    </td>
                  )}
                  {isVisible("nature") && (
                    <td className={cellClass("nature")}>
                      {inc ? (
                        <div className={cn(ctrl, "flex items-center text-[var(--color-muted-foreground)]")}>—</div>
                      ) : (
                        <Dropdown ariaLabel="Jelleg" value={r.nature} onChange={(v) => update(r.key, { nature: v })} options={[{ value: "avg", label: "Havi átlagos" }, { value: "project", label: "Eseti projekt" }]} emptyOption={false} className={cn(ctrl, "appearance-none")} />
                      )}
                    </td>
                  )}
                  {isVisible("payment") && (
                    <td className={cellClass("payment")}>
                      <CreatableSelect kind="payment" items={payList} value={r.paymentMethodId} onChange={(v) => update(r.key, { paymentMethodId: v })} onCreated={(x) => setPayList((cur) => [...cur, x])} className={cn(ctrl, "appearance-none")} />
                    </td>
                  )}
                  {showPerson && (
                    <td className={cellClass("person")}>
                      <CreatableSelect kind="person" items={personList} value={r.personId} onChange={(v) => update(r.key, { personId: v })} onCreated={(x) => setPersonList((cur) => [...cur, x])} className={cn(ctrl, "appearance-none")} />
                    </td>
                  )}
                  {showProject && (
                    <td className={cellClass("project")}>
                      <ProjectSelect
                        projects={projList}
                        value={r.projectId}
                        onChange={(id) => update(r.key, { projectId: id })}
                        onCreated={(p) => setProjList((cur) => [...cur, p])}
                        className={cn(ctrl, "appearance-none")}
                      />
                    </td>
                  )}
                  {showGroup && (
                    <td className={cellClass("group")}>
                      <CreatableSelect kind="group" items={groupList} value={r.groupId} onChange={(v) => update(r.key, { groupId: v })} onCreated={(x) => setGroupList((cur) => [...cur, x])} className={cn(ctrl, "appearance-none")} />
                    </td>
                  )}
                  {isVisible("review") && (
                    <td className={cellClass("review")}>
                      <div className={cn(ctrl, "flex items-center justify-center")}>
                        <input
                          type="checkbox"
                          checked={r.review}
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
                          onChange={(e) => update(r.key, { tax: e.target.checked })}
                          className="w-4 h-4 accent-rose-500"
                          aria-label="Adó"
                        />
                      </div>
                    </td>
                  )}
                  {isVisible("recurring") && (
                    <td className={cellClass("recurring")}>
                      <div className={cn(ctrl, "flex items-center justify-center")}>
                        <input
                          type="checkbox"
                          checked={r.recurring}
                          onChange={(e) => update(r.key, { recurring: e.target.checked })}
                          className="w-4 h-4 accent-[var(--color-primary)]"
                          aria-label="Ismétlődő havonta"
                        />
                      </div>
                    </td>
                  )}
                  {isVisible("date") && (
                    <td className={cellClass("date")}>
                      <input
                        type="date"
                        min="1970-01-01"
                        max="2099-12-31"
                        value={r.spentAt}
                        onChange={(e) => update(r.key, { spentAt: e.target.value })}
                        className={ctrl}
                      />
                    </td>
                  )}
                  {isVisible("note") && (
                    <td className={cellClass("note")}>
                      <input
                        value={r.note}
                        onChange={(e) => update(r.key, { note: e.target.value })}
                        placeholder="Megjegyzés"
                        className={ctrl}
                      />
                    </td>
                  )}
                  <td className="pt-0.5">
                    <button
                      type="button"
                      onClick={() => removeRow(r.key)}
                      className="h-9 w-9 flex items-center justify-center text-[var(--color-muted-foreground)] hover:text-red-600"
                      aria-label="Sor törlése"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-3 flex flex-wrap gap-4">
        <button
          type="button"
          onClick={addRow}
          className="relative touch-hit inline-flex items-center gap-1.5 text-sm font-medium text-[var(--color-primary)] hover:brightness-110"
        >
          <Plus className="w-4 h-4" /> Új sor
        </button>
        <button
          type="button"
          onClick={addRowLikeLast}
          className="relative touch-hit inline-flex items-center gap-1.5 text-sm font-medium text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]"
          title="Új sor az előző sor adataival"
        >
          <CopyPlus className="w-4 h-4" /> Sor az előző adataival
        </button>
      </div>

      <div className="mt-6 sticky bottom-[var(--bottom-nav-h)] -mx-5 px-5 py-3 bg-[var(--color-background)]/95 backdrop-blur-md border-t border-[var(--color-border)]">
        <div className="flex items-center justify-between gap-3">
          <div className="text-sm">
            {incomeTotal > 0 && (
              <span className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                +{fmtFt(incomeTotal)}{" "}
              </span>
            )}
            <span className="font-semibold tabular-nums">−{fmtFt(expenseTotal)}</span>
            <span className="text-[var(--color-muted-foreground)]"> · {valid.length} tétel</span>
            {undoStack.length > 0 && (
              <button
                type="button"
                onClick={undoRemove}
                title="Az utoljára törölt sor visszaállítása (Ctrl+Z)"
                className="ml-3 inline-flex items-center gap-1 rounded-full border border-[var(--color-border)] px-2.5 py-1 text-xs font-medium text-[var(--color-primary)] hover:bg-[var(--color-primary-soft)] align-middle"
              >
                <Undo2 className="w-3.5 h-3.5" />
                Visszavonás
                {undoStack[undoStack.length - 1].row.merchant.trim() && (
                  <span className="max-w-[10rem] truncate text-[var(--color-muted-foreground)]">
                    : {undoStack[undoStack.length - 1].row.merchant.trim()}
                  </span>
                )}
                {undoStack.length > 1 && <span className="tabular-nums">({undoStack.length})</span>}
              </button>
            )}
          </div>
          <SubmitButton disabled={valid.length === 0}>
            {valid.length} tétel mentése
          </SubmitButton>
        </div>
      </div>
    </form>
  );
}
