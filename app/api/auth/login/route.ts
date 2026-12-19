import bcrypt from "bcryptjs";
import { createSession, isCloudConfigured, normalizeEmail } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";

export async function POST(request: Request) {
  if (!isCloudConfigured()) return Response.json({ error: "Cloud login is not configured" }, { status: 503 });
  const body = await request.json();
  const email = normalizeEmail(body.email);
  const db = await getDatabase();
  const user = await db.collection("users").findOne({ email });
  if (user?.lockUntil instanceof Date && user.lockUntil > new Date()) return Response.json({ error: "Too many attempts. Try again in 15 minutes." }, { status: 429 });
  if (!user || typeof user.passwordHash !== "string" || !(await bcrypt.compare(String(body.password || ""), user.passwordHash))) {
    if (user) {
      const attempts = Number(user.failedLoginCount || 0) + 1;
      await db.collection("users").updateOne({ _id: user._id }, { $set: { failedLoginCount: attempts >= 5 ? 0 : attempts, ...(attempts >= 5 ? { lockUntil: new Date(Date.now() + 15 * 60 * 1000) } : {}) } });
    }
    return Response.json({ error: "Email or password is incorrect" }, { status: 401 });
  }
  const sessionUser = { id: user._id.toString(), name: String(user.name), email: String(user.email), role: user.role as "admin" | "partner", partnerId: String(user.partnerId) };
  await createSession(sessionUser);
  await db.collection("users").updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date(), failedLoginCount: 0 }, $unset: { lockUntil: "" } });
  return Response.json({ user: sessionUser });
}
