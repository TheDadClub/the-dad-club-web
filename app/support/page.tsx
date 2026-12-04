export const metadata = { title: "Support | The Dad Club" };

export default function Page() {
  return <div className="min-h-screen bg-[#F4F0E5] text-[#173A2C] [color-scheme:light]"><main className="mx-auto max-w-2xl space-y-6 p-6 text-[#173A2C]">
    <p className="font-bold uppercase">The Dad Club</p>
    <h1 className="text-3xl font-black">Find support</h1>
    <p>You don’t have to wait for the next session to ask for help. A GP can help you work out what support might fit.</p>
    <p>If someone is in immediate danger in Australia, call <a href="tel:000" className="font-bold underline">000</a>.</p>
    <ul className="list-disc space-y-3 pl-6">
      <li><a className="underline" href="https://www.panda.org.au/get-support/support-dads">PANDA: support for expecting and new dads</a></li>
      <li><a className="underline" href="https://1800respect.org.au/">1800RESPECT: domestic, family and sexual violence support</a></li>
      <li><a className="underline" href="https://www.healthdirect.gov.au/healthcare-and-services/mental-health">Healthdirect: mental health services and options</a></li>
      <li><a className="underline" href="https://www.healthdirect.gov.au/healthy-living/emotional-wellbeing/talking-to-your-doctor-gp-about-mental-health">Healthdirect: talking to your GP about mental health</a></li>
    </ul>
  </main></div>;
}
