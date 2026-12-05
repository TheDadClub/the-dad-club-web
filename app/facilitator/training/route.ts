import { readFile } from "node:fs/promises";
import { redirect } from "next/navigation";
import { trainingActor } from "../../../lib/trainingServer";

export async function GET() {
  if(!await trainingActor())redirect("/facilitator/login");
  const html=await readFile(process.cwd()+"/facilitator-course/course.html","utf8");
  const origin=new URL(process.env.SUPABASE_URL!).origin;
  return new Response(html,{headers:{
    "Content-Type":"text/html; charset=utf-8","Cache-Control":"private, no-store",
    "X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer",
    "X-Content-Type-Options":"nosniff",
    "Content-Security-Policy":`default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'self' ${origin}; frame-ancestors 'self'; base-uri 'none'; form-action 'none'`,
  }});
}
