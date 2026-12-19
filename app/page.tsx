"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowDownLeft, ArrowUpRight, Banknote, Building2, CalendarDays, Camera,
  ChevronDown, CircleDollarSign, CreditCard, LayoutDashboard, Plus, ReceiptText,
  Pencil, Search, Settings2, Smartphone, Store, UserRound, WalletCards, X
} from "lucide-react";
import type { AccountType, ExpenseCategory, LedgerTransaction, MoneyAccount, Partner, TransactionType, Vendor } from "@/lib/types";

type AuthUser = { id: string; name: string; email: string; role: "admin" | "partner"; partnerId: string };
type CloudUser = AuthUser;
type DashboardView = "overview" | "transactions" | "expenses" | "accounts";

const money = (value: number) => new Intl.NumberFormat("en-NP", { style: "currency", currency: "NPR", maximumFractionDigits: 0 }).format(value);
const today = () => new Date().toISOString().slice(0, 10);
const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const expenseCategoryOf = (transaction: LedgerTransaction): ExpenseCategory => transaction.expenseCategory || "purchase";
const expenseCategoryLabel = (category: ExpenseCategory) => category === "purchase" ? "Purchase / Stock" : category === "investment" ? "Investment / Asset" : "Personal expense";
const palette = ["#4d6b52", "#a96f40", "#52627c", "#765b82", "#4f7b78"];
const toPartners = (users: CloudUser[]): Partner[] => users.map((user, index) => ({
  id: user.partnerId,
  name: user.name,
  initials: user.name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase(),
  color: palette[index % palette.length],
}));

const transactionLabel: Record<TransactionType, string> = {
  collection: "Collection",
  expense: "Expense",
  capital: "Capital added",
  transfer: "Transfer",
  vendor_payment: "Vendor payment",
};

const iconFor = (type: TransactionType) => {
  if (type === "collection") return <ArrowDownLeft size={18} />;
  if (type === "expense") return <ArrowUpRight size={18} />;
  if (type === "capital") return <CircleDollarSign size={18} />;
  return <CreditCard size={18} />;
};

