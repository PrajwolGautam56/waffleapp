import { randomUUID } from "crypto";
import { getSession, isCloudConfigured } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";

export async function GET() {
  if (!isCloudConfigured()) return Response.json({ error: "Server configuration is incomplete" }, { status: 503 });
  if (!(await getSession())) return Response.json({ error: "Authentication required" }, { status: 401 });
  const vendors = await (await getDatabase()).collection("vendors").find({}).sort({ name: 1 }).toArray();
  return Response.json({ vendors: vendors.map(({ _id, ...vendor }) => ({ ...vendor, _id: _id.toString() })) });
}

export async function POST(request: Request) {
  if (!(await getSession())) return Response.json({ error: "Authentication required" }, { status: 401 });
  const body = await request.json();
  const name = String(body.name || "").trim();
  if (name.length < 2) return Response.json({ error: "Vendor name is required" }, { status: 400 });
  const vendor = { id: randomUUID(), name, phone: String(body.phone || "").trim().slice(0, 30), note: String(body.note || "").trim().slice(0, 300), createdAt: new Date().toISOString() };
  await (await getDatabase()).collection("vendors").insertOne(vendor);
  return Response.json(vendor, { status: 201 });
}
