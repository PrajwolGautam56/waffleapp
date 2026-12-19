import bcrypt from "bcryptjs";
import { randomUUID } from "crypto";
import { getSession, normalizeEmail, validEmail, validPassword } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";

export async function POST(request: Request) {
  const session = await getSession();
  if (!session || session.role !== "admin") return Response.json({ error: "Admin access required" }, { status: 403 });
  const body = await request.json();
  const name = String(body.name || "").trim();
  const email = normalizeEmail(body.email);
  const password = body.password;
  if (name.length < 2 || !validEmail(email) || !validPassword(password)) {
    return Response.json({ error: "Name, valid email and a password of at least 10 characters are required" }, { status: 400 });
  }
  const db = await getDatabase();
  if (await db.collection("users").findOne({ email })) return Response.json({ error: "That email already has an account" }, { status: 409 });
  const partnerId = `${email.split("@")[0].replace(/[^a-z0-9]+/g, "-").slice(0, 24)}-${randomUUID().slice(0, 6)}`;
  const now = new Date();
  const result = await db.collection("users").insertOne({ name, email, passwordHash: await bcrypt.hash(password, 12), role: "partner", partnerId, createdAt: now, updatedAt: now });
  await db.collection("accounts").insertOne({ id: `wallet-${partnerId}`, name: `${name}'s Wallet`, type: "partner", ownerId: partnerId, openingBalance: 0, createdAt: now });
  return Response.json({ user: { id: result.insertedId.toString(), name, email, role: "partner", partnerId } }, { status: 201 });
}
