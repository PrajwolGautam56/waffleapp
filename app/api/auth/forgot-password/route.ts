import { createHash, randomBytes } from "crypto";
import { Resend } from "resend";
import { isCloudConfigured, normalizeEmail } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";

export async function POST(request: Request) {
  if (!isCloudConfigured()) return Response.json({ error: "Cloud login is not configured" }, { status: 503 });
  const email = normalizeEmail((await request.json()).email);
  const db = await getDatabase();
  const user = await db.collection("users").findOne({ email });
  if (user && process.env.RESEND_API_KEY) {
    const recent = await db.collection("password_resets").findOne({ userId: user._id, createdAt: { $gt: new Date(Date.now() - 60 * 1000) } });
    if (recent) return Response.json({ ok: true, message: "If that account exists, a reset link has been sent." });
    const token = randomBytes(32).toString("hex");
    const tokenHash = createHash("sha256").update(token).digest("hex");
    await db.collection("password_resets").insertOne({ userId: user._id, tokenHash, expiresAt: new Date(Date.now() + 30 * 60 * 1000), consumed: false, createdAt: new Date() });
    const origin = process.env.APP_URL || new URL(request.url).origin;
    const resetUrl = `${origin}/?reset=${encodeURIComponent(token)}`;
    try {
      const resend = new Resend(process.env.RESEND_API_KEY);
      await resend.emails.send({
        from: process.env.RESEND_FROM || "The Waffle Point <onboarding@resend.dev>",
        to: email,
        subject: "Reset your The Waffle Point password",
        html: `<div style="font-family:Arial,sans-serif;max-width:520px"><h2>The Waffle Point</h2><p>Use the button below to reset your password. This link expires in 30 minutes.</p><p><a href="${resetUrl}" style="display:inline-block;background:#355c40;color:white;padding:12px 18px;border-radius:8px;text-decoration:none">Reset password</a></p><p>If you did not request this, you can ignore this email.</p></div>`,
      });
    } catch {
      // Keep the response generic so an email address cannot be probed.
    }
  }
  return Response.json({ ok: true, message: "If that account exists, a reset link has been sent." });
}
