import bcrypt from "bcryptjs";
import { MongoClient } from "mongodb";

const required = ["MONGODB_URI", "SEED_ADMIN_NAME", "SEED_ADMIN_EMAIL", "SEED_ADMIN_PASSWORD"];
for (const key of required) if (!process.env[key]) throw new Error(`${key} is required`);

const client = new MongoClient(process.env.MONGODB_URI);
await client.connect();
const db = client.db(process.env.MONGODB_DB || "the_waffle_point");
const now = new Date();
const email = process.env.SEED_ADMIN_EMAIL.trim().toLowerCase();
const partnerId = "prajwol";

await db.collection("users").createIndex({ email: 1 }, { unique: true });
await db.collection("password_resets").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
await db.collection("transactions").createIndex({ date: -1, createdAt: -1 });
await db.collection("accounts").createIndex({ id: 1 }, { unique: true });
await db.collection("vendors").createIndex({ id: 1 }, { unique: true });

await db.collection("users").updateOne(
  { email },
  { $set: { name: process.env.SEED_ADMIN_NAME, email, passwordHash: await bcrypt.hash(process.env.SEED_ADMIN_PASSWORD, 12), role: "admin", partnerId, updatedAt: now }, $setOnInsert: { createdAt: now } },
  { upsert: true },
);

const accounts = [
  { id: "counter", name: "Office Counter", type: "counter", openingBalance: 0 },
  { id: "wallet-prajwol", name: "Prajwol's Wallet", type: "partner", ownerId: partnerId, openingBalance: 0 },
  { id: "bank", name: "Business Bank", type: "bank", openingBalance: 0 },
  { id: "esewa", name: "eSewa / QR", type: "digital", openingBalance: 0 },
];
for (const account of accounts) await db.collection("accounts").updateOne({ id: account.id }, { $setOnInsert: { ...account, createdAt: now } }, { upsert: true });

await client.close();
process.stdout.write("Admin account and business accounts are ready.\n");
