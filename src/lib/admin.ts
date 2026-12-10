import "server-only";
import { isAdminOwner, parseAdminWallets } from "./admin-policy";
import { readOwner } from "./session";

/** True for local development or a verified admin wallet session. */
export async function isAdmin(): Promise<boolean> {
  return isAdminOwner(await readOwner(), {
    dev: process.env.NODE_ENV === "development",
    wallets: parseAdminWallets(process.env.TIDAL_ADMIN_WALLETS),
  });
}
