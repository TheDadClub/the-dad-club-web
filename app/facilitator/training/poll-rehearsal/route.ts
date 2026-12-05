import { redirect } from "next/navigation";
import { trainingActor } from "../../../../lib/trainingServer";

export async function GET() {
  if (!await trainingActor()) redirect("/facilitator/login");
  return new Response(`<!doctype html><html lang="en-AU"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Practice poll results | The Dad Club</title>
<style>body{background:#f4f0e5;color:#173a2c;font:clamp(18px,3vw,26px)/1.5 system-ui;margin:0}main{max-width:780px;margin:auto;padding:8vw}h1{line-height:1.1}li{margin:.5em 0}meter{display:block;width:100%}button{font:inherit;background:#173a2c;color:#fff;border:0;border-radius:24px;padding:.6em 1em;cursor:pointer}</style>
<main><p>Practice results · The Beginning · Room 1</p><h1>How are you feeling about becoming a dad?</h1><p>12 fictional votes</p>
<ul><li>Excited · 4<meter max="12" value="4" aria-label="Excited"></meter></li><li>Nervous · 2<meter max="12" value="2" aria-label="Nervous"></meter></li>
<li>A bit of both · 5<meter max="12" value="5" aria-label="A bit of both"></meter></li><li>Still figuring it out · 1<meter max="12" value="1" aria-label="Still figuring it out"></meter></li></ul>
<button type="button" id="return">Return to the practice slide</button></main>
<script>document.getElementById('return').onclick=()=>{window.opener?.focus();window.close();};</script></html>`, {
    headers: {
      "Content-Type":"text/html; charset=utf-8","Cache-Control":"private, no-store",
      "X-Robots-Tag":"noindex, nofollow","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer",
      "Content-Security-Policy":"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    },
  });
}
