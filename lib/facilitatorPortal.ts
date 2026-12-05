import "server-only";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createAdminDatabase } from "./admin";
import { createAuthClient } from "./supabase/server";

export const facilitatorPath = "/facilitator";
export const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function requireFacilitator() {
  await connection();
  const auth = await createAuthClient();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) redirect("/facilitator/login");
  const database = createAdminDatabase();
  const { data: profile, error } = await database.from("facilitator_profiles")
    .select("display_name,legal_name,payment_email,cleared_to_deliver,payment_setup_complete")
    .eq("user_id", user.id).eq("active", true).maybeSingle();
  if (error) throw new Error("Could not verify facilitator access.");
  if (!profile) redirect("/facilitator/login?state=access");
  return { user, profile, auth, database };
}

export const workLabels: Record<string, string> = {
  training: "Paid training", preparation: "Session preparation", delivery: "Session delivery",
};

export function duration(minutes: number) {
  return `${Math.floor(minutes / 60)} hr ${minutes % 60} min`;
}
