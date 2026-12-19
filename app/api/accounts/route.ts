import { randomUUID } from "crypto";
import { getSession, isCloudConfigured } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";

export async function GET() {
  if (!isCloudConfigured()) return Response.json({ error: "Server configuration is incomplete" }, { status: 503 });
  if (!(await getSession())) return Response.json({ error: "Authentication required" }, { status: 401 });
  const accounts = await (await getDatabase()).collection("accounts").find({}).sort({ createdAt: 1 }).toArray();
  return Response.json({ accounts: accounts.map(({ _id, ...account }) => ({ ...account, _id: _id.toString() })) });
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return Response.json({ error: "Authentication required" }, { status: 401 });
  const body = await request.json();
  const name = String(body.name || "").trim();
  if (!name) return Response.json({ error: "Account name is required" }, { status: 400 });
  const account = { id: body.id || randomUUID(), name, type: body.type, ownerId: body.ownerId, openingBalance: Number(body.openingBalance) || 0, createdAt: new Date() };
  await (await getDatabase()).collection("accounts").insertOne(account);
  return Response.json(account, { status: 201 });
}
