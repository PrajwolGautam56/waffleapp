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
    const allowedTypes = ["collection", "expense", "capital", "transfer"];
    if (!Number.isFinite(Number(transaction.amount)) || Number(transaction.amount) <= 0 || !allowedTypes.includes(transaction.type) || !/^\d{4}-\d{2}-\d{2}$/.test(String(transaction.date))) {
      return NextResponse.json({ error: "amount, type and date are required" }, { status: 400 });
    }
    const db = await getDatabase();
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
      paymentMode: transaction.paymentMode,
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
