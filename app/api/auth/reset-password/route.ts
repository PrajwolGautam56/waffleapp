import bcrypt from "bcryptjs";
import { createHash } from "crypto";
import { ObjectId } from "mongodb";
import { validPassword } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";

export async function POST(request: Request) {
  const body = await request.json();
  if (!validPassword(body.password) || typeof body.token !== "string") return Response.json({ error: "A password of at least 10 characters is required" }, { status: 400 });
  const tokenHash = createHash("sha256").update(body.token).digest("hex");
  const db = await getDatabase();
  const reset = await db.collection("password_resets").findOne({ tokenHash, consumed: false, expiresAt: { $gt: new Date() } });
  if (!reset || !(reset.userId instanceof ObjectId)) return Response.json({ error: "This reset link is invalid or expired" }, { status: 400 });
  await db.collection("users").updateOne({ _id: reset.userId }, { $set: { passwordHash: await bcrypt.hash(body.password, 12), updatedAt: new Date() } });
  await db.collection("password_resets").updateOne({ _id: reset._id }, { $set: { consumed: true, consumedAt: new Date() } });
  return Response.json({ ok: true });
}
