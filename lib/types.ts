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

export type TransactionType = "collection" | "expense" | "capital" | "transfer";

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
  paymentMode?: "cash" | "online";
  note?: string;
  reference?: string;
  billUrl?: string;
  createdAt: string;
};
