import "server-only";
import { connection } from "next/server";
import { createAdminDatabase } from "./admin";
import { isCapPreorder } from "./capDispatch";

export async function getCapStock() {
  await connection();
  const { data, error } = await createAdminDatabase().rpc("get_cap_stock");
  if (error) return { stock: null, unavailable: true };
  return { stock: data as { units: number; available: number; waiting: number } | null, unavailable: false };
}

export async function isCapPreorderForSale() {
  const { stock, unavailable } = await getCapStock();
  return unavailable || (stock ? stock.available === 0 : isCapPreorder());
}
