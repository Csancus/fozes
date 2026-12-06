import type { Currency } from "./currency";
export type User = {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  householdId: string;
  createdAt: number;
  /** Jelszócserénél / háztartásból eltávolításnál nő → a régi sessionök érvénytelenek. */
  sessionVersion?: number;
};

export type Household = {
  id: string;
  name: string;
  ownerId: string;
  createdAt: number;
};

export type LocationKind = "fridge" | "freezer" | "pantry" | "custom";

export type Location = {
  id: string;
  name: string;
  kind: LocationKind;
  createdAt: number;
};

export type Unit =
  | "db"
  | "g"
  | "dkg"
  | "kg"
  | "ml"
  | "dl"
  | "l"
  | "csomag"
  | "csipet"
  | "ek"
  | "kk";

export type Ingredient = {
  name: string;
  qty: number;
  unit: Unit;
};

export type RecipeCategory = "leves" | "foetel" | "sutemeny";

export const RECIPE_CATEGORIES: RecipeCategory[] = [
  "leves",
  "foetel",
  "sutemeny",
];

export const RECIPE_CATEGORY_LABEL: Record<RecipeCategory, string> = {
  leves: "Leves",
  foetel: "Főétel",
  sutemeny: "Sütemény",
};

export type Event = {
  id: string;
  name: string;
  archived: boolean;
  createdAt: number;
};

export type RecipeCost = "cheap" | "average" | "expensive";
export type RecipeDifficulty = "easy" | "medium" | "hard";

export type Recipe = {
  id: string;
  name: string;
  servings: number;
  category?: RecipeCategory | null;
  eventId?: string | null;
  caloriesPerServing?: number | null;
  proteinPerServing?: number | null;
  imageUrl?: string | null;
  ingredients: Ingredient[];
  instructions: string;
  tags: string[];
  cost?: RecipeCost | null;
  difficulty?: RecipeDifficulty | null;
  archivedAt: number | null;
  createdAt: number;
  updatedAt: number;
};

export type PantryItem = {
  id: string;
  name: string;
  qty: number;
  unit: Unit;
  locationId: string;
  expiresAt: number | null;
  boughtAt: number;
  price: number | null;
  note: string;
};

export type ShoppingListItem = {
  name: string;
  qty: number;
  unit: Unit;
  have: number;
  need: number;
  checked: boolean;
};

export type ShoppingList = {
  id: string;
  name: string;
  recipeIds: string[];
  items: ShoppingListItem[];
  createdAt: number;
  completedAt: number | null;
};

export type PurchaseLine = {
  name: string;
  qty: number;
  unit: Unit;
  unitPrice: number;
  total: number;
  addToPantry: boolean;
  locationId: string | null;
  expiresAt: number | null;
};

export type Purchase = {
  id: string;
  store: string;
  purchasedAt: number;
  total: number;
  source: "text" | "pdf" | "photo" | "manual";
  raw: string;
  lines: PurchaseLine[];
  createdAt: number;
};

export type CatalogCategory =
  | "zoldseg"
  | "gyumolcs"
  | "hus"
  | "hal"
  | "tejtermek"
  | "tojas"
  | "pekaru"
  | "teszta"
  | "huvelyes"
  | "gabona"
  | "olaj"
  | "fuszer"
  | "konzerv"
  | "melyhutott"
  | "ital"
  | "edesseg"
  | "kave_tea"
  | "egyeb";

export const CATALOG_CATEGORIES: CatalogCategory[] = [
  "zoldseg",
  "gyumolcs",
  "hus",
  "hal",
  "tejtermek",
  "tojas",
  "pekaru",
  "teszta",
  "huvelyes",
  "gabona",
  "olaj",
  "fuszer",
  "konzerv",
  "melyhutott",
  "ital",
  "edesseg",
  "kave_tea",
  "egyeb",
];

