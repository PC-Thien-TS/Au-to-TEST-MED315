import { existsSync } from "node:fs";
import path from "node:path";

const envFile = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.resolve(process.cwd(), ".env");

if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

const username =
  process.env.MED315_USERNAME ||
  process.env.MED315_USER ||
  process.env.API_USER;
const password =
  process.env.MED315_PASSWORD ||
  process.env.MED315_PASS ||
  process.env.API_PASS;
const missing = [];

if (!username?.trim()) {
  missing.push("MED315_USERNAME (aliases: MED315_USER, API_USER)");
}
if (!password?.trim()) {
  missing.push("MED315_PASSWORD (aliases: MED315_PASS, API_PASS)");
}

if (missing.length > 0) {
  console.error(`Missing required MED315 credential variables: ${missing.join(", ")}`);
  process.exit(1);
}

console.log("MED315 credential pre-check passed.");
