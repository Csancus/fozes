import { getRateFor, ymdOf, type Currency } from "./fx";
import { redis, key, newId, slug } from "./redis";
import type {
  Location,
  Recipe,
  PantryItem,
  ShoppingList,
  Purchase,
  CookedMeal,
  CatalogItem,
  Expense,
  ExpenseCategory,
  PaymentMethod,
  Person,
  Project,
  Goal,
  ExpenseGroup,
  Merchant,
  RecurringExpense,
  IncomeCategory,
  ExpenseKind,
  ExpenseNature,
  CostSetup,
  SavedItem,
  SavedType,
  Trip,
  TripDay,
  Task,
  TaskList,
  TaskStatus,
  TaskFileMeta,
  Note,
  User,
  JournalEntry,
  JournalFile,
} from "./types";
import bcrypt from "bcryptjs";
import {
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_PAYMENT_METHODS,
  DEFAULT_INCOME_CATEGORIES,
  DEFAULT_SAVED_TYPES,
  EMPTY_COST_SETUP,
} from "./types";
import { offloadImage, uploadDataUrl, isR2Configured } from "./r2";

// Sok rekord beolvasasa EGY korben: SMEMBERS + N darab GET helyett SMEMBERS +
// MGET. Az Upstash REST-en minden GET egy szamolt keres, igy egy 100 elemu
// lista betoltese ~101 helyett 2 keresbe kerul. A darabolas az URL-hossz
// (es a memoria) miatt van.
const MGET_CHUNK = 100;

async function getMany<T>(keys: string[]): Promise<T[]> {
  if (keys.length === 0) return [];
  const out: T[] = [];
  for (let i = 0; i < keys.length; i += MGET_CHUNK) {
    const slice = keys.slice(i, i + MGET_CHUNK);
    const got = await redis.mget<(T | null)[]>(...slice);
    for (const v of got) if (v) out.push(v);
  }
  return out;
}

// ============ LOCATIONS ============

export async function listLocations(hh: string): Promise<Location[]> {
  const ids = await redis.smembers(key.locations(hh));
  if (ids.length === 0) return [];
  const items = await getMany<Location>(ids.map((id) => key.location(hh, id)));
  return items
    .filter((l): l is Location => !!l)
    .sort((a, b) => a.createdAt - b.createdAt);
}

export async function getLocation(hh: string, id: string) {
  return redis.get<Location>(key.location(hh, id));
}

export async function createLocation(
  hh: string,
  input: Pick<Location, "name" | "kind">
) {
  const loc: Location = {
    id: newId(),
    name: input.name.trim(),
    kind: input.kind,
    createdAt: Date.now(),
  };
  await redis.set(key.location(hh, loc.id), loc);
  await redis.sadd(key.locations(hh), loc.id);
  return loc;
}

export async function updateLocation(
  hh: string,
  id: string,
  patch: Partial<Pick<Location, "name" | "kind">>
) {
  const cur = await getLocation(hh, id);
  if (!cur) return null;
  const next = { ...cur, ...patch };
  await redis.set(key.location(hh, id), next);
  return next;
}

export async function deleteLocation(hh: string, id: string) {
  await redis.del(key.location(hh, id));
  await redis.srem(key.locations(hh), id);
}

export async function ensureDefaultLocations(hh: string) {
  const existing = await listLocations(hh);
  if (existing.length > 0) return existing;
  await createLocation(hh, { name: "Hűtő", kind: "fridge" });
  await createLocation(hh, { name: "Fagyasztó", kind: "freezer" });
  await createLocation(hh, { name: "Tartós szekrény", kind: "pantry" });
  return listLocations(hh);
}

// ============ RECIPES ============