export const CATALOG_CATEGORY_LABEL: Record<CatalogCategory, string> = {
  zoldseg: "Zöldség",
  gyumolcs: "Gyümölcs",
  hus: "Hús",
  hal: "Hal",
  tejtermek: "Tejtermék",
  tojas: "Tojás",
  pekaru: "Pékáru",
  teszta: "Tésztaféle",
  huvelyes: "Hüvelyes",
  gabona: "Gabona / Liszt",
  olaj: "Olaj / Zsír",
  fuszer: "Fűszer",
  konzerv: "Konzerv",
  melyhutott: "Mélyhűtött",
  ital: "Ital",
  edesseg: "Édesség",
  kave_tea: "Kávé / Tea",
  egyeb: "Egyéb",
};

export type CatalogItem = {
  id: string;
  name: string;
  category: CatalogCategory;
  defaultUnit: Unit;
  defaultQty?: number | null;
  barcode?: string | null;
  brand?: string | null;
  kcal100?: number | null;
  protein100?: number | null;
  fat100?: number | null;
  carbs100?: number | null;
  imageUrl?: string | null;
  createdAt: number;
  updatedAt: number;
};

export type CookedMeal = {
  id: string;
  recipeId: string | null;
  recipeName: string;
  photo: string | null;          // base64 data URL (client-compressed)
  cookedAt: number;              // ms since epoch
  rating: number;                // 1..5
  notes: string;
  ingredientCost: number | null; // Ft, or null if unknown
  createdAt: number;
};

// ============ KÖLTSÉGEK (Expenses) ============

export type ExpenseCategory = {
  id: string;
  name: string;
  color: string; // token: emerald|orange|sky|indigo|rose|violet|pink|cyan|amber|zinc
  icon: string;  // icon key mapped in the UI
  createdAt: number;
};

export const DEFAULT_EXPENSE_CATEGORIES: Omit<
  ExpenseCategory,
  "id" | "createdAt"
>[] = [
  { name: "Élelmiszer", color: "emerald", icon: "basket" },
  { name: "Étterem / Kávé", color: "orange", icon: "utensils" },
  { name: "Közlekedés", color: "sky", icon: "car" },
  { name: "Lakhatás / Rezsi", color: "indigo", icon: "home" },
  { name: "Egészség", color: "rose", icon: "heart" },
  { name: "Szórakozás", color: "violet", icon: "ticket" },
  { name: "Ruházat", color: "pink", icon: "shirt" },
  { name: "Előfizetés", color: "cyan", icon: "repeat" },
  { name: "Egyéb", color: "zinc", icon: "tag" },
];

export type PaymentKind = "card" | "transfer" | "cash";

export const PAYMENT_KIND_LABEL: Record<PaymentKind, string> = {
  card: "Bankkártya",
  transfer: "Utalás",
  cash: "Készpénz",
};

export type PaymentMethod = {
  id: string;
  name: string;
  kind: PaymentKind;
  color: string;          // szín token (expense-visuals)
  last4: string | null;   // kártya utolsó 4 számjegye (opcionális)
  openingBalance: number; // kezdő egyenleg (0 = nem adta meg / nem követi)
  openingAt: number | null; // mikortól él a kezdő egyenleg (ez előtti tételek nem számítanak)
  forIncome: boolean;     // ide szokott bevétel érkezni (a bevétel-űrlap ezt ajánlja)
  createdAt: number;
};

export const DEFAULT_PAYMENT_METHODS: Omit<
  PaymentMethod,
  "id" | "createdAt"
>[] = [
  {
    name: "Utalás",
    kind: "transfer",
    color: "sky",
    last4: null,
    openingBalance: 0,
    openingAt: null,
    forIncome: false,
  },
  {
    name: "Készpénz",
    kind: "cash",
    color: "emerald",
    last4: null,
    openingBalance: 0,
    openingAt: null,
    forIncome: false,
  },
];

// A költségkezelő bevezető varázslójának állapota (háztartásonként egy).
export type CostSetup = {
  done: boolean;
  skipped: boolean;       // „kihagyom, csak rögzítek” — nem kérdezzük újra
  usesBalances: boolean;  // adott-e meg kezdő egyenleget (egyenleg-kártyák)
  completedAt: number | null;
};

export const EMPTY_COST_SETUP: CostSetup = {
  done: false,
  skipped: false,
  usesBalances: false,
  completedAt: null,
};

