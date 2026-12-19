export type Partner = {
  id: string;
  name: string;
  initials: string;
  color: string;
};

export type AccountType = "counter" | "partner" | "bank" | "digital";

export type MoneyAccount = {
  id: string;
  name: string;
  type: AccountType;
  ownerId?: string;
  openingBalance: number;
};

export type Vendor = {
  id: string;
  name: string;
  phone?: string;
  note?: string;
  createdAt: string;
};

export type TransactionType = "collection" | "expense" | "capital" | "transfer" | "vendor_payment";
export type ExpenseCategory = "purchase" | "investment" | "personal";

export type LedgerTransaction = {
  id: string;
  type: TransactionType;
  amount: number;
  date: string;
  enteredBy: string;
  ownerPartnerId?: string;
  sourceAccountId?: string;
  destinationAccountId?: string;
  expenseMode?: "personal" | "counter";
  expenseCategory?: ExpenseCategory;
  paymentMode?: "cash" | "online";
  vendorId?: string;
  creditPurchase?: boolean;
  note?: string;
  reference?: string;
  billUrl?: string;
  createdAt: string;
};
