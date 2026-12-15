import "./env";
import fs from "fs";
import path from "path";
import { pool } from "../lib/db";

async function main() {
  const sql = fs.readFileSync(path.join(process.cwd(), "db", "schema.sql"), "utf8");
  await pool().query(sql);
  console.log("✔ Schema applied");
  await pool().end();
}
main().catch((e) => { console.error(e); process.exit(1); });
