import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { getSession, isCloudConfigured } from "@/lib/auth";

export async function GET() {
  if (!isCloudConfigured()) return NextResponse.json({ error: "Server configuration is incomplete" }, { status: 503 });
  if (!(await getSession())) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  try {
    const db = await getDatabase();
    const transactions = await db.collection("transactions").find({}).sort({ date: -1, createdAt: -1 }).limit(500).toArray();
    return NextResponse.json({ transactions });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Database error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  try {
    const transaction = await request.json();
    const allowedTypes = ["collection", "expense", "capital", "transfer", "vendor_payment"];
    if (!Number.isFinite(Number(transaction.amount)) || Number(transaction.amount) <= 0 || !allowedTypes.includes(transaction.type) || !/^\d{4}-\d{2}-\d{2}$/.test(String(transaction.date))) {
      return NextResponse.json({ error: "amount, type and date are required" }, { status: 400 });
    }
    const db = await getDatabase();
    if (transaction.vendorId) {
      const vendorExists = await db.collection("vendors").findOne({ id: String(transaction.vendorId) }, { projection: { _id: 1 } });
      if (!vendorExists) return NextResponse.json({ error: "Vendor not found" }, { status: 404 });
    }
    if (transaction.type === "expense" && transaction.creditPurchase && !transaction.vendorId) {
      return NextResponse.json({ error: "A vendor is required for a credit purchase" }, { status: 400 });
    }
    if (transaction.type === "expense" && transaction.expenseCategory && !["purchase", "investment", "personal"].includes(transaction.expenseCategory)) {
      return NextResponse.json({ error: "Expense category must be purchase, investment or personal" }, { status: 400 });
    }
    if (transaction.type === "vendor_payment") {
      if (!transaction.vendorId || !transaction.sourceAccountId) return NextResponse.json({ error: "Vendor and payment account are required" }, { status: 400 });
      const accountExists = await db.collection("accounts").findOne({ id: String(transaction.sourceAccountId) }, { projection: { _id: 1 } });
      if (!accountExists) return NextResponse.json({ error: "Payment account not found" }, { status: 404 });
      const [creditRows, paymentRows] = await Promise.all([
        db.collection("transactions").aggregate([{ $match: { type: "expense", vendorId: transaction.vendorId, creditPurchase: true } }, { $group: { _id: null, total: { $sum: "$amount" } } }]).toArray(),
        db.collection("transactions").aggregate([{ $match: { type: "vendor_payment", vendorId: transaction.vendorId } }, { $group: { _id: null, total: { $sum: "$amount" } } }]).toArray(),
      ]);
      const outstanding = Number(creditRows[0]?.total || 0) - Number(paymentRows[0]?.total || 0);
      if (outstanding <= 0) return NextResponse.json({ error: "This vendor has no outstanding credit" }, { status: 400 });
      if (Number(transaction.amount) > outstanding) return NextResponse.json({ error: `Payment exceeds vendor balance of NPR ${outstanding}` }, { status: 400 });
    }
    const document = {
      id: String(transaction.id || crypto.randomUUID()),
      type: transaction.type,
      amount: Number(transaction.amount),
      date: String(transaction.date),
      enteredBy: session.partnerId,
      ownerPartnerId: transaction.ownerPartnerId,
      sourceAccountId: transaction.sourceAccountId,
      destinationAccountId: transaction.destinationAccountId,
      expenseMode: transaction.expenseMode,
      expenseCategory: transaction.type === "expense" ? transaction.expenseCategory || "purchase" : undefined,
      paymentMode: transaction.paymentMode,
      vendorId: transaction.vendorId,
      creditPurchase: Boolean(transaction.creditPurchase),
      note: String(transaction.note || "").slice(0, 500),
      reference: String(transaction.reference || "").slice(0, 300),
      billUrl: transaction.billUrl,
      createdAt: new Date().toISOString(),
    };
    const result = await db.collection("transactions").insertOne(document);
    return NextResponse.json({ ...document, _id: result.insertedId }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Database error" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  try {
    const body = await request.json();
    if (!body.id) return NextResponse.json({ error: "Transaction is required" }, { status: 400 });
    const db = await getDatabase();
    const existing = await db.collection("transactions").findOne({ id: String(body.id) });
    if (!existing) return NextResponse.json({ error: "Transaction not found" }, { status: 404 });

    const categoryOnly = Object.keys(body).every((key) => ["id", "expenseCategory"].includes(key));
    if (categoryOnly) {
      if (existing.type !== "expense" || !["purchase", "investment", "personal"].includes(body.expenseCategory)) {
        return NextResponse.json({ error: "A valid expense category is required" }, { status: 400 });
      }
      const result = await db.collection("transactions").findOneAndUpdate(
        { id: String(body.id), type: "expense" },
        { $set: { expenseCategory: body.expenseCategory, updatedAt: new Date().toISOString(), updatedBy: session.partnerId } },
        { returnDocument: "after" },
      );
      return NextResponse.json(result);
    }

    const allowedTypes = ["collection", "expense", "capital", "transfer", "vendor_payment"];
    const type = String(existing.type);
    const amount = Number(body.amount);
    const date = String(body.date || "");
    if (!allowedTypes.includes(type) || (body.type && body.type !== type) || !Number.isFinite(amount) || amount <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return NextResponse.json({ error: "Valid amount, original type and date are required" }, { status: 400 });
    }

    const expenseCategory = body.expenseCategory || "purchase";
    if (type === "expense" && !["purchase", "investment", "personal"].includes(expenseCategory)) {
      return NextResponse.json({ error: "Expense category must be purchase, investment or personal" }, { status: 400 });
    }
    if (type === "expense" && body.creditPurchase && !body.vendorId) {
      return NextResponse.json({ error: "A vendor is required for a credit purchase" }, { status: 400 });
    }
    if (type === "collection" && !body.destinationAccountId) {
      return NextResponse.json({ error: "A collection destination account is required" }, { status: 400 });
    }
    if (type === "capital" && (!body.destinationAccountId || !body.ownerPartnerId)) {
      return NextResponse.json({ error: "Partner and destination account are required" }, { status: 400 });
    }
    if (type === "expense" && !body.creditPurchase && (!body.ownerPartnerId || (body.expenseMode !== "personal" && !body.sourceAccountId))) {
      return NextResponse.json({ error: "Expense partner and payment source are required" }, { status: 400 });
    }
    if (type === "transfer" && (!body.sourceAccountId || !body.destinationAccountId || body.sourceAccountId === body.destinationAccountId)) {
      return NextResponse.json({ error: "Different source and destination accounts are required" }, { status: 400 });
    }
    if (type === "vendor_payment" && (!body.vendorId || !body.sourceAccountId)) {
      return NextResponse.json({ error: "Vendor and payment account are required" }, { status: 400 });
    }

    const referencedAccountIds = [body.sourceAccountId, body.destinationAccountId].filter(Boolean).map(String);
    if (referencedAccountIds.length) {
      const accountCount = await db.collection("accounts").countDocuments({ id: { $in: referencedAccountIds } });
      if (accountCount !== new Set(referencedAccountIds).size) return NextResponse.json({ error: "Account not found" }, { status: 404 });
    }
    if (body.vendorId) {
      const vendorExists = await db.collection("vendors").findOne({ id: String(body.vendorId) }, { projection: { _id: 1 } });
      if (!vendorExists) return NextResponse.json({ error: "Vendor not found" }, { status: 404 });
    }
    if (type === "vendor_payment") {
      const [creditRows, otherPaymentRows] = await Promise.all([
        db.collection("transactions").aggregate([{ $match: { type: "expense", vendorId: body.vendorId, creditPurchase: true } }, { $group: { _id: null, total: { $sum: "$amount" } } }]).toArray(),
        db.collection("transactions").aggregate([{ $match: { type: "vendor_payment", vendorId: body.vendorId, id: { $ne: String(body.id) } } }, { $group: { _id: null, total: { $sum: "$amount" } } }]).toArray(),
      ]);
      const availableCredit = Number(creditRows[0]?.total || 0) - Number(otherPaymentRows[0]?.total || 0);
      if (amount > availableCredit) return NextResponse.json({ error: `Payment exceeds vendor balance of NPR ${availableCredit}` }, { status: 400 });
    }

    const optionalFields = ["ownerPartnerId", "sourceAccountId", "destinationAccountId", "expenseMode", "expenseCategory", "paymentMode", "vendorId", "creditPurchase", "billUrl"];
    const nextValues: Record<string, unknown> = {
      amount,
      date,
      note: String(body.note || "").slice(0, 500),
      reference: String(body.reference || "").slice(0, 300),
      updatedAt: new Date().toISOString(),
      updatedBy: session.partnerId,
    };
    const optionalValues: Record<string, unknown> = {
      ownerPartnerId: body.ownerPartnerId,
      sourceAccountId: body.sourceAccountId,
      destinationAccountId: body.destinationAccountId,
      expenseMode: body.expenseMode,
      expenseCategory: type === "expense" ? expenseCategory : undefined,
      paymentMode: body.paymentMode,
      vendorId: body.vendorId,
      creditPurchase: type === "expense" ? Boolean(body.creditPurchase) : undefined,
      billUrl: body.billUrl,
    };
    const unsetValues: Record<string, ""> = {};
    for (const field of optionalFields) {
      const value = optionalValues[field];
      if (value === undefined || value === null || value === "") unsetValues[field] = "";
      else nextValues[field] = value;
    }

    const result = await db.collection("transactions").findOneAndUpdate(
      { id: String(body.id) },
      { $set: nextValues, ...(Object.keys(unsetValues).length ? { $unset: unsetValues } : {}) },
      { returnDocument: "after" },
    );
    if (!result) return NextResponse.json({ error: "Transaction not found" }, { status: 404 });
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Database error" }, { status: 500 });
  }
}
