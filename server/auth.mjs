import {
  randomBytes,
  scrypt as scryptCb,
  timingSafeEqual,
  createHash,
} from "node:crypto";
import { promisify } from "node:util";
const scrypt = promisify(scryptCb);
export const hash = (value) => createHash("sha256").update(value).digest("hex");
export const token = () => randomBytes(32).toString("hex");
export async function passwordHash(value) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${(await scrypt(value, salt, 64)).toString("hex")}`;
}
export async function passwordMatches(value, stored) {
  const [salt, expected] = (stored || "none:" + "0".repeat(128)).split(":");
  const actual = await scrypt(value, salt, 64);
  return timingSafeEqual(actual, Buffer.from(expected, "hex"));
}
export function publicUser(row) {
  if (!row) return null;
  const { password, balance, createdAt, ...user } = row;
  return {
    ...user,
    tokensBalance: balance,
    referralCode: `TIAO-${user.id.slice(0, 8)}`,
  };
}
