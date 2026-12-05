import { Suspense } from "react";
import { facilitatorSignIn, facilitatorSignOut } from "../actions";
export const metadata = { title: "Facilitator sign-in | The Dad Club", robots: { index: false, follow: false } };

async function Login({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  const { state } = await searchParams;
  return <main className="min-h-screen bg-[#F4F0E5] p-6 text-[#173A2C]">
    <section className="mx-auto mt-16 max-w-md rounded-3xl border border-[#173A2C]/15 bg-[#FBF8F0] p-8">
      <p className="font-black">THE DAD CLUB <span className="text-[#C96632]">→</span></p>
      <h1 className="my-5 text-4xl font-black tracking-tight">Facilitator sign-in</h1>
      <p className="mb-5">Use the account set up for you by The Dad Club.</p>
      {state === "failed" && <p role="alert">Couldn’t sign in. Check your details and try again.</p>}
      {state === "access" && <><p role="alert">This account doesn’t have facilitator access.</p>
        <form action={facilitatorSignOut}><button className="mt-2 underline">Sign out</button></form></>}
      <form action={facilitatorSignIn} className="mt-4 grid gap-4">
        <label className="grid gap-1">Email<input className="rounded-lg border p-3" name="email" autoComplete="username" type="email" maxLength={254} required /></label>
        <label className="grid gap-1">Password<input className="rounded-lg border p-3" name="password" autoComplete="current-password" type="password" required /></label>
        <button className="rounded-full bg-[#173A2C] p-3 font-bold text-white">Sign in</button>
      </form>
    </section>
  </main>;
}
export default function Page(props: { searchParams: Promise<{ state?: string }> }) {
  return <Suspense fallback={<p className="p-6">Loading sign-in…</p>}><Login {...props} /></Suspense>;
}