export default function Dashboard() {
  const [accounts, setAccounts] = useState<MoneyAccount[]>([]);
  const [transactions, setTransactions] = useState<LedgerTransaction[]>([]);
  const [partnerList, setPartnerList] = useState<Partner[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [activePartner, setActivePartner] = useState("");
  const [modal, setModal] = useState<TransactionType | "account" | "partners" | "vendor" | null>(null);
  const [editingTransaction, setEditingTransaction] = useState<LedgerTransaction | null>(null);
  const [selectedVendorId, setSelectedVendorId] = useState("");
  const [view, setView] = useState<DashboardView>("overview");
  const [expenseFilter, setExpenseFilter] = useState<"all" | ExpenseCategory>("all");
  const [search, setSearch] = useState("");
  const [period, setPeriod] = useState<"today" | "month" | "all">("today");
  const [netPeriod, setNetPeriod] = useState<"today" | "month" | "all">("month");
  const [authLoading, setAuthLoading] = useState(true);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [configurationError, setConfigurationError] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    async function initialize() {
      try {
        const auth = await fetch("/api/auth/me", { cache: "no-store" }).then((response) => response.json());
        if (!auth.configured) { setConfigurationError(true); return; }
        if (!auth.user) return;
        setAuthUser(auth.user);
        setActivePartner(auth.user.partnerId);
        const [accountData, transactionData, userData, vendorData] = await Promise.all([
          fetch("/api/accounts", { cache: "no-store" }).then((response) => response.json()),
          fetch("/api/transactions", { cache: "no-store" }).then((response) => response.json()),
          fetch("/api/users", { cache: "no-store" }).then((response) => response.json()),
          fetch("/api/vendors", { cache: "no-store" }).then((response) => response.json()),
        ]);
        if (Array.isArray(accountData.accounts)) setAccounts(accountData.accounts);
        if (Array.isArray(transactionData.transactions)) setTransactions(transactionData.transactions);
        if (Array.isArray(userData.users)) setPartnerList(toPartners(userData.users));
        if (Array.isArray(vendorData.vendors)) setVendors(vendorData.vendors);
      } catch {
        setConfigurationError(true);
      } finally {
        setAuthLoading(false);
      }
    }
    initialize();
  }, []);

  const balanceOf = (id: string) => {
    const account = accounts.find((item) => item.id === id);
    return transactions.reduce((sum, item) => {
      if (item.destinationAccountId === id) sum += item.amount;
      if (item.sourceAccountId === id) sum -= item.amount;
      return sum;
    }, account?.openingBalance || 0);
  };

  const vendorOutstanding = (vendorId: string) => transactions.reduce((sum, item) => {
    if (item.vendorId !== vendorId) return sum;
    if (item.type === "expense" && item.creditPurchase) return sum + item.amount;
    if (item.type === "vendor_payment") return sum - item.amount;
    return sum;
  }, 0);

  const filtered = useMemo(() => {
    const now = new Date();
    return transactions.filter((item) => {
      const itemDate = new Date(`${item.date}T00:00:00`);
      const periodMatch = period === "all" || (period === "today" ? item.date === today() : itemDate.getMonth() === now.getMonth() && itemDate.getFullYear() === now.getFullYear());
      const vendorName = vendors.find((vendor) => vendor.id === item.vendorId)?.name || "";
      const category = item.type === "expense" ? expenseCategoryLabel(expenseCategoryOf(item)) : "";
      const query = `${item.note || ""} ${item.reference || ""} ${transactionLabel[item.type]} ${vendorName} ${category}`.toLowerCase();
      return periodMatch && query.includes(search.toLowerCase());
    }).sort((a, b) => `${b.date}${b.createdAt}`.localeCompare(`${a.date}${a.createdAt}`));
  }, [transactions, period, search, vendors]);

  const totalHeld = accounts.reduce((sum, account) => sum + balanceOf(account.id), 0);
  const todayCollection = transactions.filter((t) => t.type === "collection" && t.date === today()).reduce((sum, t) => sum + t.amount, 0);
  const todayExpense = transactions.filter((t) => t.type === "expense" && t.date === today()).reduce((sum, t) => sum + t.amount, 0);
  const netTransactions = transactions.filter((transaction) => netPeriod === "all" || (netPeriod === "today" ? transaction.date === today() : transaction.date.slice(0, 7) === today().slice(0, 7)));
  const filteredNet = netTransactions.reduce((sum, transaction) => sum + (transaction.type === "collection" ? transaction.amount : transaction.type === "expense" ? -transaction.amount : 0), 0);
  const netPeriodLabel = netPeriod === "today" ? "Net today" : netPeriod === "month" ? "Net this month" : "Net all time";
  const expenseTransactions = transactions.filter((transaction) => transaction.type === "expense");
  const totalExpense = expenseTransactions.reduce((sum, transaction) => sum + transaction.amount, 0);
  const purchaseExpense = expenseTransactions.filter((transaction) => expenseCategoryOf(transaction) === "purchase").reduce((sum, transaction) => sum + transaction.amount, 0);
  const investmentExpense = expenseTransactions.filter((transaction) => expenseCategoryOf(transaction) === "investment").reduce((sum, transaction) => sum + transaction.amount, 0);
  const personalExpense = expenseTransactions.filter((transaction) => expenseCategoryOf(transaction) === "personal").reduce((sum, transaction) => sum + transaction.amount, 0);
  const visibleExpenses = expenseTransactions.filter((transaction) => expenseFilter === "all" || expenseCategoryOf(transaction) === expenseFilter).sort((a, b) => `${b.date}${b.createdAt}`.localeCompare(`${a.date}${a.createdAt}`));
  const dateLabel = new Intl.DateTimeFormat("en-NP", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kathmandu" }).format(new Date());

  async function addTransaction(transaction: LedgerTransaction) {
    const response = await fetch("/api/transactions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(transaction) });
    if (!response.ok) { setNotice((await response.json()).error || "Could not save transaction"); return; }
    transaction = await response.json();
    setTransactions((items) => [transaction, ...items]);
    setSelectedVendorId("");
    setModal(null);
  }

  async function updateTransaction(transaction: LedgerTransaction) {
    const response = await fetch("/api/transactions", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(transaction) });
    const data = await response.json();
    if (!response.ok) { setNotice(data.error || "Could not update transaction"); return; }
    setTransactions((items) => items.map((item) => item.id === data.id ? data : item));
    setEditingTransaction(null);
    setSelectedVendorId("");
    setModal(null);
  }

  function editTransaction(transaction: LedgerTransaction) {
    setEditingTransaction(transaction);
    setSelectedVendorId(transaction.vendorId || "");
    setModal(transaction.type);
  }

  async function updateExpenseCategory(id: string, expenseCategory: ExpenseCategory) {
    const response = await fetch("/api/transactions", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, expenseCategory }) });
    const data = await response.json();
    if (!response.ok) { setNotice(data.error || "Could not update expense category"); return; }
    setTransactions((items) => items.map((item) => item.id === id ? { ...item, expenseCategory } : item));
  }

  async function addAccount(account: MoneyAccount) {
    const response = await fetch("/api/accounts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(account) });
    if (!response.ok) { setNotice((await response.json()).error || "Could not add account"); return; }
    account = await response.json();
    setAccounts((items) => [...items, account]);
    setModal(null);
  }

  async function addVendor(vendor: Pick<Vendor, "name" | "phone" | "note">) {
    const response = await fetch("/api/vendors", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(vendor) });
    const data = await response.json();
    if (!response.ok) { setNotice(data.error || "Could not add vendor"); return; }
    setVendors((items) => [...items, data].sort((a, b) => a.name.localeCompare(b.name)));
    setModal(null);
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setAuthUser(null);
    setModal(null);
  }

  async function refreshUsers() {
    const data = await fetch("/api/users", { cache: "no-store" }).then((response) => response.json());
    if (Array.isArray(data.users)) setPartnerList(toPartners(data.users));
  }

  if (authLoading) return <div className="auth-page"><div className="auth-loading"><span>W</span><p>Opening your money desk…</p></div></div>;
  if (configurationError) return <ConfigurationError />;
  if (!authUser) return <AuthScreen onLogin={(user) => { setAuthUser(user); window.location.reload(); }} />;

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand-mark"><span>W</span><div><strong>The Waffle Point</strong><small>Money desk</small></div></div>
        <nav>
          <button className={`nav-item ${view === "overview" ? "active" : ""}`} onClick={() => setView("overview")}><LayoutDashboard size={19} /> Overview</button>
          <button className={`nav-item ${view === "transactions" ? "active" : ""}`} onClick={() => setView("transactions")}><ReceiptText size={19} /> Money ledger</button>
          <button className={`nav-item ${view === "expenses" ? "active" : ""}`} onClick={() => setView("expenses")}><ArrowUpRight size={19} /> Expenses</button>
          <button className={`nav-item ${view === "accounts" ? "active" : ""}`} onClick={() => setView("accounts")}><WalletCards size={19} /> Accounts</button>
          <button className="nav-item" onClick={() => setModal("partners")}><Settings2 size={19} /> Partners & access</button>
        </nav>
        <div className="sidebar-note"><Store size={20} /><div><strong>Shop ledger</strong><span>MongoDB connected</span></div></div>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div><p className="eyebrow">{dateLabel}</p><h1>{view === "overview" ? `Good morning, ${partnerList.find((p) => p.id === activePartner)?.name.split(" ")[0] || authUser?.name.split(" ")[0]}` : view === "transactions" ? "Transactions" : view === "expenses" ? "Expense overview" : "Accounts & wallets"}</h1></div>
          <button className="profile-switcher" onClick={() => setModal("partners")}>
            <span className="avatar">{partnerList.find((p) => p.id === activePartner)?.initials || "PG"}</span>
            <span className="profile-name">{authUser?.name || partnerList.find((p) => p.id === activePartner)?.name}</span><ChevronDown size={16} />
          </button>
        </header>

        <nav className="desktop-section-tabs" aria-label="Ledger sections"><button className={view === "overview" ? "active" : ""} onClick={() => setView("overview")}><LayoutDashboard size={17} /> Home</button><button className={view === "transactions" ? "active" : ""} onClick={() => setView("transactions")}><ReceiptText size={17} /> Money ledger</button><button className={view === "expenses" ? "active" : ""} onClick={() => setView("expenses")}><ArrowUpRight size={17} /> Expenses</button><button className={view === "accounts" ? "active" : ""} onClick={() => setView("accounts")}><WalletCards size={17} /> Accounts</button></nav>

        <div className="mobile-brand"><div className="brand-mark"><span>W</span><div><strong>The Waffle Point</strong><small>Money desk</small></div></div><button className="icon-button" onClick={() => setModal("partners")} aria-label="Partners and settings"><Settings2 /></button></div>

        {view === "overview" && <>
        <section className="hero-row">
          <div><p className="eyebrow">Business position</p><h2>{money(totalHeld)}</h2><span className="muted">Across counter, wallets and bank accounts</span></div>
          <div className="quick-actions">
            <button className="primary" onClick={() => setModal("collection")}><Plus size={18} /> Add collection</button>
            <button className="secondary" onClick={() => setModal("expense")}><ReceiptText size={18} /> Add expense</button>
          </div>
        </section>

        <section className="metrics-grid">
          <Metric icon={<Banknote />} tone="green" label="Today's collection" value={money(todayCollection)} note={`${transactions.filter(t => t.type === "collection" && t.date === today()).length} entries`} />
          <Metric icon={<ReceiptText />} tone="terracotta" label="Today's expenses" value={money(todayExpense)} note={`${transactions.filter(t => t.type === "expense" && t.date === today()).length} entries`} />
          <Metric icon={<CalendarDays />} tone="blue" label={netPeriodLabel} value={money(filteredNet)} note="Collections less expenses" action={<select className="metric-filter" aria-label="Net period" value={netPeriod} onChange={(event) => setNetPeriod(event.target.value as typeof netPeriod)}><option value="today">Today</option><option value="month">This month</option><option value="all">All time</option></select>} />
        </section>

        <section className="content-grid">
          <div className="panel accounts-panel">
            <div className="panel-heading"><div><p className="eyebrow">Where the money is</p><h3>Accounts & wallets</h3></div><button className="icon-button" onClick={() => setModal("account")} aria-label="Add account"><Plus size={20} /></button></div>
            <div className="account-list">
              {accounts.map((account) => <AccountRow key={account.id} account={account} balance={balanceOf(account.id)} />)}
            </div>
            <div className="account-actions"><button onClick={() => setModal("capital")}><CircleDollarSign size={17} /> Add capital</button><button onClick={() => setModal("transfer")}><CreditCard size={17} /> Move money</button></div>
          </div>

          <div className="panel partner-panel">
            <div className="panel-heading"><div><p className="eyebrow">Partner positions</p><h3>Wallets & usage</h3></div></div>
            <div className="partner-list">
              {partnerList.map((partner) => {
                const wallet = accounts.find(a => a.ownerId === partner.id);
                const walletSpend = wallet ? transactions.filter(t => t.type === "expense" && t.sourceAccountId === wallet.id).reduce((sum, t) => sum + t.amount, 0) : 0;
                const paidPersonally = transactions.filter(t => t.type === "expense" && t.expenseMode === "personal" && t.ownerPartnerId === partner.id).reduce((sum, t) => sum + t.amount, 0);
                const capital = transactions.filter(t => t.type === "capital" && t.ownerPartnerId === partner.id).reduce((sum, t) => sum + t.amount, 0);
                return <div className="partner-row" key={partner.id}><span className="partner-avatar" style={{ background: partner.color }}>{partner.initials}</span><div className="partner-copy"><strong>{partner.name}</strong><span>Used {money(walletSpend + paidPersonally)} · Capital {money(capital)}</span></div><b>{wallet ? money(balanceOf(wallet.id)) : "—"}</b></div>;
              })}
            </div>
          </div>

          <div className="panel vendor-panel">
            <div className="panel-heading"><div><p className="eyebrow">Supplier credit</p><h3>Vendors & payables</h3></div><button className="icon-button" onClick={() => setModal("vendor")} aria-label="Add vendor"><Plus size={20} /></button></div>
            <div className="vendor-list">
              {vendors.length === 0 && <div className="empty-state compact">No vendors yet. Add your first supplier.</div>}
              {vendors.map((vendor) => {
                const outstanding = vendorOutstanding(vendor.id);
                return <div className="vendor-row" key={vendor.id}><span className="vendor-avatar">{vendor.name.slice(0, 1).toUpperCase()}</span><div><strong>{vendor.name}</strong><span>{vendor.phone || "No phone"}</span></div><div className="vendor-balance"><b className={outstanding > 0 ? "negative" : ""}>{money(outstanding)}</b><span>{outstanding > 0 ? "to pay" : "settled"}</span></div>{outstanding > 0 && <button onClick={() => { setSelectedVendorId(vendor.id); setModal("vendor_payment"); }}>Pay</button>}</div>;
              })}
            </div>
          </div>
        </section>

        <section className="panel activity-panel">
          <div className="panel-heading activity-heading"><div><p className="eyebrow">Live ledger</p><h3>Recent activity</h3></div><div className="filters"><label className="search-box"><Search size={17} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search" /></label><select value={period} onChange={(e) => setPeriod(e.target.value as typeof period)}><option value="today">Today</option><option value="month">This month</option><option value="all">All time</option></select></div></div>
          <TransactionRows items={filtered} accounts={accounts} partners={partnerList} vendors={vendors} onEdit={editTransaction} />
        </section>
        </>}

        {view === "transactions" && <section className="section-view">
          <div className="section-title"><div><p className="eyebrow">Complete ledger</p><h2>Money ledger</h2><span>Every entry shows who entered it, who spent it, and which account or wallet money moved from and to.</span></div><button className="primary" onClick={() => setModal("collection")}><Plus size={18} /> Add collection</button></div>
          <section className="panel activity-panel section-panel"><div className="panel-heading activity-heading"><div><p className="eyebrow">Transaction history</p><h3>{filtered.length} entries</h3></div><div className="filters"><label className="search-box"><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search transactions" /></label><select value={period} onChange={(event) => setPeriod(event.target.value as typeof period)}><option value="today">Today</option><option value="month">This month</option><option value="all">All time</option></select></div></div><TransactionRows items={filtered} accounts={accounts} partners={partnerList} vendors={vendors} onEdit={editTransaction} /></section>
        </section>}

        {view === "expenses" && <section className="section-view">
          <div className="section-title"><div><p className="eyebrow">Expense centre</p><h2>Expenses</h2><span>Purchase is stock for sales, Investment is a business asset, and Personal is a partner's private expense.</span></div><button className="primary" onClick={() => setModal("expense")}><Plus size={18} /> Add expense</button></div>
          <section className="metrics-grid expense-metrics"><Metric icon={<ReceiptText />} tone="terracotta" label="Total expenses" value={money(totalExpense)} note={`${expenseTransactions.length} entries`} /><Metric icon={<Store />} tone="green" label="Purchase / Stock" value={money(purchaseExpense)} note="Goods and ingredients for sales" /><Metric icon={<Building2 />} tone="blue" label="Investment / Asset" value={money(investmentExpense)} note="Equipment and long-term assets" /><Metric icon={<UserRound />} tone="terracotta" label="Personal expenses" value={money(personalExpense)} note="Private partner spending" /></section>
          <section className="panel activity-panel"><div className="panel-heading activity-heading"><div><p className="eyebrow">Expense history</p><h3>{visibleExpenses.length} expenses</h3></div><div className="expense-tabs"><button className={expenseFilter === "all" ? "selected" : ""} onClick={() => setExpenseFilter("all")}>All</button><button className={expenseFilter === "purchase" ? "selected" : ""} onClick={() => setExpenseFilter("purchase")}>Purchase</button><button className={expenseFilter === "investment" ? "selected" : ""} onClick={() => setExpenseFilter("investment")}>Investment</button><button className={expenseFilter === "personal" ? "selected" : ""} onClick={() => setExpenseFilter("personal")}>Personal</button></div></div><TransactionRows items={visibleExpenses} accounts={accounts} partners={partnerList} vendors={vendors} onCategoryChange={updateExpenseCategory} onEdit={editTransaction} /></section>
        </section>}

        {view === "accounts" && <section className="section-view">
          <div className="section-title"><div><p className="eyebrow">Money locations</p><h2>Accounts & partner tracker</h2><span>All partners can see account balances, contributed capital, wallet usage, personally paid amounts and personal expenses.</span></div><div className="quick-actions"><button className="secondary" onClick={() => setModal("partners")}><UserRound size={18} /> Add partner</button><button className="primary" onClick={() => setModal("account")}><Plus size={18} /> Add account</button></div></div>
          <section className="content-grid accounts-view-grid"><div className="panel accounts-panel"><div className="panel-heading"><div><p className="eyebrow">Current balances</p><h3>Business accounts</h3></div></div><div className="account-list">{accounts.map((account) => <AccountRow key={account.id} account={account} balance={balanceOf(account.id)} />)}</div><div className="account-actions"><button onClick={() => setModal("capital")}><CircleDollarSign size={17} /> Add capital</button><button onClick={() => setModal("transfer")}><CreditCard size={17} /> Move money</button></div></div><div className="panel partner-finance-panel"><div className="panel-heading"><div><p className="eyebrow">Who has and used money</p><h3>Partner money tracker</h3></div><button className="icon-button" onClick={() => setModal("partners")} aria-label="Add partner"><Plus /></button></div><div className="partner-finance-grid">{partnerList.map((partner) => { const wallet = accounts.find((account) => account.ownerId === partner.id); const walletSpend = wallet ? transactions.filter((transaction) => transaction.type === "expense" && transaction.sourceAccountId === wallet.id).reduce((sum, transaction) => sum + transaction.amount, 0) : 0; const paidPersonally = transactions.filter((transaction) => transaction.type === "expense" && transaction.expenseMode === "personal" && transaction.ownerPartnerId === partner.id).reduce((sum, transaction) => sum + transaction.amount, 0); const capital = transactions.filter((transaction) => transaction.type === "capital" && transaction.ownerPartnerId === partner.id).reduce((sum, transaction) => sum + transaction.amount, 0); const partnerPersonal = transactions.filter((transaction) => transaction.type === "expense" && expenseCategoryOf(transaction) === "personal" && (transaction.ownerPartnerId === partner.id || Boolean(wallet && transaction.sourceAccountId === wallet.id))).reduce((sum, transaction) => sum + transaction.amount, 0); return <PartnerFinanceCard key={partner.id} partner={partner} walletName={wallet?.name} walletBalance={wallet ? balanceOf(wallet.id) : 0} capital={capital} walletSpend={walletSpend} paidPersonally={paidPersonally} personalExpense={partnerPersonal} />; })}</div></div></section>
        </section>}
      </section>

      <nav className="mobile-nav"><button className={view === "overview" ? "active" : ""} onClick={() => setView("overview")}><LayoutDashboard /><span>Home</span></button><button className={view === "transactions" ? "active" : ""} onClick={() => setView("transactions")}><ReceiptText /><span>Ledger</span></button><button className="mobile-add" onClick={() => setModal("collection")}><Plus /></button><button className={view === "expenses" ? "active" : ""} onClick={() => setView("expenses")}><ArrowUpRight /><span>Expenses</span></button><button className={view === "accounts" ? "active" : ""} onClick={() => setView("accounts")}><WalletCards /><span>Accounts</span></button></nav>

      {notice && <button className="toast" onClick={() => setNotice("")}>{notice}<X size={15} /></button>}
      {modal && modal !== "account" && modal !== "partners" && modal !== "vendor" && <TransactionModal type={modal} accounts={accounts} partnerList={partnerList} vendors={vendors} initialVendorId={selectedVendorId} initialTransaction={editingTransaction || undefined} activePartner={activePartner} onClose={() => { setModal(null); setSelectedVendorId(""); setEditingTransaction(null); }} onSave={editingTransaction ? updateTransaction : addTransaction} />}
      {modal === "account" && <AccountModal onClose={() => setModal(null)} onSave={addAccount} />}
      {modal === "vendor" && <VendorModal onClose={() => setModal(null)} onSave={addVendor} />}
      {modal === "partners" && <PartnerModal user={authUser} partners={partnerList} onRefresh={refreshUsers} onLogout={logout} onClose={() => setModal(null)} />}
    </main>
  );
}