export async function listRecipes(
  hh: string,
  opts?: { includeArchived?: boolean }
): Promise<Recipe[]> {
  const ids = await redis.smembers(key.recipes(hh));
  if (ids.length === 0) return [];
  const items = await getMany<Recipe>(ids.map((id) => key.recipe(hh, id)));
  const includeArchived = opts?.includeArchived ?? false;
  return items
    .filter((r): r is Recipe => !!r)
    .filter((r) => (includeArchived ? true : (r.archivedAt ?? null) == null))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getRecipe(hh: string, id: string) {
  return redis.get<Recipe>(key.recipe(hh, id));
}

export async function saveRecipe(
  hh: string,
  input: Omit<Recipe, "id" | "createdAt" | "updatedAt" | "archivedAt"> & {
    id?: string;
    archivedAt?: number | null;
  }
) {
  const now = Date.now();
  const id = input.id ?? newId();
  const existing = input.id ? await getRecipe(hh, input.id) : null;
  const r: Recipe = {
    id,
    name: input.name.trim(),
    servings: input.servings,
    category: input.category ?? null,
    eventId: input.eventId ?? null,
    caloriesPerServing: input.caloriesPerServing ?? null,
    proteinPerServing: input.proteinPerServing ?? null,
    imageUrl: input.imageUrl ?? null,
    ingredients: input.ingredients,
    instructions: input.instructions,
    tags: input.tags,
    cost: input.cost ?? null,
    difficulty: input.difficulty ?? null,
    archivedAt:
      input.archivedAt !== undefined
        ? input.archivedAt
        : existing?.archivedAt ?? null,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  await redis.set(key.recipe(hh, id), r);
  await redis.sadd(key.recipes(hh), id);
  return r;
}

export async function deleteRecipe(hh: string, id: string) {
  await redis.del(key.recipe(hh, id));
  await redis.srem(key.recipes(hh), id);
}

export async function archiveRecipe(hh: string, id: string) {
  const cur = await getRecipe(hh, id);
  if (!cur) return null;
  const next: Recipe = { ...cur, archivedAt: Date.now(), updatedAt: Date.now() };
  await redis.set(key.recipe(hh, id), next);
  return next;
}

export async function unarchiveRecipe(hh: string, id: string) {
  const cur = await getRecipe(hh, id);
  if (!cur) return null;
  const next: Recipe = { ...cur, archivedAt: null, updatedAt: Date.now() };
  await redis.set(key.recipe(hh, id), next);
  return next;
}

// ============ PANTRY ============

export async function listPantry(hh: string): Promise<PantryItem[]> {
  const ids = await redis.smembers(key.pantry(hh));
  if (ids.length === 0) return [];
  const items = await getMany<PantryItem>(ids.map((id) => key.pantryItem(hh, id)));
  return items
    .filter((p): p is PantryItem => !!p)
    .sort((a, b) => {
      if (a.expiresAt && b.expiresAt) return a.expiresAt - b.expiresAt;
      if (a.expiresAt) return -1;
      if (b.expiresAt) return 1;
      return a.name.localeCompare(b.name, "hu");
    });
}

export async function getPantryItem(hh: string, id: string) {
  return redis.get<PantryItem>(key.pantryItem(hh, id));
}

export async function savePantryItem(
  hh: string,
  input: Omit<PantryItem, "id" | "boughtAt"> & { id?: string; boughtAt?: number }
) {
  const id = input.id ?? newId();
  const existing = input.id ? await getPantryItem(hh, input.id) : null;
  const item: PantryItem = {
    id,
    name: input.name.trim(),
    qty: input.qty,
    unit: input.unit,
    locationId: input.locationId,
    expiresAt: input.expiresAt,
    boughtAt: existing?.boughtAt ?? input.boughtAt ?? Date.now(),
    price: input.price,
    note: input.note,
  };
  await redis.set(key.pantryItem(hh, id), item);
  await redis.sadd(key.pantry(hh), id);
  return item;
}

export async function deletePantryItem(hh: string, id: string) {
  await redis.del(key.pantryItem(hh, id));
  await redis.srem(key.pantry(hh), id);
}

// ============ SHOPPING LISTS ============

export async function listShoppingLists(hh: string): Promise<ShoppingList[]> {
  const ids = await redis.smembers(key.shoppingLists(hh));
  if (ids.length === 0) return [];
  const items = await getMany<ShoppingList>(ids.map((id) => key.shoppingList(hh, id)));
  return items
    .filter((s): s is ShoppingList => !!s)
    .sort((a, b) => b.createdAt - a.createdAt);
}

export async function getShoppingList(hh: string, id: string) {
  return redis.get<ShoppingList>(key.shoppingList(hh, id));
}

export async function saveShoppingList(hh: string, list: ShoppingList) {
  await redis.set(key.shoppingList(hh, list.id), list);
  await redis.sadd(key.shoppingLists(hh), list.id);
  return list;
}

export async function deleteShoppingList(hh: string, id: string) {
  await redis.del(key.shoppingList(hh, id));
  await redis.srem(key.shoppingLists(hh), id);
}

// ============ PURCHASES ============

export async function listPurchases(hh: string): Promise<Purchase[]> {
  const ids = await redis.smembers(key.purchases(hh));
  if (ids.length === 0) return [];
  const items = await getMany<Purchase>(ids.map((id) => key.purchase(hh, id)));
  return items
    .filter((p): p is Purchase => !!p)
    .sort((a, b) => b.purchasedAt - a.purchasedAt);
}

export async function getPurchase(hh: string, id: string) {
  return redis.get<Purchase>(key.purchase(hh, id));
}

export async function savePurchase(hh: string, p: Purchase) {
  await redis.set(key.purchase(hh, p.id), p);
  await redis.sadd(key.purchases(hh), p.id);
  return p;
}

export async function deletePurchase(hh: string, id: string) {
  await redis.del(key.purchase(hh, id));
  await redis.srem(key.purchases(hh), id);
}

// ============ COOKED MEALS ============

export async function listCookedMeals(hh: string): Promise<CookedMeal[]> {
  const ids = await redis.smembers(key.meals(hh));
  if (ids.length === 0) return [];
  const items = await getMany<CookedMeal>(ids.map((id) => key.meal(hh, id)));
  return items
    .filter((m): m is CookedMeal => !!m)
    .sort((a, b) => b.cookedAt - a.cookedAt);
}

export async function getCookedMeal(hh: string, id: string) {
  return redis.get<CookedMeal>(key.meal(hh, id));
}

export async function saveCookedMeal(hh: string, meal: CookedMeal) {
  await redis.set(key.meal(hh, meal.id), meal);
  await redis.sadd(key.meals(hh), meal.id);
  if (meal.recipeId) {
    await redis.sadd(key.recipeMeals(hh, meal.recipeId), meal.id);
  }
  return meal;
}

export async function deleteCookedMeal(hh: string, id: string) {
  const meal = await getCookedMeal(hh, id);
  await redis.del(key.meal(hh, id));
  await redis.srem(key.meals(hh), id);
  if (meal?.recipeId) {
    await redis.srem(key.recipeMeals(hh, meal.recipeId), id);
  }
}

export async function listCookedMealsForRecipe(
  hh: string,
  recipeId: string
): Promise<CookedMeal[]> {
  const ids = await redis.smembers(key.recipeMeals(hh, recipeId));
  if (!ids.length) return [];
  const items = await getMany<CookedMeal>(ids.map((id) => key.meal(hh, id)));
  return items
    .filter((m): m is CookedMeal => !!m)
    .sort((a, b) => b.cookedAt - a.cookedAt);
}

// ============ CATALOG ============

export async function listCatalog(hh: string): Promise<CatalogItem[]> {
  const ids = await redis.smembers(key.catalog(hh));
  if (ids.length === 0) return [];
  const items = await getMany<CatalogItem>(ids.map((id) => key.catalogItem(hh, id)));
  return items
    .filter((c): c is CatalogItem => !!c)
    .sort((a, b) => a.name.localeCompare(b.name, "hu"));
}

export async function getCatalogItem(hh: string, id: string) {
  return redis.get<CatalogItem>(key.catalogItem(hh, id));
}

export async function getCatalogItemByBarcode(hh: string, barcode: string) {
  const id = await redis.get<string>(key.catalogBarcode(hh, barcode));
  if (!id) return null;
  return getCatalogItem(hh, id);
}

export async function saveCatalogItem(
  hh: string,
  input: Omit<CatalogItem, "id" | "createdAt" | "updatedAt"> & { id?: string }
): Promise<CatalogItem> {
  const now = Date.now();
  const id = input.id ?? newId();
  const existing = input.id ? await getCatalogItem(hh, input.id) : null;

  if (existing?.barcode && existing.barcode !== input.barcode) {
    await redis.del(key.catalogBarcode(hh, existing.barcode));
  }

  const item: CatalogItem = {
    id,
    name: input.name.trim(),
    category: input.category,
    defaultUnit: input.defaultUnit,
    defaultQty: input.defaultQty ?? null,
    barcode: input.barcode?.trim() || null,
    brand: input.brand?.trim() || null,
    kcal100: input.kcal100 ?? null,
    protein100: input.protein100 ?? null,
    fat100: input.fat100 ?? null,
    carbs100: input.carbs100 ?? null,
    imageUrl: input.imageUrl ?? null,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  await redis.set(key.catalogItem(hh, id), item);
  await redis.sadd(key.catalog(hh), id);
  if (item.barcode) {
    await redis.set(key.catalogBarcode(hh, item.barcode), id);
  }
  return item;
}

export async function deleteCatalogItem(hh: string, id: string) {
  const item = await getCatalogItem(hh, id);
  await redis.del(key.catalogItem(hh, id));
  await redis.srem(key.catalog(hh), id);
  if (item?.barcode) {
    await redis.del(key.catalogBarcode(hh, item.barcode));
  }
}

// ============ EXPENSE CATEGORIES ============

export async function listExpenseCategories(
  hh: string
): Promise<ExpenseCategory[]> {
  const ids = await redis.smembers(key.expenseCategories(hh));
  if (ids.length === 0) return [];
  const items = await getMany<ExpenseCategory>(ids.map((id) => key.expenseCategory(hh, id)));
  return items
    .filter((c): c is ExpenseCategory => !!c)
    .sort((a, b) => a.createdAt - b.createdAt);
}

export async function getExpenseCategory(hh: string, id: string) {
  return redis.get<ExpenseCategory>(key.expenseCategory(hh, id));
}

export async function createExpenseCategory(
  hh: string,
  input: Pick<ExpenseCategory, "name" | "color" | "icon">
): Promise<ExpenseCategory> {
  const cat: ExpenseCategory = {
    id: newId(),
    name: input.name.trim(),
    color: input.color,
    icon: input.icon,
    createdAt: Date.now(),
  };
  await redis.set(key.expenseCategory(hh, cat.id), cat);
  await redis.sadd(key.expenseCategories(hh), cat.id);
  return cat;
}

export async function updateExpenseCategory(
  hh: string,
  id: string,
  patch: Partial<Pick<ExpenseCategory, "name" | "color" | "icon">>
) {
  const cur = await getExpenseCategory(hh, id);
  if (!cur) return null;
  const next = { ...cur, ...patch };
  await redis.set(key.expenseCategory(hh, id), next);
  return next;
}

export async function deleteExpenseCategory(hh: string, id: string) {
  await redis.del(key.expenseCategory(hh, id));
  await redis.srem(key.expenseCategories(hh), id);
}

export async function ensureDefaultExpenseCategories(
  hh: string
): Promise<ExpenseCategory[]> {
  const existing = await listExpenseCategories(hh);
  if (existing.length > 0) return existing;
  for (const c of DEFAULT_EXPENSE_CATEGORIES) {
    await createExpenseCategory(hh, c);
  }
  return listExpenseCategories(hh);
}

// ============ INCOME CATEGORIES (bevétel-kategóriák) ============

export async function listIncomeCategories(
  hh: string
): Promise<IncomeCategory[]> {
  const ids = await redis.smembers(key.incomeCategories(hh));
  if (ids.length === 0) return [];
  const items = await getMany<IncomeCategory>(ids.map((id) => key.incomeCategory(hh, id)));
  return items
    .filter((c): c is IncomeCategory => !!c)
    .sort((a, b) => a.createdAt - b.createdAt);
}

export async function getIncomeCategory(hh: string, id: string) {
  return redis.get<IncomeCategory>(key.incomeCategory(hh, id));
}

export async function createIncomeCategory(
  hh: string,
  input: Pick<IncomeCategory, "name" | "color" | "icon">
): Promise<IncomeCategory> {
  const cat: IncomeCategory = {
    id: newId(),
    name: input.name.trim(),
    color: input.color,
    icon: input.icon,
    createdAt: Date.now(),
  };
  await redis.set(key.incomeCategory(hh, cat.id), cat);
  await redis.sadd(key.incomeCategories(hh), cat.id);
  return cat;
}

export async function updateIncomeCategory(
  hh: string,
  id: string,
  patch: Partial<Pick<IncomeCategory, "name" | "color" | "icon">>
) {
  const cur = await getIncomeCategory(hh, id);
  if (!cur) return null;
  const next = { ...cur, ...patch };
  await redis.set(key.incomeCategory(hh, id), next);
  return next;
}

export async function deleteIncomeCategory(hh: string, id: string) {
  await redis.del(key.incomeCategory(hh, id));
  await redis.srem(key.incomeCategories(hh), id);
}

export async function ensureDefaultIncomeCategories(
  hh: string
): Promise<IncomeCategory[]> {
  const existing = await listIncomeCategories(hh);
  if (existing.length > 0) return existing;
  for (const c of DEFAULT_INCOME_CATEGORIES) {
    await createIncomeCategory(hh, c);
  }
  return listIncomeCategories(hh);
}

// ============ MERCHANT → CATEGORY MEMORY ============

// ============ MERCHANTS (boltok / kinek) ============

export async function listMerchants(hh: string): Promise<Merchant[]> {
  const ids = await redis.smembers(key.merchants(hh));
  if (ids.length === 0) return [];
  const items = await getMany<Merchant>(ids.map((id) => key.merchant(hh, id)));
  return items
    .filter((m): m is Merchant => !!m)
    .sort((a, b) => a.name.localeCompare(b.name, "hu"));
}

export async function getMerchant(hh: string, id: string) {
  return redis.get<Merchant>(key.merchant(hh, id));
}

export async function createMerchant(
  hh: string,
  input: { name: string; categoryId: string | null }
): Promise<Merchant> {
  const m: Merchant = {
    id: newId(),
    name: input.name.trim(),
    categoryId: input.categoryId,
    createdAt: Date.now(),
  };
  await redis.set(key.merchant(hh, m.id), m);
  await redis.sadd(key.merchants(hh), m.id);
  return m;
}

export async function updateMerchant(
  hh: string,
  id: string,
  patch: Partial<Pick<Merchant, "name" | "categoryId">>
) {
  const cur = await getMerchant(hh, id);
  if (!cur) return null;
  const next: Merchant = {
    ...cur,
    ...patch,
    name: (patch.name ?? cur.name).trim(),
  };
  await redis.set(key.merchant(hh, id), next);
  return next;
}

export async function deleteMerchant(hh: string, id: string) {
  await redis.del(key.merchant(hh, id));
  await redis.srem(key.merchants(hh), id);
}

// Kiadás mentésekor: ha a bolt még nincs a listában, felvesszük; ha még nincs
// alap-kategóriája és most kaptunk egyet, beállítjuk (első hozzárendelés nyer).
export async function ensureMerchant(
  hh: string,
  name: string,
  categoryId: string | null
): Promise<void> {
  const s = slug(name);
  if (!s) return;
  const list = await listMerchants(hh);
  const found = list.find((m) => slug(m.name) === s);
  if (found) {
    if (!found.categoryId && categoryId) {
      await updateMerchant(hh, found.id, { categoryId });
    }
    return;
  }
  await createMerchant(hh, { name: name.trim(), categoryId });
}

// Egyszeri feltöltés a korábbi kiadásokból + a régi slug→kategória hash-ből.
// Idempotens: ha már van merchant-lista, nem csinál semmit (onnantól a saveExpense tartja karban).
export async function ensureMerchantsFromHistory(hh: string): Promise<void> {
  const existing = await redis.smembers(key.merchants(hh));
  if (existing.length > 0) return;
  const [expenses, oldMap] = await Promise.all([
    listExpenses(hh),
    redis.hgetall<Record<string, string>>(key.expenseMerchants(hh)),
  ]);
  const map = oldMap ?? {};
  const seen = new Map<string, { name: string; categoryId: string | null }>();
  for (const e of expenses) {
    const s = slug(e.merchant);
    if (!s || seen.has(s)) continue; // listExpenses csökkenő spentAt → legfrissebb név nyer
    seen.set(s, {
      name: e.merchant.trim(),
      categoryId: map[s] ?? e.categoryId ?? null,
    });
  }
  for (const v of seen.values()) {
    await createMerchant(hh, { name: v.name, categoryId: v.categoryId });
  }
}

// A form/táblázat auto-kitöltéséhez: slug(bolt) → categoryId, a szerkeszthető listából.
export async function getMerchantMap(
  hh: string
): Promise<Record<string, string>> {
  const list = await listMerchants(hh);
  const map: Record<string, string> = {};
  for (const m of list) {
    if (m.categoryId) map[slug(m.name)] = m.categoryId;
  }
  return map;
}

// Projekt-javaslat tanulás a korábbi kiadásokból: ha egy kategóriához (ill.
// megnevezéshez) ugyanaz a projekt legalább PROJECT_SUGGEST_MIN-szer volt
// rendelve, azt ajánljuk fel következő felvitelkor.
const PROJECT_SUGGEST_MIN = 3;

export function projectSuggestionsFrom(expenses: Expense[]): {
  byCategory: Record<string, string>;
  byMerchant: Record<string, string>;
} {
  const catCount: Record<string, Record<string, number>> = {};
  const merCount: Record<string, Record<string, number>> = {};
  for (const e of expenses) {
    if (e.kind === "income" || !e.projectId) continue;
    if (e.categoryId) {
      (catCount[e.categoryId] ??= {})[e.projectId] =
        (catCount[e.categoryId][e.projectId] ?? 0) + 1;
    }
    if (e.merchant) {
      const s = slug(e.merchant);
      (merCount[s] ??= {})[e.projectId] =
        (merCount[s][e.projectId] ?? 0) + 1;
    }
  }
  const pickTop = (counts: Record<string, Record<string, number>>) => {
    const out: Record<string, string> = {};
    for (const key of Object.keys(counts)) {
      let bestProj = "";
      let bestN = 0;
      for (const [proj, n] of Object.entries(counts[key])) {
        if (n > bestN) {
          bestN = n;
          bestProj = proj;
        }
      }
      if (bestN >= PROJECT_SUGGEST_MIN) out[key] = bestProj;
    }
    return out;
  };
  return { byCategory: pickTop(catCount), byMerchant: pickTop(merCount) };
}

export async function getProjectSuggestionMaps(hh: string) {
  return projectSuggestionsFrom(await listExpenses(hh));
}

// ============ PAYMENT METHODS ============

// A kezdő egyenleg / bevétel-jelölő később került a modellbe.
function normalizePaymentMethod(p: PaymentMethod): PaymentMethod {
  return {
    ...p,
    openingBalance: p.openingBalance ?? 0,
    openingAt: p.openingAt ?? null,
    forIncome: p.forIncome ?? false,
  };
}

export async function listPaymentMethods(
  hh: string
): Promise<PaymentMethod[]> {
  const ids = await redis.smembers(key.paymentMethods(hh));
  if (ids.length === 0) return [];
  const items = await getMany<PaymentMethod>(ids.map((id) => key.paymentMethod(hh, id)));
  return items
    .filter((p): p is PaymentMethod => !!p)
    .map(normalizePaymentMethod)
    .sort((a, b) => a.createdAt - b.createdAt);
}

export async function getPaymentMethod(hh: string, id: string) {
  const p = await redis.get<PaymentMethod>(key.paymentMethod(hh, id));
  return p ? normalizePaymentMethod(p) : null;
}

export async function createPaymentMethod(
  hh: string,
  input: Pick<PaymentMethod, "name" | "kind" | "color" | "last4"> &
    Partial<Pick<PaymentMethod, "openingBalance" | "openingAt" | "forIncome">>
): Promise<PaymentMethod> {
  const pm: PaymentMethod = {
    id: newId(),
    name: input.name.trim(),
    kind: input.kind,
    color: input.color,
    last4: input.last4?.trim() || null,
    openingBalance: input.openingBalance ?? 0,
    openingAt: input.openingAt ?? null,
    forIncome: input.forIncome ?? false,
    createdAt: Date.now(),
  };
  await redis.set(key.paymentMethod(hh, pm.id), pm);
  await redis.sadd(key.paymentMethods(hh), pm.id);
  return pm;
}

export async function updatePaymentMethod(
  hh: string,
  id: string,
  patch: Partial<
    Pick<
      PaymentMethod,
      "name" | "kind" | "color" | "last4" | "openingBalance" | "openingAt" | "forIncome"
    >
  >
) {
  const cur = await getPaymentMethod(hh, id);
  if (!cur) return null;
  const next = { ...cur, ...patch };
  await redis.set(key.paymentMethod(hh, id), next);
  return next;
}

export async function deletePaymentMethod(hh: string, id: string) {
  await redis.del(key.paymentMethod(hh, id));
  await redis.srem(key.paymentMethods(hh), id);
}

export async function ensureDefaultPaymentMethods(
  hh: string
): Promise<PaymentMethod[]> {
  const existing = await listPaymentMethods(hh);
  if (existing.length > 0) return existing;
  for (const p of DEFAULT_PAYMENT_METHODS) {
    await createPaymentMethod(hh, p);
  }
  return listPaymentMethods(hh);
}

// Story 10.11 – a költség-oldalak alapérték-ellenőrzése egy körben: a halmazok méretét
// párhuzamosan kérjük le (1 hálózati kör), és csak a hiányzót töltjük fel. Korábban oldalanként
// 3–4 ensure* futott egymás után, mindegyik smembers + mget → 6–8 soros Redis-kör minden betöltéskor.
export async function ensureCostDefaults(
  hh: string,
  opts: { expense?: boolean; income?: boolean; payment?: boolean; merchants?: boolean } = {}
): Promise<void> {
  const { expense = true, income = true, payment = false, merchants = false } = opts;
  const [e, i, p, m] = await Promise.all([
    expense ? redis.scard(key.expenseCategories(hh)) : 1,
    income ? redis.scard(key.incomeCategories(hh)) : 1,
    payment ? redis.scard(key.paymentMethods(hh)) : 1,
    merchants ? redis.scard(key.merchants(hh)) : 1,
  ]);
  await Promise.all([
    e ? null : ensureDefaultExpenseCategories(hh),
    i ? null : ensureDefaultIncomeCategories(hh),
    p ? null : ensureDefaultPaymentMethods(hh),
    m ? null : ensureMerchantsFromHistory(hh),
  ]);
}

// ============ KÖLTSÉGKEZELŐ BEVEZETŐ (varázsló állapota) ============

export async function getCostSetup(hh: string): Promise<CostSetup> {
  const s = await redis.get<CostSetup>(key.costSetup(hh));
  return s ? { ...EMPTY_COST_SETUP, ...s } : { ...EMPTY_COST_SETUP };
}

export async function setCostSetup(hh: string, patch: Partial<CostSetup>) {
  const cur = await getCostSetup(hh);
  const next: CostSetup = { ...cur, ...patch };
  await redis.set(key.costSetup(hh), next);
  return next;
}

// ============ PERSONS (ki költötte) ============

export async function listPersons(hh: string): Promise<Person[]> {
  const ids = await redis.smembers(key.persons(hh));
  if (ids.length === 0) return [];
  const items = await getMany<Person>(ids.map((id) => key.person(hh, id)));
  return items
    .filter((p): p is Person => !!p)
    .sort((a, b) => a.createdAt - b.createdAt);
}

export async function getPerson(hh: string, id: string) {
  return redis.get<Person>(key.person(hh, id));
}

export async function createPerson(
  hh: string,
  input: Pick<Person, "name" | "color">
): Promise<Person> {
  const p: Person = {
    id: newId(),
    name: input.name.trim(),
    color: input.color,
    createdAt: Date.now(),
  };
  await redis.set(key.person(hh, p.id), p);
  await redis.sadd(key.persons(hh), p.id);
  return p;
}

export async function updatePerson(
  hh: string,
  id: string,
  patch: Partial<Pick<Person, "name" | "color">>
) {
  const cur = await getPerson(hh, id);
  if (!cur) return null;
  const next = { ...cur, ...patch };
  await redis.set(key.person(hh, id), next);
  return next;
}

export async function deletePerson(hh: string, id: string) {
  await redis.del(key.person(hh, id));
  await redis.srem(key.persons(hh), id);
}

// ============ PROJECTS (kiadás + teendő projektek) ============

export async function listProjects(hh: string): Promise<Project[]> {
  const ids = await redis.smembers(key.projects(hh));
  if (ids.length === 0) return [];
  const items = await getMany<Project>(ids.map((id) => key.project(hh, id)));
  return items
    .filter((p): p is Project => !!p)
    .map((p) => ({ ...p, goalId: p.goalId ?? null, scope: p.scope ?? "expense" }))
    .sort((a, b) => a.createdAt - b.createdAt);
}

// Csak azok a projektek, amik a Költségek modulban is megjelenhetnek.
export async function listExpenseProjects(hh: string): Promise<Project[]> {
  return (await listProjects(hh)).filter((p) => p.scope !== "task");
}

// Csak azok a projektek, amik a Teendők modulban is megjelenhetnek.
export async function listTaskProjects(hh: string): Promise<Project[]> {
  return (await listProjects(hh)).filter((p) => p.scope !== "expense");
}

export async function getProject(hh: string, id: string) {
  const p = await redis.get<Project>(key.project(hh, id));
  if (!p) return null;
  return { ...p, goalId: p.goalId ?? null, scope: p.scope ?? "expense" };
}

export async function createProject(
  hh: string,
  input: Pick<Project, "name" | "color"> & {
    goalId?: string | null;
    scope?: Project["scope"];
  }
): Promise<Project> {
  const p: Project = {
    id: newId(),
    name: input.name.trim(),
    color: input.color,
    goalId: input.goalId ?? null,
    scope: input.scope ?? "expense",
    createdAt: Date.now(),
  };
  await redis.set(key.project(hh, p.id), p);
  await redis.sadd(key.projects(hh), p.id);
  return p;
}

export async function updateProject(
  hh: string,
  id: string,
  patch: Partial<Pick<Project, "name" | "color" | "scope">> & {
    goalId?: string | null;
  }
) {
  const cur = await getProject(hh, id);
  if (!cur) return null;
  const next = { ...cur, ...patch };
  await redis.set(key.project(hh, id), next);
  return next;
}

// Ha egy csak-Költségek projektet a Teendőknél választanak (pl. „Autó"),
// a hatóköre automatikusan „Mindkettő" lesz — így ott is megmarad a listában.
export async function ensureTaskProject(hh: string, id: string) {
  const p = await getProject(hh, id);
  if (!p) return null;
  if (p.scope === "expense") return updateProject(hh, id, { scope: "both" });
  return p;
}

export async function deleteProject(hh: string, id: string) {
  await redis.del(key.project(hh, id));
  await redis.srem(key.projects(hh), id);
}

// ============ GOALS (célok) ============

export async function listGoals(hh: string): Promise<Goal[]> {
  const ids = await redis.smembers(key.goals(hh));
  if (ids.length === 0) return [];
  const items = await getMany<Goal>(ids.map((id) => key.goal(hh, id)));
  return items
    .filter((g): g is Goal => !!g)
    .sort((a, b) => a.createdAt - b.createdAt);
}

export async function getGoal(hh: string, id: string) {
  return redis.get<Goal>(key.goal(hh, id));
}

export async function createGoal(
  hh: string,
  input: Pick<Goal, "name" | "color">
): Promise<Goal> {
  const g: Goal = {
    id: newId(),
    name: input.name.trim(),
    color: input.color,
    createdAt: Date.now(),
  };
  await redis.set(key.goal(hh, g.id), g);
  await redis.sadd(key.goals(hh), g.id);
  return g;
}

export async function updateGoal(
  hh: string,
  id: string,
  patch: Partial<Pick<Goal, "name" | "color">>
) {
  const cur = await getGoal(hh, id);
  if (!cur) return null;
  const next = { ...cur, ...patch };
  await redis.set(key.goal(hh, id), next);
  return next;
}

export async function deleteGoal(hh: string, id: string) {
  await redis.del(key.goal(hh, id));
  await redis.srem(key.goals(hh), id);
  // A projektek megmaradnak, csak a cél-hozzárendelésük ürül.
  const projects = await listProjects(hh);
  await Promise.all(
    projects
      .filter((p) => p.goalId === id)
      .map((p) => updateProject(hh, p.id, { goalId: null }))
  );
}

// ============ CSOPORTOK (kiadás + bevétel együtt) ============

export async function listGroups(hh: string): Promise<ExpenseGroup[]> {
  const ids = await redis.smembers(key.groups(hh));
  if (ids.length === 0) return [];
  const items = await getMany<ExpenseGroup>(ids.map((id) => key.group(hh, id)));
  return items
    .filter((g): g is ExpenseGroup => !!g)
    .sort((a, b) => a.createdAt - b.createdAt);
}

export async function getGroup(hh: string, id: string) {
  return redis.get<ExpenseGroup>(key.group(hh, id));
}

export async function createGroup(
  hh: string,
  input: Pick<ExpenseGroup, "name" | "color">
): Promise<ExpenseGroup> {
  const g: ExpenseGroup = {
    id: newId(),
    name: input.name.trim(),
    color: input.color,
    createdAt: Date.now(),
  };
  await redis.set(key.group(hh, g.id), g);
  await redis.sadd(key.groups(hh), g.id);
  return g;
}

export async function updateGroup(
  hh: string,
  id: string,
  patch: Partial<Pick<ExpenseGroup, "name" | "color">>
) {
  const cur = await getGroup(hh, id);
  if (!cur) return null;
  const next = { ...cur, ...patch };
  await redis.set(key.group(hh, id), next);
  return next;
}

export async function deleteGroup(hh: string, id: string) {
  await redis.del(key.group(hh, id));
  await redis.srem(key.groups(hh), id);
}

// ============ EXPENSES ============

// ============ KÖLTSÉG-INDEXEK (hónap + felülvizsgálat) ============

// A hónap-kulcs a HELYI idő szerinti év-hónap (a UI is így csoportosít).
export function expenseYm(spentAt: number): string {
  const d = new Date(spentAt);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

// Az utolsó `months` hónap kulcsai, a mostanitól visszafelé (pl. 2026-08 …).
export function recentYms(months: number, from = new Date()): string[] {
  const out: string[] = [];
  for (let i = 0; i < Math.max(1, months); i += 1) {
    const d = new Date(from.getFullYear(), from.getMonth() - i, 1);
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  }
  return out;
}

// Két időpont közti összes hónap-kulcs (a számla-egyenlegnél kell: a kezdő
// egyenleg dátumától mindent be kell olvasni, különben hibás a szaldó).
export function ymsBetween(fromMs: number, toMs = Date.now()): string[] {
  const from = new Date(fromMs);
  const to = new Date(toMs);
  const out: string[] = [];
  let y = from.getFullYear();
  let m = from.getMonth();
  const lastY = to.getFullYear();
  const lastM = to.getMonth();
  let guard = 0;
  while ((y < lastY || (y === lastY && m <= lastM)) && guard < 600) {
    out.push(`${y}-${String(m + 1).padStart(2, "0")}`);
    m += 1;
    if (m > 11) {
      m = 0;
      y += 1;
    }
    guard += 1;
  }
  return out;
}

// Egy tétel indexeinek naprakészen tartása (mentésnél/törlésnél hívjuk).
async function indexExpense(hh: string, e: Expense, prev: Expense | null) {
  const ym = expenseYm(e.spentAt);
  const prevYm = prev ? expenseYm(prev.spentAt) : null;
  if (prevYm && prevYm !== ym) {
    await redis.srem(key.expensesByMonth(hh, prevYm), e.id);
  }
  await redis.sadd(key.expensesByMonth(hh, ym), e.id);
  if (e.review) await redis.sadd(key.expensesReview(hh), e.id);
  else if (!prev || prev.review) await redis.srem(key.expensesReview(hh), e.id);
  if (prev?.groupId && prev.groupId !== e.groupId) {
    await redis.srem(key.expensesByGroup(hh, prev.groupId), e.id);
  }
  if (e.groupId) await redis.sadd(key.expensesByGroup(hh, e.groupId), e.id);
}

async function unindexExpense(hh: string, e: Expense) {
  await redis.srem(key.expensesByMonth(hh, expenseYm(e.spentAt)), e.id);
  await redis.srem(key.expensesReview(hh), e.id);
  if (e.groupId) await redis.srem(key.expensesByGroup(hh, e.groupId), e.id);
}

// Egyszeri visszamenőleges index-építés a meglévő tételekből (idempotens:
// egy flag-kulcs jelzi, hogy megvan). Csak ez olvassa be a teljes előzményt.
export async function ensureExpenseIndex(hh: string) {
  if (await redis.get<string>(key.expenseIndexBuilt(hh))) return;
  const all = await listExpenses(hh);
  const byMonth = new Map<string, string[]>();
  const byGroup = new Map<string, string[]>();
  const review: string[] = [];
  for (const e of all) {
    const ym = expenseYm(e.spentAt);
    const arr = byMonth.get(ym) ?? [];
    arr.push(e.id);
    byMonth.set(ym, arr);
    if (e.review) review.push(e.id);
    if (e.groupId) {
      const g = byGroup.get(e.groupId) ?? [];
      g.push(e.id);
      byGroup.set(e.groupId, g);
    }
  }
  for (const [ym, ids] of byMonth) {
    if (ids.length) await redis.sadd(key.expensesByMonth(hh, ym), ids[0], ...ids.slice(1));
  }
  for (const [gid, ids] of byGroup) {
    if (ids.length) {
      await redis.sadd(key.expensesByGroup(hh, gid), ids[0], ...ids.slice(1));
    }
  }
  if (review.length) {
    await redis.sadd(key.expensesReview(hh), review[0], ...review.slice(1));
  }
  await redis.set(key.expenseIndexBuilt(hh), "1");
}

function normalizeExpense(e: Expense): Expense {
  return {
    ...e,
    kind: e.kind ?? "expense",
    nature: e.nature ?? "avg",
    review: e.review ?? false,
    planned: e.planned ?? false,
    tax: e.tax ?? false,
    groupId: e.groupId ?? null,
  };
}

// Adott hónapok tételei: a hónap-halmazokat EGY pipeline-ban kérdezzük, a
// tételeket egy MGET-tel hozzuk. Így a kérésszám a hónapok számától függ,
// nem a teljes előzmény méretétől.
export async function listExpensesInMonths(
  hh: string,
  yms: string[]
): Promise<Expense[]> {
  await ensureExpenseIndex(hh);
  const months = [...new Set(yms)];
  if (months.length === 0) return [];
  const pipe = redis.pipeline();
  for (const ym of months) pipe.smembers(key.expensesByMonth(hh, ym));
  const res = (await pipe.exec()) as unknown as string[][];
  const ids = [...new Set(res.flat().filter(Boolean))];
  if (ids.length === 0) return [];
  const items = await getMany<Expense>(ids.map((id) => key.expense(hh, id)));
  return items.map(normalizeExpense).sort((a, b) => b.spentAt - a.spentAt);
}

// Az utolsó N hónap tételei (a dashboardok ezt használják).
export async function listExpensesRecent(hh: string, months = 13) {
  return listExpensesInMonths(hh, recentYms(months));
}

// Egy vagy több csoport tételei (a Csoportok oldal ezt kéri) — index-halmazokból.
export async function listExpensesByGroups(
  hh: string,
  groupIds: string[]
): Promise<Expense[]> {
  await ensureExpenseIndex(hh);
  const ids2 = [...new Set(groupIds)].filter(Boolean);
  if (ids2.length === 0) return [];
  const pipe = redis.pipeline();
  for (const g of ids2) pipe.smembers(key.expensesByGroup(hh, g));
  const res = (await pipe.exec()) as unknown as string[][];
  const ids = [...new Set(res.flat().filter(Boolean))];
  if (ids.length === 0) return [];
  const items = await getMany<Expense>(ids.map((id) => key.expense(hh, id)));
  return items.map(normalizeExpense).sort((a, b) => b.spentAt - a.spentAt);
}

// Csak a felülvizsgálandó tételek (a Teendők lista ezt kéri).
export async function listExpensesForReview(hh: string): Promise<Expense[]> {
  await ensureExpenseIndex(hh);
  const ids = await redis.smembers(key.expensesReview(hh));
  if (ids.length === 0) return [];
  const items = await getMany<Expense>(ids.map((id) => key.expense(hh, id)));
  return items
    .map(normalizeExpense)
    .filter((e) => e.review)
    .sort((a, b) => b.spentAt - a.spentAt);
}

// Darabszám a halmaz méretéből — nem kell hozzá egyetlen rekordot sem olvasni.
export async function countExpenses(hh: string): Promise<number> {
  return (await redis.scard(key.expenses(hh))) ?? 0;
}

export async function countRecipes(hh: string): Promise<number> {
  return (await redis.scard(key.recipes(hh))) ?? 0;
}

export async function countJournalEntries(hh: string): Promise<number> {
  return (await redis.scard(key.journalEntries(hh))) ?? 0;
}

export async function listExpenses(hh: string): Promise<Expense[]> {
  const ids = await redis.smembers(key.expenses(hh));
  if (ids.length === 0) return [];
  const items = await getMany<Expense>(ids.map((id) => key.expense(hh, id)));
  return items
    .filter((e): e is Expense => !!e)
    .map((e) => ({
      ...e,
      // Régi rekordokban nincs kind/nature/review/groupId → alapértelmezés.
      kind: e.kind ?? "expense",
      nature: e.nature ?? "avg",
      review: e.review ?? false,
      planned: e.planned ?? false,
      tax: e.tax ?? false,
      groupId: e.groupId ?? null,
    }))
    .sort((a, b) => b.spentAt - a.spentAt || b.createdAt - a.createdAt);
}

export async function getExpense(hh: string, id: string) {
  const e = await redis.get<Expense>(key.expense(hh, id));
  if (!e) return null;
  return {
    ...e,
    kind: e.kind ?? "expense",
    nature: e.nature ?? "avg",
    review: e.review ?? false,
    planned: e.planned ?? false,
    tax: e.tax ?? false,
    groupId: e.groupId ?? null,
  };
}

// Story 11.1 – deviza-tétel: az amount a tétel napi MNB középárfolyamán számolt Ft.
// Ha a meglévő tétel pénzneme, összege és napja nem változott, a korábbi árfolyam marad.
async function resolveFx(
  input: { amount: number; currency?: Currency | null; originalAmount?: number | null; spentAt: number },
  existing: Expense | null
): Promise<{ amount: number; currency?: Currency; originalAmount?: number; fxRate?: number }> {
  const cur = input.currency ?? "HUF";
  if (cur === "HUF" || input.originalAmount == null || !(input.originalAmount > 0)) {
    return { amount: input.amount };
  }
  let rate: number | null = null;
  if (
    existing?.currency === cur &&
    existing.fxRate &&
    ymdOf(existing.spentAt) === ymdOf(input.spentAt)
  ) {
    rate = existing.fxRate;
  } else {
    rate = await getRateFor(cur, input.spentAt);
  }
  if (!rate) throw new Error(`Nincs ${cur} árfolyam erre a napra: ${ymdOf(input.spentAt)}`);
  return {
    amount: Math.round(input.originalAmount * rate),
    currency: cur,
    originalAmount: input.originalAmount,
    fxRate: rate,
  };
}

export async function saveExpense(
  hh: string,
  input: Omit<
    Expense,
    "id" | "createdAt" | "kind" | "nature" | "review" | "planned" | "tax" | "groupId"
  > & {
    id?: string;
    kind?: ExpenseKind;
    nature?: ExpenseNature;
    review?: boolean;
    planned?: boolean;
    tax?: boolean;
    groupId?: string | null;
  }
): Promise<Expense> {
  const id = input.id ?? newId();
  const existing = input.id ? await getExpense(hh, input.id) : null;
  const kind: ExpenseKind = input.kind ?? existing?.kind ?? "expense";
  const fx = await resolveFx(input, existing);
  const e: Expense = {
    id,
    kind,
    amount: fx.amount,
    ...(fx.currency ? { currency: fx.currency, originalAmount: fx.originalAmount, fxRate: fx.fxRate } : {}),
    merchant: input.merchant.trim(),
    categoryId: input.categoryId,
    paymentMethodId: input.paymentMethodId ?? null,
    personId: input.personId ?? null,
    projectId: input.projectId ?? null,
    groupId: input.groupId ?? existing?.groupId ?? null,
    nature: input.nature ?? existing?.nature ?? "avg",
    review: input.review ?? existing?.review ?? false,
    planned: input.planned ?? existing?.planned ?? false,
    tax: input.tax ?? existing?.tax ?? false,
    note: input.note.trim(),
    spentAt: input.spentAt,
    createdAt: existing?.createdAt ?? Date.now(),
  };
  await redis.set(key.expense(hh, id), e);
  await redis.sadd(key.expenses(hh), id);
  await indexExpense(hh, e, existing);
  // Csak kiadásnál tanulunk boltot/kategóriát (a bevétel forrása ne kerüljön a bolt-listába).
  if (e.kind === "expense" && e.merchant) {
    await ensureMerchant(hh, e.merchant, e.categoryId);
  }
  return e;
}

export async function deleteExpense(hh: string, id: string) {
  const e = await getExpense(hh, id);
  if (e) await unindexExpense(hh, e);
  await redis.del(key.expense(hh, id));
  await redis.srem(key.expenses(hh), id);
}

// Gyors felülvizsgálat-jelölés váltása (Teendők oldalról).
export async function setExpenseReview(hh: string, id: string, review: boolean) {
  const e = await getExpense(hh, id);
  if (!e) return null;
  const next: Expense = { ...e, review };
  await redis.set(key.expense(hh, id), next);
  // A felülvizsgálat-index kövesse a jelölést.
  if (review) await redis.sadd(key.expensesReview(hh), id);
  else await redis.srem(key.expensesReview(hh), id);
  return next;
}

// ============ ISMÉTLŐDŐ KÖLTSÉGEK (recurring) ============

export async function listRecurrings(hh: string): Promise<RecurringExpense[]> {
  const ids = await redis.smembers(key.recurrings(hh));
  if (ids.length === 0) return [];
  const items = await getMany<RecurringExpense>(ids.map((id) => key.recurring(hh, id)));
  return items
    .filter((r): r is RecurringExpense => !!r)
    .map((r) => ({
      ...r,
      kind: r.kind ?? "expense",
      nature: r.nature ?? "avg",
      groupId: r.groupId ?? null,
    }))
    .sort((a, b) => a.dayOfMonth - b.dayOfMonth || a.createdAt - b.createdAt);
}

export async function getRecurring(hh: string, id: string) {
  const r = await redis.get<RecurringExpense>(key.recurring(hh, id));
  if (!r) return null;
  return { ...r, kind: r.kind ?? "expense", nature: r.nature ?? "avg", groupId: r.groupId ?? null };
}

export async function createRecurring(
  hh: string,
  input: Omit<
    RecurringExpense,
    "id" | "createdAt" | "kind" | "nature" | "groupId"
  > & {
    kind?: ExpenseKind;
    nature?: ExpenseNature;
    groupId?: string | null;
  }
): Promise<RecurringExpense> {
  const kind: ExpenseKind = input.kind ?? "expense";
  const r: RecurringExpense = {
    id: newId(),
    kind,
    amount: input.amount,
    merchant: input.merchant.trim(),
    categoryId: input.categoryId,
    paymentMethodId: input.paymentMethodId ?? null,
    personId: input.personId ?? null,
    projectId: input.projectId ?? null,
    groupId: input.groupId ?? null,
    nature: input.nature ?? "avg",
    note: input.note.trim(),
    ...(input.currency && input.currency !== "HUF" && input.originalAmount
      ? { currency: input.currency, originalAmount: input.originalAmount }
      : {}),
    dayOfMonth: Math.min(31, Math.max(1, Math.round(input.dayOfMonth) || 1)),
    active: input.active,
    lastRunPeriod: input.lastRunPeriod,
    createdAt: Date.now(),
  };
  await redis.set(key.recurring(hh, r.id), r);
  await redis.sadd(key.recurrings(hh), r.id);
  if (kind === "expense" && r.merchant) {
    await ensureMerchant(hh, r.merchant, r.categoryId);
  }
  return r;
}

export async function updateRecurring(
  hh: string,
  id: string,
  patch: Partial<Omit<RecurringExpense, "id" | "createdAt">>
) {
  const cur = await getRecurring(hh, id);
  if (!cur) return null;
  const next: RecurringExpense = { ...cur, ...patch };
  if (patch.dayOfMonth !== undefined) {
    next.dayOfMonth = Math.min(31, Math.max(1, Math.round(patch.dayOfMonth) || 1));
  }
  if (patch.merchant !== undefined) next.merchant = patch.merchant.trim();
  await redis.set(key.recurring(hh, id), next);
  return next;
}

export async function deleteRecurring(hh: string, id: string) {
  await redis.del(key.recurring(hh, id));
  await redis.srem(key.recurrings(hh), id);
}

function periodStr(y: number, mIndex0: number): string {
  return `${y}-${String(mIndex0 + 1).padStart(2, "0")}`;
}

// Lejárt ismétlődő szabályokból legenerálja a hiányzó havi tételeket (a kihagyott
// hónapokat is bepótolja). Idempotens: lastRunPeriod jelzi, meddig futott.
export async function runDueRecurring(hh: string): Promise<number> {
  const rules = await listRecurrings(hh);
  if (rules.length === 0) return 0;
  const now = new Date();
  const nowMs = now.getTime();
  const curY = now.getFullYear();
  const curM = now.getMonth(); // 0-alapú
  let created = 0;

  for (const rule of rules) {
    if (!rule.active) continue;

    // Kezdő hónap: a lastRunPeriod utáni hónap, vagy a létrehozás hónapja.
    let y: number;
    let m: number;
    if (rule.lastRunPeriod) {
      const [ly, lm] = rule.lastRunPeriod.split("-").map(Number); // lm 1-alapú
      if (lm >= 12) {
        y = ly + 1;
        m = 0;
      } else {
        y = ly;
        m = lm; // 1-alapú lm → következő hónap 0-alapú indexe
      }
    } else {
      const c = new Date(rule.createdAt);
      y = c.getFullYear();
      m = c.getMonth();
    }

    let last = rule.lastRunPeriod;
    while (y < curY || (y === curY && m <= curM)) {
      const daysInMonth = new Date(y, m + 1, 0).getDate();
      const day = Math.min(rule.dayOfMonth, daysInMonth);
      const due = new Date(y, m, day, 12, 0, 0);
      if (due.getTime() > nowMs) break; // jövőbeli esedékesség → itt megállunk

      // Párhuzamos oldalbetöltés (két tab, két családtag) ne generálja kétszer ugyanazt a hónapot:
      // a periódust előbb atomikusan lefoglaljuk, és csak a nyertes hozza létre a tételt.
      const period = periodStr(y, m);
      const claimed = await redis.set(`recurring-run:${hh}:${rule.id}:${period}`, 1, { nx: true, ex: 60 * 60 * 24 * 400 });
      if (claimed === null) {
        last = period;
        if (m >= 11) {
          m = 0;
          y += 1;
        } else {
          m += 1;
        }
        continue;
      }

      await saveExpense(hh, {
        kind: rule.kind ?? "expense",
        amount: rule.amount,
        currency: rule.currency,
        originalAmount: rule.originalAmount,
        merchant: rule.merchant,
        categoryId: rule.categoryId,
        paymentMethodId: rule.paymentMethodId,
        personId: rule.personId,
        projectId: rule.projectId,
        groupId: rule.groupId ?? null,
        nature: rule.nature ?? "avg",
        note: rule.note,
        spentAt: due.getTime(),
      });
      created++;
      last = periodStr(y, m);

      if (m >= 11) {
        m = 0;
        y += 1;
      } else {
        m += 1;
      }
    }

    if (last && last !== rule.lastRunPeriod) {
      await updateRecurring(hh, rule.id, { lastRunPeriod: last });
    }
  }

  return created;
}

// ============ SAVED ITEMS (Bakancslista) ============

export async function listSavedItems(hh: string): Promise<SavedItem[]> {
  const ids = await redis.smembers(key.savedItems(hh));
  if (ids.length === 0) return [];
  const items = await getMany<SavedItem>(ids.map((id) => key.savedItem(hh, id)));
  return items
    .filter((s): s is SavedItem => !!s)
    .map((s) => ({ ...s, ownerId: s.ownerId ?? null }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getSavedItem(hh: string, id: string) {
  const item = await redis.get<SavedItem>(key.savedItem(hh, id));
  return item ? { ...item, ownerId: item.ownerId ?? null } : item;
}

// ---- Bakancslista-típusok (bővíthető, saját ikonnal/színnel) ----

export async function listSavedTypes(hh: string): Promise<SavedType[]> {
  const ids = await redis.smembers(key.savedTypes(hh));
  if (ids.length === 0) return [];
  const items = await getMany<SavedType>(ids.map((id) => key.savedType(hh, id)));
  return items
    .filter((t): t is SavedType => !!t)
    .sort((a, b) => a.createdAt - b.createdAt);
}

// Beépített típusok seedelése (egyszeri, idempotens). A beépített id-k a régi
// SavedKind értékek, így a meglévő tételek illeszkednek.
export async function ensureDefaultSavedTypes(hh: string): Promise<SavedType[]> {
  const existing = await listSavedTypes(hh);
  if (existing.length > 0) return existing;
  const base = Date.now();
  await Promise.all(
    DEFAULT_SAVED_TYPES.map((t, i) => {
      const type: SavedType = { ...t, createdAt: base + i };
      return Promise.all([
        redis.set(key.savedType(hh, type.id), type),
        redis.sadd(key.savedTypes(hh), type.id),
      ]);
    })
  );
  return listSavedTypes(hh);
}

export async function createSavedType(
  hh: string,
  input: { name: string; icon: string; color: string }
): Promise<SavedType> {
  const type: SavedType = {
    id: newId(),
    name: input.name.trim() || "Új típus",
    icon: input.icon || "bookmark",
    color: input.color || "zinc",
    createdAt: Date.now(),
  };
  await redis.set(key.savedType(hh, type.id), type);
  await redis.sadd(key.savedTypes(hh), type.id);
  return type;
}

export async function getSavedType(hh: string, id: string) {
  return redis.get<SavedType>(key.savedType(hh, id));
}

export async function updateSavedType(
  hh: string,
  id: string,
  patch: Partial<Pick<SavedType, "name" | "color" | "icon">>
) {
  const cur = await getSavedType(hh, id);
  if (!cur) return null;
  const next = { ...cur, ...patch };
  await redis.set(key.savedType(hh, id), next);
  return next;
}

export async function deleteSavedType(hh: string, id: string) {
  await redis.del(key.savedType(hh, id));
  await redis.srem(key.savedTypes(hh), id);
}

// ---- Meglepetés (rejtett tételek egy háztartás-tag elől) ----

export async function listHouseholdMembers(
  hh: string
): Promise<{ id: string; name: string }[]> {
  const ids = await redis.smembers(key.householdMembers(hh));
  if (ids.length === 0) return [];
  const users = await getMany<User>(ids.map((id) => key.user(id)));
  return users
    .filter((u): u is User => !!u)
    .map((u) => ({ id: u.id, name: u.name }));
}

export async function hasSurprisePassword(hh: string): Promise<boolean> {
  return Boolean(await redis.get<string>(key.surprisePassword(hh)));
}

export async function setSurprisePassword(hh: string, plain: string) {
  const pw = plain.trim();
  if (!pw) {
    await redis.del(key.surprisePassword(hh));
    return;
  }
  await redis.set(key.surprisePassword(hh), await bcrypt.hash(pw, 10));
}

export async function verifySurprisePassword(
  hh: string,
  plain: string
): Promise<boolean> {
  const hash = await redis.get<string>(key.surprisePassword(hh));
  if (!hash) return false;
  return bcrypt.compare(plain, hash);
}

// Több tétel egyszerre elrejtése/láthatóvá tétele egy tag elől (userId | null).
export async function setSurpriseForItems(
  hh: string,
  ids: string[],
  userId: string | null
) {
  const now = Date.now();
  for (const id of ids) {
    const item = await getSavedItem(hh, id);
    if (!item) continue;
    await redis.set(key.savedItem(hh, id), {
      ...item,
      surpriseFor: userId,
      updatedAt: now,
    });
  }
}

export async function saveSavedItem(hh: string, item: SavedItem) {
  await redis.set(key.savedItem(hh, item.id), item);
  await redis.sadd(key.savedItems(hh), item.id);
  return item;
}

export async function deleteSavedItem(hh: string, id: string) {
  const item = await getSavedItem(hh, id);
  if (item) {
    await Promise.all(
      item.files.map((f) => redis.del(key.savedFile(hh, id, f.id)))
    );
  }
  await redis.del(key.savedItem(hh, id));
  await redis.srem(key.savedItems(hh), id);
}

// Bakancslista fájl-blobok (PDF / hang / kép) külön kulcson, hogy a lista könnyű maradjon.
export async function getSavedFile(hh: string, itemId: string, fileId: string) {
  return redis.get<string>(key.savedFile(hh, itemId, fileId));
}

export async function setSavedFile(
  hh: string,
  itemId: string,
  fileId: string,
  dataUrl: string
) {
  await redis.set(key.savedFile(hh, itemId, fileId), dataUrl);
}

export async function deleteSavedFile(
  hh: string,
  itemId: string,
  fileId: string
) {
  await redis.del(key.savedFile(hh, itemId, fileId));
}

// ============ UTAZÁSOK (Trips) ============

export async function listTrips(hh: string): Promise<Trip[]> {
  const ids = await redis.smembers(key.trips(hh));
  if (ids.length === 0) return [];
  const items = await getMany<Trip>(ids.map((id) => key.trip(hh, id)));
  return items
    .filter((t): t is Trip => !!t)
    .sort((a, b) => b.year - a.year || b.createdAt - a.createdAt);
}

export async function getTrip(hh: string, id: string) {
  return redis.get<Trip>(key.trip(hh, id));
}

export async function saveTrip(
  hh: string,
  input: Omit<Trip, "id" | "createdAt" | "updatedAt" | "days"> & {
    id?: string;
    days?: TripDay[];
  }
): Promise<Trip> {
  const now = Date.now();
  const id = input.id ?? newId();
  const existing = input.id ? await getTrip(hh, input.id) : null;
  const trip: Trip = {
    id,
    name: input.name.trim() || "Utazás",
    year: input.year,
    destination: input.destination ?? "",
    startDate: input.startDate ?? "",
    endDate: input.endDate ?? "",
    note: input.note ?? "",
    planNote: input.planNote ?? existing?.planNote ?? "",
    imageUrl: input.imageUrl ?? null,
    days: input.days ?? existing?.days ?? [],
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  await redis.set(key.trip(hh, id), trip);
  await redis.sadd(key.trips(hh), id);
  return trip;
}

// Csak a nap-terv (+ a terv alatti jegyzet) frissítése (a tervezőből).
export async function saveTripDays(
  hh: string,
  id: string,
  days: TripDay[],
  planNote?: string
) {
  const trip = await getTrip(hh, id);
  if (!trip) return null;
  const next: Trip = {
    ...trip,
    days,
    planNote: planNote ?? trip.planNote ?? "",
    // A tervező jegyzete átvette a régi sima jegyzetet (a szerkesztő előtöltötte).
    note: planNote !== undefined ? "" : trip.note,
    updatedAt: Date.now(),
  };
  await redis.set(key.trip(hh, id), next);
  return next;
}

export async function deleteTrip(hh: string, id: string) {
  await redis.del(key.trip(hh, id));
  await redis.srem(key.trips(hh), id);
}

// ============ TEENDŐK (Tasks) ============

// Régi rekordok: nincs listId/status — a `done` flagből származtatjuk.
function normalizeTask(t: Task): Task {
  const status: TaskStatus = t.status ?? (t.done ? "done" : "todo");
  return {
    ...t,
    projectId: t.projectId ?? null,
    listId: t.listId ?? null,
    status,
    tags: t.tags ?? [],
    repeat: t.repeat ?? null,
    cost: typeof t.cost === "number" ? t.cost : null,
    // Idő csak dátummal együtt értelmes.
    dueTime: t.dueDate ? t.dueTime ?? null : null,
    // Régi rekord: a létrehozás ideje adja a sorrendet (így az új tételek
    // hátra kerülnek, a kézi rendezés pedig kis számokat oszt ki).
    position: t.position ?? t.createdAt,
    activity: t.activity ?? [],
  };
}

export async function listTasks(hh: string): Promise<Task[]> {
  const ids = await redis.smembers(key.tasks(hh));
  if (ids.length === 0) return [];
  const items = await getMany<Task>(ids.map((id) => key.task(hh, id)));
  return items
    .filter((t): t is Task => !!t)
    .map(normalizeTask);
}

export async function getTask(hh: string, id: string) {
  const t = await redis.get<Task>(key.task(hh, id));
  return t ? normalizeTask(t) : null;
}

export async function saveTask(hh: string, task: Task) {
  await redis.set(key.task(hh, task.id), task);
  await redis.sadd(key.tasks(hh), task.id);
  return task;
}

export async function deleteTask(hh: string, id: string) {
  const task = await getTask(hh, id);
  if (task) {
    await Promise.all(
      task.files.map((f) => redis.del(key.taskFile(hh, id, f.id)))
    );
  }
  await redis.del(key.task(hh, id));
  await redis.srem(key.tasks(hh), id);
}

// Teendő fájl-blobok (kép/PDF/egyéb) külön kulcson, hogy a lista könnyű maradjon.
export async function getTaskFile(hh: string, taskId: string, fileId: string) {
  return redis.get<string>(key.taskFile(hh, taskId, fileId));
}

export async function setTaskFile(
  hh: string,
  taskId: string,
  fileId: string,
  dataUrl: string
) {
  await redis.set(key.taskFile(hh, taskId, fileId), dataUrl);
}

export async function deleteTaskFile(
  hh: string,
  taskId: string,
  fileId: string
) {
  await redis.del(key.taskFile(hh, taskId, fileId));
}

// ============ TEENDŐ-CÍMKÉK ============

// A teendőkön és listákon használt címkék egy készletben (kis/nagybetű-
// érzéketlen kulccsal, de a legelőször látott írásmóddal jelenítve).
export async function listTaskTags(
  hh: string
): Promise<{ name: string; taskCount: number; listCount: number }[]> {
  const [tasks, lists] = await Promise.all([listTasks(hh), listTaskLists(hh)]);
  const map = new Map<string, { name: string; taskCount: number; listCount: number }>();
  const touch = (raw: string, kind: "task" | "list") => {
    const k = raw.trim().toLowerCase();
    if (!k) return;
    const cur = map.get(k) ?? { name: raw.trim(), taskCount: 0, listCount: 0 };
    if (kind === "task") cur.taskCount += 1;
    else cur.listCount += 1;
    map.set(k, cur);
  };
  tasks.forEach((t) => t.tags.forEach((x) => touch(x, "task")));
  lists.forEach((l) => l.tags.forEach((x) => touch(x, "list")));
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, "hu"));
}

// Címke átnevezése (vagy összevonása egy létezővel) minden teendőn és listán.
export async function renameTaskTag(hh: string, from: string, to: string) {
  const fromKey = from.trim().toLowerCase();
  const target = to.trim();
  if (!fromKey || !target) return;
  const [tasks, lists] = await Promise.all([listTasks(hh), listTaskLists(hh)]);
  const swap = (tags: string[]) => {
    const out: string[] = [];
    for (const t of tags) {
      const v = t.trim().toLowerCase() === fromKey ? target : t;
      if (!out.some((x) => x.toLowerCase() === v.toLowerCase())) out.push(v);
    }
    return out;
  };
  const now = Date.now();
  await Promise.all([
    ...tasks
      .filter((t) => t.tags.some((x) => x.trim().toLowerCase() === fromKey))
      .map((t) => saveTask(hh, { ...t, tags: swap(t.tags), updatedAt: now })),
    ...lists
      .filter((l) => l.tags.some((x) => x.trim().toLowerCase() === fromKey))
      .map((l) => updateTaskList(hh, l.id, { tags: swap(l.tags) })),
  ]);
}

// Címke eltávolítása mindenhonnan (a teendők/listák megmaradnak).
export async function deleteTaskTag(hh: string, tag: string) {
  const k = tag.trim().toLowerCase();
  if (!k) return;
  const [tasks, lists] = await Promise.all([listTasks(hh), listTaskLists(hh)]);
  const strip = (tags: string[]) => tags.filter((x) => x.trim().toLowerCase() !== k);
  const now = Date.now();
  await Promise.all([
    ...tasks
      .filter((t) => t.tags.some((x) => x.trim().toLowerCase() === k))
      .map((t) => saveTask(hh, { ...t, tags: strip(t.tags), updatedAt: now })),
    ...lists
      .filter((l) => l.tags.some((x) => x.trim().toLowerCase() === k))
      .map((l) => updateTaskList(hh, l.id, { tags: strip(l.tags) })),
  ]);
}

// ============ TEENDŐ-LISTÁK (TaskList) ============

function normalizeTaskList(l: TaskList): TaskList {
  return {
    ...l,
    description: l.description ?? "",
    color: l.color || "sky",
    projectId: l.projectId ?? null,
    tripId: l.tripId ?? null,
    tags: l.tags ?? [],
    inheritTags: l.inheritTags ?? false,
  };
}

export async function listTaskLists(hh: string): Promise<TaskList[]> {
  const ids = await redis.smembers(key.taskLists(hh));
  if (ids.length === 0) return [];
  const items = await getMany<TaskList>(ids.map((id) => key.taskList(hh, id)));
  return items
    .filter((l): l is TaskList => !!l)
    .map(normalizeTaskList)
    .sort((a, b) => a.createdAt - b.createdAt);
}

export async function getTaskList(hh: string, id: string) {
  const l = await redis.get<TaskList>(key.taskList(hh, id));
  return l ? normalizeTaskList(l) : null;
}

export async function createTaskList(
  hh: string,
  input: Pick<TaskList, "name"> & Partial<Omit<TaskList, "id" | "createdAt" | "updatedAt">>
): Promise<TaskList> {
  const now = Date.now();
  const l: TaskList = {
    id: newId(),
    name: input.name.trim(),
    description: input.description?.trim() ?? "",
    color: input.color || "sky",
    projectId: input.projectId ?? null,
    tripId: input.tripId ?? null,
    tags: input.tags ?? [],
    inheritTags: input.inheritTags ?? false,
    createdAt: now,
    updatedAt: now,
  };
  await redis.set(key.taskList(hh, l.id), l);
  await redis.sadd(key.taskLists(hh), l.id);
  return l;
}

export async function updateTaskList(
  hh: string,
  id: string,
  patch: Partial<
    Pick<
      TaskList,
      "name" | "description" | "color" | "projectId" | "tripId" | "tags" | "inheritTags"
    >
  >
) {
  const cur = await getTaskList(hh, id);
  if (!cur) return null;
  const next: TaskList = { ...cur, ...patch, updatedAt: Date.now() };
  await redis.set(key.taskList(hh, id), next);
  return next;
}

// Lista törlése: a teendők vagy velük együtt törlődnek, vagy csak leválnak róla.
export async function deleteTaskList(
  hh: string,
  id: string,
  opts: { withTasks?: boolean } = {}
) {
  const tasks = (await listTasks(hh)).filter((t) => t.listId === id);
  if (opts.withTasks) {
    await Promise.all(tasks.map((t) => deleteTask(hh, t.id)));
  } else {
    await Promise.all(
      tasks.map((t) => saveTask(hh, { ...t, listId: null, updatedAt: Date.now() }))
    );
  }
  await redis.del(key.taskList(hh, id));
  await redis.srem(key.taskLists(hh), id);
}

// ============ JEGYZETEK (Notes) ============

// Régi/hiányos rekordok normalizálása (a modul később kapott mezőket).
function normalizeNote(n: Note): Note {
  return {
    ...n,
    tags: n.tags ?? [],
    color: n.color || "amber",
    pinned: n.pinned ?? false,
    reminderAt: n.reminderAt ?? null,
    reminderDone: n.reminderDone ?? false,
    ownerId: n.ownerId ?? null,
    surpriseFor: n.surpriseFor ?? null,
  };
}

export async function listNotes(hh: string): Promise<Note[]> {
  const ids = await redis.smembers(key.notes(hh));
  if (ids.length === 0) return [];
  const items = await getMany<Note>(ids.map((id) => key.note(hh, id)));
  return items
    .filter((n): n is Note => !!n)
    .map(normalizeNote)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getNote(hh: string, id: string): Promise<Note | null> {
  const n = await redis.get<Note>(key.note(hh, id));
  return n ? normalizeNote(n) : null;
}

export async function saveNote(hh: string, note: Note) {
  await redis.set(key.note(hh, note.id), note);
  await redis.sadd(key.notes(hh), note.id);
  return note;
}

export async function deleteNote(hh: string, id: string) {
  await redis.del(key.note(hh, id));
  await redis.srem(key.notes(hh), id);
}

// ============ NAPLÓ (Journal) ============

export async function listJournalEntries(hh: string): Promise<JournalEntry[]> {
  const ids = await redis.smembers(key.journalEntries(hh));
  if (ids.length === 0) return [];
  const items = await getMany<JournalEntry>(ids.map((id) => key.journalEntry(hh, id)));
  return items
    .filter((e): e is JournalEntry => !!e)
    .sort((a, b) =>
      a.date === b.date ? b.createdAt - a.createdAt : b.date.localeCompare(a.date)
    );
}

export async function getJournalEntry(hh: string, id: string) {
  return redis.get<JournalEntry>(key.journalEntry(hh, id));
}

export async function saveJournalEntry(hh: string, entry: JournalEntry) {
  await redis.set(key.journalEntry(hh, entry.id), entry);
  await redis.sadd(key.journalEntries(hh), entry.id);
}

export async function deleteJournalEntry(hh: string, id: string) {
  const entry = await getJournalEntry(hh, id);
  if (entry) {
    await Promise.all(
      entry.files.map((f) => deleteJournalFile(hh, id, f.id))
    );
  }
  await redis.del(key.journalEntry(hh, id));
  await redis.srem(key.journalEntries(hh), id);
}

// Napló fájl-blobok (videó/hang/egyéb) külön kulcson — csak akkor kerül ide
// blob, ha nincs R2 konfigurálva (különben a fájl közvetlenül R2-be megy).
export async function getJournalFile(
  hh: string,
  entryId: string,
  fileId: string
) {
  return redis.get<string>(key.journalFile(hh, entryId, fileId));
}

export async function setJournalFile(
  hh: string,
  entryId: string,
  fileId: string,
  dataUrl: string
) {
  await redis.set(key.journalFile(hh, entryId, fileId), dataUrl);
}

export async function deleteJournalFile(
  hh: string,
  entryId: string,
  fileId: string
) {
  await redis.del(key.journalFile(hh, entryId, fileId));
}

// Bejövő fotó/fájl a form-ból: dataUrl csak új feltöltésnél van; meglévő,
// megtartott fájloknál csak a metaadat (+ esetleges korábbi url) érkezik.
export type JournalIncomingFile = {
  id: string;
  name: string;
  mime: string;
  size: number;
  dataUrl?: string;
  url?: string | null;
};

// Közös mentési logika a Napló saját form-ja ÉS a Bakancslista "megcsináltuk"
// popup között: a fotókat offloadImage-en engedi (R2 vagy inline fallback),
// a fájlokat R2-be tölti ha van konfig, különben blobként külön kulcs alá
// menti (mint a bakancslista/teendő fájlok). `existing` megadásával a
// szerkesztésnél már nem használt fájl-blobok kitakarítódnak.
export async function saveJournalEntryWithFiles(
  hh: string,
  entry: Omit<JournalEntry, "photos" | "files">,
  input: { photos: string[]; files: JournalIncomingFile[] },
  existing?: JournalEntry | null
): Promise<JournalEntry> {
  const photos: string[] = [];
  for (const p of input.photos) {
    const url = await offloadImage(p, `naplo/${hh}`);
    if (url) photos.push(url);
  }

  const files: JournalFile[] = [];
  for (const f of input.files) {
    if (f.dataUrl) {
      if (isR2Configured()) {
        const url = await uploadDataUrl(f.dataUrl, `naplo/${hh}`);
        if (url) {
          files.push({ id: f.id, name: f.name, mime: f.mime, size: f.size, url });
          continue;
        }
      }
      await setJournalFile(hh, entry.id, f.id, f.dataUrl);
      files.push({ id: f.id, name: f.name, mime: f.mime, size: f.size, url: null });
    } else {
      files.push({
        id: f.id,
        name: f.name,
        mime: f.mime,
        size: f.size,
        url: f.url ?? null,
      });
    }
  }

  if (existing) {
    const keptIds = new Set(files.map((f) => f.id));
    for (const old of existing.files) {
      if (!keptIds.has(old.id) && !old.url) {
        await deleteJournalFile(hh, entry.id, old.id);
      }
    }
  }

  const full: JournalEntry = { ...entry, photos, files };
  await saveJournalEntry(hh, full);
  return full;
}