// Ki költötte (pl. Anikó, Csanád)
export type Person = {
  id: string;
  name: string;
  color: string; // szín token (expense-visuals)
  createdAt: number;
};

// Hol jelenjen meg a projekt: csak Költségeknél, csak Teendőknél, vagy mindkét helyen.
export type ProjectScope = "expense" | "task" | "both";

export const PROJECT_SCOPE_LABEL: Record<ProjectScope, string> = {
  expense: "Csak Költségek",
  task: "Csak Teendők",
  both: "Mindkettő",
};

// Projekt, amihez költségeket és/vagy teendőket rendelünk (pl. Autóvásárlás, Olaszország-út)
export type Project = {
  id: string;
  name: string;
  color: string; // szín token (expense-visuals)
  goalId: string | null; // opcionális szülő Cél
  scope: ProjectScope; // hol jelenjen meg (Költségek / Teendők / mindkettő)
  createdAt: number;
};

// Cél: nagyobb életcél, amihez projektek tartozhatnak (pl. Vagyonépítés, Egészség)
export type Goal = {
  id: string;
  name: string;
  color: string; // szín token (expense-visuals)
  createdAt: number;
};

// Csoport: kiadás ÉS bevétel is bekerülhet, együtt nézve (kioltják-e egymást).
export type ExpenseGroup = {
  id: string;
  name: string;
  color: string; // szín token (expense-visuals)
  createdAt: number;
};

// Bolt / kinek (pl. Lidl, Shell, Spotify) — kezelt lista, megjegyzi az alap-kategóriát.
// A dropdown ebből épül, és Beállításokban szerkeszthető.
export type Merchant = {
  id: string;
  name: string;
  categoryId: string | null; // alapértelmezett kategória, amit kiválasztáskor auto-kitölt
  createdAt: number;
};

// Kiadás vagy bevétel — közös tétel-modell egy kapcsolóval.
export type ExpenseKind = "expense" | "income";
// Egy kiadás jellege: havi átlagos (rendszeres) vagy eseti projekt (nagy egyszeri).
export type ExpenseNature = "avg" | "project";

export const EXPENSE_NATURE_LABEL: Record<ExpenseNature, string> = {
  avg: "Havi átlagos",
  project: "Eseti projekt",
};

// Bevétel-kategória (pl. Fizetés, Bónusz) — külön a kiadás-kategóriáktól.
export type IncomeCategory = {
  id: string;
  name: string;
  color: string;
  icon: string;
  createdAt: number;
};

export const DEFAULT_INCOME_CATEGORIES: Omit<
  IncomeCategory,
  "id" | "createdAt"
>[] = [
  { name: "Fizetés", color: "emerald", icon: "savings" },
  { name: "Bónusz / Prémium", color: "amber", icon: "gift" },
  { name: "Vállalkozás", color: "indigo", icon: "tool" },
  { name: "Ajándék", color: "pink", icon: "gift" },
  { name: "Kamat / Hozam", color: "cyan", icon: "savings" },
  { name: "Egyéb", color: "zinc", icon: "tag" },
];

// Ismétlődő (havi) tétel-szabály. A hónap megadott napján automatikusan
// létrejön belőle egy valódi Expense (megnyitáskori pótlással, cron nélkül).
export type RecurringExpense = {
  id: string;
  kind: ExpenseKind;
  amount: number;
  merchant: string;
  categoryId: string | null;
  paymentMethodId: string | null;
  personId: string | null;
  projectId: string | null;
  groupId: string | null;
  nature: ExpenseNature;
  note: string;
  currency?: Currency;            // Story 11.1 – deviza-szabály (hiányzik = HUF)
  originalAmount?: number;        // devizában; az amount generáláskor számolódik
  dayOfMonth: number; // 1–31, generáláskor a hónap hosszához igazítva
  active: boolean;
  lastRunPeriod: string | null; // "yyyy-mm" — utoljára legenerált hónap
  createdAt: number;
};