function Metric({ icon, tone, label, value, note, action }: { icon: React.ReactNode; tone: string; label: string; value: string; note: string; action?: React.ReactNode }) {
  return <div className="metric-card"><span className={`metric-icon ${tone}`}>{icon}</span><div><p>{label}</p><strong>{value}</strong><span className="metric-note">{note}</span>{action}</div></div>;
}

function AccountRow({ account, balance }: { account: MoneyAccount; balance: number }) {
  const icons = { counter: <Store />, partner: <WalletCards />, bank: <Building2 />, digital: <Smartphone /> };
  return <div className="account-row"><span className={`account-icon ${account.type}`}>{icons[account.type]}</span><div><strong>{account.name}</strong><span>{account.type === "counter" ? "Cash counter" : account.type === "partner" ? "Partner-held cash" : account.type === "bank" ? "Bank account" : "Online wallet"}</span></div><b>{money(balance)}</b></div>;
}

function PartnerFinanceCard({ partner, walletName, walletBalance, capital, walletSpend, paidPersonally, personalExpense }: { partner: Partner; walletName?: string; walletBalance: number; capital: number; walletSpend: number; paidPersonally: number; personalExpense: number }) {
  return <article className="partner-finance-card"><header><span className="partner-avatar" style={{ background: partner.color }}>{partner.initials}</span><div><strong>{partner.name}</strong><span>{walletName || "Wallet is created automatically"}</span></div></header><div className="finance-stat primary-stat"><span>Wallet balance</span><b>{money(walletBalance)}</b></div><div className="finance-stats"><div className="finance-stat"><span>Capital added</span><b>{money(capital)}</b></div><div className="finance-stat"><span>Used from wallet</span><b>{money(walletSpend)}</b></div><div className="finance-stat"><span>Paid personally</span><b>{money(paidPersonally)}</b></div><div className="finance-stat"><span>Personal expenses</span><b>{money(personalExpense)}</b></div></div></article>;
}

