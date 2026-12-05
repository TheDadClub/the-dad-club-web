"use server";
import { redirect } from "next/navigation";
import { createAuthClient } from "../../lib/supabase/server";
import { requireFacilitator, uuid } from "../../lib/facilitatorPortal";

function field(f: FormData, name: string) {
  const v = f.get(name);
  return typeof v === "string" ? v.trim() : "";
}

export async function facilitatorSignIn(f: FormData) {
  const email = field(f, "email");
  const password = f.get("password");
  if (!email || email.length > 254 || typeof password !== "string" || !password || password.length > 256) {
    redirect("/facilitator/login?state=failed");
  }
  const auth = await createAuthClient();
  const { error } = await auth.auth.signInWithPassword({ email, password });
  redirect(error ? "/facilitator/login?state=failed" : "/facilitator");
}

export async function facilitatorSignOut() {
  const auth = await createAuthClient();
  await auth.auth.signOut({ scope: "local" });
  redirect("/facilitator/login");
}

export async function saveTime(f: FormData) {
  const { auth } = await requireFacilitator();
  const action = field(f,"action"), id = field(f,"id"), session = field(f,"session");
  const date = field(f,"date"), category = field(f,"category"), note = field(f,"note");
  const minutes = Number(field(f,"minutes"));
  if (!["add","remove","submit"].includes(action) || (action !== "add" && !uuid.test(id))
    || (action === "add" && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isInteger(minutes)
      || minutes < 1 || minutes > 1440 || note.length > 150 || (session && !uuid.test(session))))) {
    redirect("/facilitator?view=timesheets&state=invalid");
  }
  const { error } = await auth.rpc("facilitator_sheet_change", {
    p_action: action, p_id: id || null, p_date: date || null, p_category: category || null,
    p_minutes: action === "add" ? minutes : null, p_session: session || null, p_note: note,
  });
  redirect(`/facilitator?view=timesheets&state=${error ? "invalid" : "saved"}`);
}

export async function updatePaymentProfile(f: FormData) {
  const { user, database } = await requireFacilitator();
  const legal = field(f,"legal_name"), email = field(f,"payment_email").toLowerCase();
  if (!legal || legal.length > 150 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    redirect("/facilitator?view=profile&state=invalid");
  }
  const { error } = await database.from("facilitator_profiles")
    .update({ legal_name: legal, payment_email: email, payment_setup_complete: false })
    .eq("user_id",user.id).eq("active",true);
  redirect(`/facilitator?view=profile&state=${error ? "invalid" : "saved"}`);
}