export type Expense = {
  id: string;
  kind: ExpenseKind;              // kiadás vagy bevétel
  amount: number;                 // Ft (mindig pozitív, az irányt a kind adja) — devizánál átszámolt
  currency?: Currency;            // Story 11.1 – eredeti pénznem (hiányzik = HUF)
  originalAmount?: number;        // eredeti összeg a pénznemben (pl. 300 CZK)
  fxRate?: number;                // 1 egység ára Ft-ban a tétel napján (MNB középárfolyam)
  merchant: string;               // kiadásnál bolt/kinek, bevételnél forrás
  categoryId: string | null;      // ExpenseCategory.id (kiadás) v. IncomeCategory.id (bevétel)
  paymentMethodId: string | null; // PaymentMethod.id
  personId: string | null;        // Person.id — ki költötte / kinek jött
  projectId: string | null;       // Project.id — melyik projekthez
  groupId: string | null;         // ExpenseGroup.id — csoport (kiadás+bevétel együtt)
  nature: ExpenseNature;          // havi átlagos / eseti projekt (kiadásnál értelmezett)
  review: boolean;                // felülvizsgálat: ellenőrizni kell → Teendők
  planned: boolean;               // jövőbeni terv (még nem valós tétel)
  tax: boolean;                   // adó tétel (a „Bevétel − adók" számításhoz)
  note: string;
  spentAt: number;                // ms since epoch (day granularity)
  createdAt: number;
};

// ============ BAKANCSLISTA (Saved items) ============

export type SavedKind =
  | "etterem"
  | "utazas"
  | "helyszin"
  | "konyv"
  | "cikk"
  | "video"
  | "film"
  | "egyeb";

export const SAVED_KINDS: SavedKind[] = [
  "etterem",
  "utazas",
  "helyszin",
  "konyv",
  "cikk",
  "video",
  "film",
  "egyeb",
];

export const SAVED_KIND_LABEL: Record<SavedKind, string> = {
  etterem: "Étterem",
  utazas: "Utazás",
  helyszin: "Helyszín",
  konyv: "Könyv",
  cikk: "Cikk",
  video: "Videó",
  film: "Film / sorozat",
  egyeb: "Egyéb",
};

// Bakancslista-típus (kezelt, bővíthető lista). A beépített típusok id-je a régi
// SavedKind érték, így a meglévő tételek kind mezője változtatás nélkül illeszkedik.
export type SavedType = {
  id: string;
  name: string;
  icon: string;  // kulcs a saved-visuals SAVED_ICONS-ban
  color: string; // szín token (expense-visuals CAT_COLORS)
  createdAt: number;
};

export const DEFAULT_SAVED_TYPES: Omit<SavedType, "createdAt">[] = [
  { id: "etterem", name: "Étterem", icon: "utensils", color: "orange" },
  { id: "utazas", name: "Utazás", icon: "plane", color: "sky" },
  { id: "helyszin", name: "Helyszín", icon: "pin", color: "emerald" },
  { id: "konyv", name: "Könyv", icon: "book", color: "amber" },
  { id: "cikk", name: "Cikk", icon: "news", color: "violet" },
  { id: "video", name: "Videó", icon: "play", color: "rose" },
  { id: "film", name: "Film / sorozat", icon: "film", color: "indigo" },
  { id: "egyeb", name: "Egyéb", icon: "bookmark", color: "zinc" },
];

export type SavedLink = { url: string; label: string };
export type SavedFileMeta = {
  id: string;
  name: string;
  mime: string;
  size: number; // bytes (approx, of the base64-decoded payload)
};

export type SavedItem = {
  id: string;
  title: string;
  kind: string; // SavedType id (beépített SavedKind vagy egyedi típus id-je)
  note: string;
  location: string;         // place / address / "hol" text
  imageUrl: string | null;  // small inline cover (client-compressed)
  links: SavedLink[];       // video / maps / article / any URL
  files: SavedFileMeta[];   // PDF / audio / any — blobs stored in separate keys
  tags: string[];
  done: boolean;            // visited / read / watched
  doneAt: number | null;
  journalEntryId: string | null; // a "megcsináltuk" popupból létrejött Napló-bejegyzés
  surpriseFor: string | null; // userId who must NOT see it (grey "Meglepetés" + password)
  ownerId: string | null;     // kinek a listája (userId); null = közös
  createdAt: number;
  updatedAt: number;
};