function TransactionRows({ items, accounts, partners, vendors, onCategoryChange, onEdit }: { items: LedgerTransaction[]; accounts: MoneyAccount[]; partners: Partner[]; vendors: Vendor[]; onCategoryChange?: (id: string, category: ExpenseCategory) => void | Promise<void>; onEdit: (transaction: LedgerTransaction) => void }) {
  return <div className="transaction-list">{items.length === 0 && <div className="empty-state">No entries match this view.</div>}{items.map((item) => {
    const actor = partners.find((partner) => partner.id === item.enteredBy);
    const sourceAccount = accounts.find((entry) => entry.id === item.sourceAccountId);
    const destinationAccount = accounts.find((entry) => entry.id === item.destinationAccountId);
    const vendor = vendors.find((entry) => entry.id === item.vendorId);
    const owner = partners.find((partner) => partner.id === item.ownerPartnerId);
    const isOutflow = item.type === "expense" || item.type === "vendor_payment";
    const details = [transactionLabel[item.type], item.type === "expense" ? expenseCategoryLabel(expenseCategoryOf(item)) : "", sourceAccount ? `From ${sourceAccount.name}` : "", destinationAccount ? `To ${destinationAccount.name}` : "", item.type === "expense" && owner ? `Spent by ${owner.name}` : item.type === "capital" && owner ? `Capital by ${owner.name}` : "", item.expenseMode === "personal" && owner ? `Paid personally by ${owner.name}` : "", vendor ? `Vendor ${vendor.name}` : "", actor ? `Entered by ${actor.name}` : "", item.creditPurchase ? "Credit" : "", item.reference || ""].filter(Boolean).join(" · ");
    return <div className="transaction-row" key={item.id}><span className={`transaction-icon ${item.type}`}>{iconFor(item.type)}</span><div className="transaction-copy"><strong>{item.note || transactionLabel[item.type]}</strong><span>{details}</span>{item.type === "expense" && onCategoryChange && <select className="category-select" aria-label={`Category for ${item.note || "expense"}`} value={expenseCategoryOf(item)} onChange={(event) => onCategoryChange(item.id, event.target.value as ExpenseCategory)}><option value="purchase">Purchase / Stock</option><option value="investment">Investment / Asset</option><option value="personal">Personal expense</option></select>}</div><div className="transaction-actions"><div className="transaction-amount"><b className={isOutflow ? "negative" : item.type === "transfer" ? "" : "positive"}>{isOutflow ? "−" : item.type === "transfer" ? "" : "+"}{money(item.amount)}</b><span>{new Date(`${item.date}T00:00:00`).toLocaleDateString("en-NP", { month: "short", day: "numeric" })}</span></div><button className="edit-entry-button" onClick={() => onEdit(item)} aria-label={`Edit ${item.note || transactionLabel[item.type]}`}><Pencil size={16} /><span>Edit</span></button></div></div>;
  })}</div>;
}

