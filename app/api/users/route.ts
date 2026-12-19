import { getSession } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";

export async function GET() {
  const session = await getSession();
  if (!session) return Response.json({ error: "Authentication required" }, { status: 401 });
  const db = await getDatabase();
  const users = await db.collection("users").find({}, { projection: { passwordHash: 0 } }).sort({ createdAt: 1 }).toArray();
  return Response.json({ users: users.map((user) => ({ id: user._id.toString(), name: user.name, email: session.role === "admin" ? user.email : undefined, role: user.role, partnerId: user.partnerId })) });
}
