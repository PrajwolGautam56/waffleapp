import type { LedgerTransaction, MoneyAccount, Partner } from "./types";

export const partners: Partner[] = [
  { id: "prajwol", name: "Prajwol Gautam", initials: "PG", color: "#4d6b52" },
  { id: "partner-2", name: "Partner Two", initials: "P2", color: "#a96f40" },
  { id: "partner-3", name: "Partner Three", initials: "P3", color: "#52627c" },
];

export const initialAccounts: MoneyAccount[] = [
  { id: "counter", name: "Office Counter", type: "counter", openingBalance: 12000 },
  { id: "wallet-prajwol", name: "Prajwol's Wallet", type: "partner", ownerId: "prajwol", openingBalance: 18000 },
  { id: "wallet-p2", name: "Partner Two Wallet", type: "partner", ownerId: "partner-2", openingBalance: 9000 },
  { id: "wallet-p3", name: "Partner Three Wallet", type: "partner", ownerId: "partner-3", openingBalance: 6500 },
  { id: "bank", name: "Business Bank", type: "bank", openingBalance: 35000 },
  { id: "esewa", name: "eSewa / QR", type: "digital", openingBalance: 7800 },
];

const day = (offset: number) => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return date.toISOString().slice(0, 10);
};

export const initialTransactions: LedgerTransaction[] = [
  { id: "t1", type: "collection", amount: 8650, date: day(0), enteredBy: "prajwol", destinationAccountId: "counter", paymentMode: "cash", note: "Today's counter collection", createdAt: new Date().toISOString() },
  { id: "t2", type: "collection", amount: 4200, date: day(0), enteredBy: "partner-2", destinationAccountId: "esewa", paymentMode: "online", reference: "QR settlement", createdAt: new Date().toISOString() },
  { id: "t3", type: "expense", amount: 2350, date: day(0), enteredBy: "prajwol", ownerPartnerId: "prajwol", expenseMode: "personal", note: "Packaging supplies", createdAt: new Date().toISOString() },
  { id: "t4", type: "expense", amount: 1800, date: day(-1), enteredBy: "partner-2", sourceAccountId: "counter", expenseMode: "counter", note: "Milk and cream", createdAt: new Date().toISOString() },
  { id: "t5", type: "capital", amount: 25000, date: day(-3), enteredBy: "prajwol", ownerPartnerId: "prajwol", destinationAccountId: "bank", note: "Opening capital", createdAt: new Date().toISOString() },
];