// ============ NAPLÓ (Journal) ============

// Egy csatolt fájl (videó/hang/egyéb) — url ha R2-be ment, különben a blob
// külön kulcs alatt van (journalFile), és url: null.
export type JournalFile = SavedFileMeta & { url: string | null };

export type JournalEntry = {
  id: string;
  date: string;                // "YYYY-MM-DD" — melyik naphoz tartozik
  title: string;                // alkalom neve
  body: string;                 // leírás / gondolat
  photos: string[];             // kép URL-ek (offloadImage-elve, mint a SavedItem.imageUrl)
  files: JournalFile[];         // videó / hangfelvétel / egyéb csatolmány
  transcript: string;           // hangfelvétel gépi (vagy kézzel javított) leirata
  savedItemId: string | null;   // ha Bakancslista-tételből jött, ide mutat vissza
  createdAt: number;
  updatedAt: number;
};

// ============ UTAZÁSOK (Trips) ============

// Egy sor a nap tervében (egy tevékenység / szakasz), a Google Sheets-minta oszlopai.
export type TripPlanItem = {
  id: string;
  start: string;         // indulás ideje, pl. "7:00"
  place: string;         // Város / Látnivaló
  type: string;          // Type: kocsi / Túra / Felvonó…
  travelTime: string;    // Travel time
  duration: string;      // Duration
  arrival: string;       // Arrival (érkezés)
  note: string;          // Note/Link szöveg
  link: string;          // opcionális URL (map/komoot/menetrend…)
  accommodation: string; // Szállás
  bikeDist: string;      // Biciki táv
  kayak: string;         // Kaják
  gear: string;          // Felszereltség
};

// Egy nap a tervben: fejléc (dátum + aggregált idők) + tételek.
export type TripDay = {
  id: string;
  date: string;        // dátum-címke, pl. "ápr. 30. Cs"
  title: string;       // nap címe, pl. "Budapest-Velika Planina"
  start: string;
  travelTime: string;
  duration: string;
  arrival: string;
  items: TripPlanItem[];
};

export type Trip = {
  id: string;
  name: string;         // pl. "Ausztria 2026"
  year: number;         // csoportosítás éve
  destination: string;  // úti cél (opcionális)
  startDate: string;    // kezdő dátum-címke (opcionális)
  endDate: string;      // záró dátum-címke (opcionális)
  note: string;
  planNote?: string;    // szabad jegyzet a terv alatt (sanitizált HTML)
  imageUrl: string | null;
  days: TripDay[];
  createdAt: number;
  updatedAt: number;
};

// A tervező oszlopai (fejléc-címkék + mezőnevek) — a UI ebből épül.
export const TRIP_PLAN_COLUMNS: { key: keyof TripPlanItem; label: string }[] = [
  { key: "start", label: "Start" },
  { key: "place", label: "Város / Látnivaló" },
  { key: "type", label: "Típus" },
  { key: "travelTime", label: "Menetidő" },
  { key: "duration", label: "Időtartam" },
  { key: "arrival", label: "Érkezés" },
  { key: "note", label: "Megjegyzés" },
  { key: "link", label: "Link" },
  { key: "accommodation", label: "Szállás" },
  { key: "bikeDist", label: "Bicikli táv" },
  { key: "kayak", label: "Kaják" },
  { key: "gear", label: "Felszereltség" },
];

// ============ TEENDŐK (Tasks) ============

export type Subtask = {
  id: string;
  title: string;
  done: boolean;
};

export type TaskFileMeta = {
  id: string;
  name: string;
  mime: string;
  size: number; // bytes (approx)
};

// ============ JEGYZETEK (Notes) ============