function TransactionModal({ type, accounts, partnerList, vendors, initialVendorId, initialTransaction, activePartner, onClose, onSave }: { type: TransactionType; accounts: MoneyAccount[]; partnerList: Partner[]; vendors: Vendor[]; initialVendorId?: string; initialTransaction?: LedgerTransaction; activePartner: string; onClose: () => void; onSave: (transaction: LedgerTransaction) => void | Promise<void> }) {
  const initialFunding = initialTransaction?.creditPurchase ? "credit" : initialTransaction?.sourceAccountId ? "counter" : "personal";
  const initialAccountId = (type === "collection" || type === "capital" ? initialTransaction?.destinationAccountId : initialTransaction?.sourceAccountId) || accounts[0]?.id || "";
  const [amount, setAmount] = useState(initialTransaction ? String(initialTransaction.amount) : "");
  const [date, setDate] = useState(initialTransaction?.date || today());
  const [note, setNote] = useState(initialTransaction?.note || "");
  const [reference, setReference] = useState(initialTransaction?.reference || "");
  const [accountId, setAccountId] = useState(initialAccountId);
  const [targetId, setTargetId] = useState(initialTransaction?.destinationAccountId || accounts.find((account) => account.id !== initialAccountId)?.id || "");
  const [partnerId, setPartnerId] = useState(initialTransaction?.ownerPartnerId || activePartner);
  const [expenseMode, setExpenseMode] = useState<"personal" | "counter">(initialTransaction?.expenseMode || (initialFunding === "personal" ? "personal" : "counter"));
  const [expenseFunding, setExpenseFunding] = useState<"personal" | "counter" | "credit">(initialFunding);
  const [expenseCategory, setExpenseCategory] = useState<ExpenseCategory>(initialTransaction ? expenseCategoryOf(initialTransaction) : "purchase");
  const [vendorId, setVendorId] = useState(initialTransaction?.vendorId || initialVendorId || "");
  const [paymentMode, setPaymentMode] = useState<"cash" | "online">(initialTransaction?.paymentMode || "cash");
  const [billUrl, setBillUrl] = useState(initialTransaction?.billUrl || "");
  const [uploading, setUploading] = useState(false);

  async function uploadBill(file?: File) {
    if (!file) return;
    setUploading(true);
    const form = new FormData(); form.append("file", file);
    try {
      const response = await fetch("/api/upload", { method: "POST", body: form });
      if (response.ok) setBillUrl((await response.json()).url);
      else setBillUrl(URL.createObjectURL(file));
    } catch { setBillUrl(URL.createObjectURL(file)); }
    setUploading(false);
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const value = Number(amount);
    if (!value || value <= 0) return;
    const transaction: LedgerTransaction = { id: initialTransaction?.id || uid(), type, amount: value, date, enteredBy: initialTransaction?.enteredBy || activePartner, note, reference, billUrl, createdAt: initialTransaction?.createdAt || new Date().toISOString() };
    if (type === "collection") { transaction.destinationAccountId = accountId; transaction.paymentMode = paymentMode; }
    if (type === "expense") {
      transaction.expenseCategory = expenseCategory;
      transaction.vendorId = vendorId || undefined;
      transaction.creditPurchase = expenseFunding === "credit";
      if (expenseFunding !== "credit") {
        transaction.expenseMode = expenseMode;
        transaction.ownerPartnerId = partnerId;
        if (expenseFunding === "counter") transaction.sourceAccountId = accountId;
      }
    }
    if (type === "capital") { transaction.ownerPartnerId = partnerId; transaction.destinationAccountId = accountId; }
    if (type === "transfer") { transaction.sourceAccountId = accountId; transaction.destinationAccountId = targetId; }
    if (type === "vendor_payment") { transaction.vendorId = vendorId; transaction.sourceAccountId = accountId; }
    onSave(transaction);
  }

  const addTitle = { collection: "Add collection", expense: "Add expense", capital: "Add partner capital", transfer: "Move money", vendor_payment: "Pay vendor credit" }[type];
  const title = initialTransaction ? `Edit ${transactionLabel[type].toLowerCase()}` : addTitle;
  return <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}><form className="modal-card" onSubmit={submit}><div className="modal-head"><div><p className="eyebrow">{initialTransaction ? "Correct ledger entry" : "New ledger entry"}</p><h3>{title}</h3></div><button type="button" className="icon-button" onClick={onClose}><X /></button></div>
    <div className="amount-field"><span>Rs.</span><input autoFocus inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" /></div>
    <div className="form-grid"><label>Date<input type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></label>
      {type === "collection" && <label>Payment mode<select value={paymentMode} onChange={(e) => setPaymentMode(e.target.value as "cash" | "online")}><option value="cash">Cash</option><option value="online">Online / QR</option></select></label>}
      {type === "expense" && <label className="span-2">How was it paid?<div className="segmented three"><button type="button" className={expenseFunding === "counter" ? "selected" : ""} onClick={() => { setExpenseFunding("counter"); setExpenseMode("counter"); }}>Account / wallet</button><button type="button" className={expenseFunding === "personal" ? "selected" : ""} onClick={() => { setExpenseFunding("personal"); setExpenseMode("personal"); }}>Paid personally</button><button type="button" className={expenseFunding === "credit" ? "selected" : ""} onClick={() => setExpenseFunding("credit")}>Vendor credit</button></div></label>}
      {type === "expense" && <label className="span-2">Expense category<div className="segmented category-segment three"><button type="button" className={expenseCategory === "purchase" ? "selected" : ""} onClick={() => setExpenseCategory("purchase")}><strong>Purchase / Stock</strong><span>Goods or ingredients for sales</span></button><button type="button" className={expenseCategory === "investment" ? "selected" : ""} onClick={() => setExpenseCategory("investment")}><strong>Investment / Asset</strong><span>Equipment, furniture or setup</span></button><button type="button" className={expenseCategory === "personal" ? "selected" : ""} onClick={() => setExpenseCategory("personal")}><strong>Personal expense</strong><span>Private partner spending</span></button></div></label>}
      {type === "expense" && <label>Vendor (optional)<select value={vendorId} onChange={(e) => setVendorId(e.target.value)} required={expenseFunding === "credit"}><option value="">No vendor</option>{vendors.map(vendor => <option key={vendor.id} value={vendor.id}>{vendor.name}</option>)}</select></label>}
      {type === "vendor_payment" && <label>Vendor<select value={vendorId} onChange={(e) => setVendorId(e.target.value)} required><option value="">Select vendor</option>{vendors.map(vendor => <option key={vendor.id} value={vendor.id}>{vendor.name}</option>)}</select></label>}
      {((type === "expense" && expenseFunding !== "credit") || type === "capital") && <label>{type === "expense" ? "Expense made by" : "Partner"}<select value={partnerId} onChange={(e) => setPartnerId(e.target.value)}>{partnerList.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
      {(type === "collection" || type === "capital" || type === "transfer" || type === "vendor_payment" || (type === "expense" && expenseFunding === "counter")) && <label>{type === "transfer" || type === "expense" || type === "vendor_payment" ? "From account / wallet" : "Money goes to"}<select value={accountId} onChange={(e) => { const nextAccountId = e.target.value; setAccountId(nextAccountId); const ownerId = accounts.find((account) => account.id === nextAccountId)?.ownerId; if (type === "expense" && ownerId) setPartnerId(ownerId); }} required>{accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>}
      {type === "transfer" && <label>To account<select value={targetId} onChange={(e) => setTargetId(e.target.value)}>{accounts.filter(a => a.id !== accountId).map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>}
      <label className="span-2">Description<input value={note} onChange={(e) => setNote(e.target.value)} placeholder={type === "collection" ? "e.g. Sunday counter collection" : "What was this for?"} /></label>
      <label className="span-2">Reference (optional)<input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Receipt, settlement or other reference" /></label>
      {(type === "expense" || type === "collection" || type === "vendor_payment") && <label className="bill-upload span-2"><Camera /> <span>{uploading ? "Uploading…" : billUrl ? "Photo attached" : "Add bill or reference photo"}</span><input type="file" accept="image/*" capture="environment" onChange={(e) => uploadBill(e.target.files?.[0])} /></label>}
    </div>
    <div className="modal-actions"><button type="button" className="text-button" onClick={() => onClose()}>Cancel</button><button className="primary save-button" type="submit">{initialTransaction ? "Save changes" : `Save ${transactionLabel[type].toLowerCase()}`}</button></div>
  </form></div>;
}

function VendorModal({ onClose, onSave }: { onClose: () => void; onSave: (vendor: Pick<Vendor, "name" | "phone" | "note">) => void | Promise<void> }) {
  const [name, setName] = useState(""); const [phone, setPhone] = useState(""); const [note, setNote] = useState("");
  return <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}><form className="modal-card small" onSubmit={(event) => { event.preventDefault(); if (name.trim()) onSave({ name: name.trim(), phone: phone.trim(), note: note.trim() }); }}><div className="modal-head"><div><p className="eyebrow">Supplier directory</p><h3>Add vendor</h3></div><button type="button" className="icon-button" onClick={onClose}><X /></button></div><div className="form-grid"><label className="span-2">Vendor name<input autoFocus value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Dairy supplier" required /></label><label>Phone (optional)<input value={phone} onChange={(event) => setPhone(event.target.value)} /></label><label>Note (optional)<input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Contact or supply details" /></label></div><div className="modal-actions"><button type="button" className="text-button" onClick={onClose}>Cancel</button><button className="primary save-button">Add vendor</button></div></form></div>;
}

function AccountModal({ onClose, onSave }: { onClose: () => void; onSave: (account: MoneyAccount) => void | Promise<void> }) {
  const [name, setName] = useState(""); const [type, setType] = useState<AccountType>("bank"); const [opening, setOpening] = useState("0");
  return <div className="modal-backdrop"><form className="modal-card small" onSubmit={(e) => { e.preventDefault(); if (name.trim()) onSave({ id: uid(), name: name.trim(), type, openingBalance: Number(opening) || 0 }); }}><div className="modal-head"><div><p className="eyebrow">Money location</p><h3>Add an account</h3></div><button type="button" className="icon-button" onClick={onClose}><X /></button></div><div className="form-grid"><label className="span-2">Account name<input autoFocus value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Nabil Bank or Khalti" required /></label><label>Account type<select value={type} onChange={e => setType(e.target.value as AccountType)}><option value="bank">Bank</option><option value="digital">Digital wallet</option><option value="counter">Cash counter</option><option value="partner">Partner wallet</option></select></label><label>Opening balance<input type="number" min="0" value={opening} onChange={e => setOpening(e.target.value)} /></label></div><div className="modal-actions"><button type="button" className="text-button" onClick={onClose}>Cancel</button><button className="primary save-button">Add account</button></div></form></div>;
}

function AuthScreen({ onLogin }: { onLogin: (user: AuthUser) => void }) {
  const [resetToken, setResetToken] = useState<string | null>(null);
  const [mode, setMode] = useState<"login" | "forgot" | "reset">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get("reset");
    if (token) { setResetToken(token); setMode("reset"); }
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      if (mode === "login") {
        const response = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Login failed");
        onLogin(data.user);
      } else if (mode === "forgot") {
        const response = await fetch("/api/auth/forgot-password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Request failed");
        setMessage(data.message);
      } else {
        if (password !== confirm) throw new Error("Passwords do not match");
        const response = await fetch("/api/auth/reset-password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: resetToken, password }) });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Reset failed");
        window.history.replaceState({}, "", "/");
        setMode("login"); setPassword(""); setConfirm(""); setMessage("Password updated. You can now sign in.");
      }
    } catch (problem) { setError(problem instanceof Error ? problem.message : "Something went wrong"); }
    finally { setBusy(false); }
  }

  return <main className="auth-page"><section className="auth-card"><div className="auth-brand"><span>W</span><div><h1>The Waffle Point</h1><p>Partner money desk</p></div></div><div className="auth-copy"><p className="eyebrow">Secure access</p><h2>{mode === "login" ? "Welcome back" : mode === "forgot" ? "Reset your password" : "Choose a new password"}</h2><p>{mode === "login" ? "Sign in to manage collections, expenses and partner wallets." : mode === "forgot" ? "We'll email a secure 30-minute reset link." : "Use at least 10 characters for your new password."}</p></div><form className="auth-form" onSubmit={submit}>
    {mode !== "reset" && <label>Email address<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" required /></label>}
    {mode !== "forgot" && <label>{mode === "login" ? "Password" : "New password"}<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={10} required /></label>}
    {mode === "reset" && <label>Confirm new password<input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" minLength={10} required /></label>}
    {error && <p className="form-message error">{error}</p>}{message && <p className="form-message success">{message}</p>}
    <button className="primary auth-submit" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Sign in" : mode === "forgot" ? "Send reset link" : "Update password"}</button>
  </form><div className="auth-links">{mode === "login" ? <button onClick={() => { setMode("forgot"); setError(""); }}>Forgot password?</button> : <button onClick={() => { setMode("login"); setError(""); }}>Back to sign in</button>}</div></section><aside className="auth-art"><div><p>THE WAFFLE POINT</p><h2>Every rupee,<br />clearly accounted for.</h2><span>Collections · Expenses · Partner wallets</span></div></aside></main>;
}

function ConfigurationError() {
  return <main className="auth-page"><section className="auth-card"><div className="auth-brand"><span>W</span><div><h1>The Waffle Point</h1><p>Partner money desk</p></div></div><div className="auth-copy"><p className="eyebrow">Secure setup required</p><h2>App configuration incomplete</h2><p>The dashboard stays locked until MongoDB and authentication environment variables are configured on the server.</p></div><div className="configuration-list"><span>MONGODB_URI</span><span>MONGODB_DB</span><span>AUTH_SECRET</span><span>RESEND_API_KEY</span><span>CLOUDINARY credentials</span></div></section><aside className="auth-art"><div><p>THE WAFFLE POINT</p><h2>Private by default.<br />Business-ready.</h2><span>No demo data · No unauthenticated access</span></div></aside></main>;
}

function PartnerModal({ user, partners: partnerItems, onRefresh, onLogout, onClose }: { user: AuthUser | null; partners: Partner[]; onRefresh: () => Promise<void>; onLogout: () => Promise<void>; onClose: () => void }) {
  const [name, setName] = useState(""); const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [error, setError] = useState(""); const [message, setMessage] = useState(""); const [busy, setBusy] = useState(false);
  async function addPartner(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    const response = await fetch("/api/auth/register", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, email, password }) });
    const data = await response.json(); setBusy(false);
    if (!response.ok) { setError(data.error || "Could not create partner"); return; }
    setName(""); setEmail(""); setPassword(""); setMessage("Partner account created."); await onRefresh();
  }
  return <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}><section className="modal-card partner-modal"><div className="modal-head"><div><p className="eyebrow">Account settings</p><h3>Partners & access</h3></div><button className="icon-button" onClick={onClose}><X /></button></div><div className="partner-settings"><div className="current-user"><span className="avatar">{user?.name.split(/\s+/).map(part => part[0]).join("").slice(0, 2)}</span><div><strong>{user?.name}</strong><span>{user?.email} · {user?.role}</span></div><button className="text-button" onClick={onLogout}>Sign out</button></div><div className="settings-list"><p className="eyebrow">Current partners</p>{partnerItems.map((partner) => <div className="settings-partner" key={partner.id}><span className="partner-avatar" style={{ background: partner.color }}>{partner.initials}</span><strong>{partner.name}</strong></div>)}</div>{user?.role === "admin" && <form className="partner-create" onSubmit={addPartner}><div><p className="eyebrow">Admin only</p><h3>Create partner account</h3></div><div className="form-grid"><label>Name<input value={name} onChange={e => setName(e.target.value)} required /></label><label>Email<input type="email" value={email} onChange={e => setEmail(e.target.value)} required /></label><label className="span-2">Temporary password<input type="password" minLength={10} value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 10 characters" required /></label></div>{error && <p className="form-message error">{error}</p>}{message && <p className="form-message success">{message}</p>}<button className="primary" disabled={busy}>{busy ? "Creating…" : "Create partner"}</button></form>}</div></section></div>;
}
