import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "../lib/admin";
import { getCapStock } from "../lib/capInventory";

async function saveCapStock(form: FormData) {
  "use server";
  const { database } = await requireAdmin();
  const count = form.get("units");
  if (typeof count !== "string" || !/^\d{1,6}$/.test(count) || Number(count) > 100000) {
    redirect("/admin/orders?capStock=invalid");
  }
  const { error } = await database.rpc("set_cap_stock", { p_units: Number(count) });
  if (error) redirect("/admin/orders?capStock=failed");
  revalidatePath("/hat");
  revalidatePath("/purchase");
  redirect("/admin/orders?capStock=saved");
}

export default async function CapStockPanel({ result }: { result?: string | string[] }) {
  await requireAdmin();
  const { stock, unavailable } = await getCapStock();

  return (
    <section className="mx-auto max-w-6xl px-5 pt-8 text-[#173A2C]" aria-labelledby="cap-stock-title">
      <div className="space-y-3 rounded-2xl border border-[#173A2C]/15 bg-[#FBF8F0] p-5">
        <h2 id="cap-stock-title" className="text-xl font-black">Cap stock</h2>
        {unavailable ? <p role="alert">Couldn’t load cap stock.</p> : <>
          {stock ? <p><strong>{stock.available}</strong> available to sell · <strong>{stock.waiting}</strong> paid orders waiting for stock</p>
            : <p>Enter the opening count to start tracking stock.</p>}
          {stock && stock.available < 10 && (
            <p className="font-bold">Reorder needed · ORTC: charlie@ortc.com.au</p>
          )}
          <p className="text-sm">Supplier emails are off.</p>
          <form action={saveCapStock} className="flex flex-wrap items-end gap-3">
            <label className="grid gap-1 text-sm font-bold">Unallocated caps on hand
              <input name="units" type="number" min={0} max={100000} step={1} required
                defaultValue={stock?.units} className="w-40 rounded-lg border px-3 py-2" />
            </label>
            <button className="rounded-full bg-[#173A2C] px-5 py-2.5 text-sm font-bold text-white">Save stock</button>
          </form>
          <p className="text-sm">Include caps held for current checkouts. Exclude caps already set aside for paid orders, including orders placed before tracking began. Newly available caps go to waiting orders first.</p>
          {result === "saved" && <p role="status">Cap stock saved.</p>}
          {result === "invalid" && <p role="alert">Enter a whole number from 0 to 100,000.</p>}
          {result === "failed" && <p role="alert">Stock couldn’t be saved. Check that the count covers caps held by open checkouts, then try again.</p>}
        </>}
      </div>
    </section>
  );
}