// Egy jegyzet: rich-text törzs (benne pipálható lista is), szín, címkék,
// opcionális emlékeztető, és a bakancslistáról ismert „Meglepetés" elrejtés.
export type Note = {
  id: string;
  title: string;
  body: string;                // rich-text HTML (sanitizeRichText-tel tisztítva)
  color: string;               // CAT_COLORS kulcs (expense-visuals)
  tags: string[];
  pinned: boolean;
  reminderAt: number | null;   // epoch ms (kliensen számolva a helyi időből)
  reminderDone: boolean;       // az emlékeztetőt elintézettnek jelöltük
  ownerId: string | null;      // kié a jegyzet; null = közös
  surpriseFor: string | null;  // userId, aki NEM láthatja (közös jelszóval oldható)
  createdAt: number;
  updatedAt: number;
};

// A teendő felelőse lehet konkrét háztartás-tag, „Közös" (mindenkié) —
// ez a sentinel érték az ownerId-ben —, vagy null = nincs felelős.
export const SHARED_OWNER = "__shared";

// Ismétlődő teendő: készre állításkor születik a következő előfordulás
// (nincs cron — a Vercel free tier miatt ez a mechanizmus).
export type TaskRepeatUnit = "day" | "week" | "month" | "year";

export type TaskRepeat = {
  unit: TaskRepeatUnit;
  every: number; // minden N. nap/hét/hónap/év
};

// Egy naplóbejegyzés a teendő életében (ki mit állított át, mikor).
export type TaskActivityKind =
  | "created"
  | "status"
  | "due"
  | "done"
  | "reopen"
  | "assign"
  | "list"
  | "edit"
  | "spawn";

export type TaskActivity = {
  id: string;
  at: number;
  by: string | null;      // userId
  byName: string;         // névpillanatkép (a tag később törölhető)
  kind: TaskActivityKind;
  from?: string | null;
  to?: string | null;
};

// Mennyi bejegyzést tartunk meg teendőnként (a rekord ne hízzon el).
export const TASK_ACTIVITY_MAX = 20;

// Opcionális állapot a teendőkön (a tábla/kanban nézet ebből épül).
export type TaskStatus = "todo" | "doing" | "blocked" | "done";

export const TASK_STATUSES: TaskStatus[] = ["todo", "doing", "blocked", "done"];

export const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  todo: "Teendő",
  doing: "Folyamatban",
  blocked: "Elakadt",
  done: "Kész",
};

// Teendő-lista: egy csomag összetartozó teendő (pl. „Csomagolás", „Intéznivalók").
// Köthető meglévő projekthez VAGY utazáshoz — vagy állhat önmagában is.
export type TaskList = {
  id: string;
  name: string;
  description: string;
  color: string;             // CAT_COLORS kulcs (expense-visuals)
  projectId: string | null;  // Project.id
  tripId: string | null;     // Trip.id
  tags: string[];            // a lista címkéi
  inheritTags: boolean;      // öröklődjenek-e a benne lévő teendőkre
  createdAt: number;
  updatedAt: number;
};

export type Task = {
  id: string;
  title: string;
  description: string;
  ownerId: string | null;   // kié a teendő (household user), vagy null = bárkié
  dueDate: string | null;    // YYYY-MM-DD, vagy null = nincs határidő
  dueTime: string | null;    // HH:MM, vagy null = egész napos (nincs pontos idő)
  projectId: string | null;  // opcionális projekt (Project.id)
  listId: string | null;     // opcionális teendő-lista (TaskList.id)
  status: TaskStatus;        // todo | doing | blocked | done (a done a `done` flaggel jár együtt)
  tags: string[];            // saját címkék (a lista címkéi ehhez jönnek hozzá, ha öröklődnek)
  repeat: TaskRepeat | null; // ismétlődés (készre állításkor generálja a következőt)
  cost: number | null;       // opcionális ár/költség Ft-ban (pl. vizsgadíj), null = nincs megadva
  position: number;          // kézi sorrend a kanban oszlopon belül (kisebb = előrébb)
  activity: TaskActivity[];  // előzmények, legújabb elöl (max TASK_ACTIVITY_MAX)
  imageUrl: string | null;   // R2/inline borítókép
  files: TaskFileMeta[];     // csatolt fájlok (blob külön kulcson)
  subtasks: Subtask[];       // pipálható alteendők
  done: boolean;
  doneAt: number | null;
  createdAt: number;
  updatedAt: number;
};
