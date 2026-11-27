"use client";
export default function PrintButton() {
  return <button onClick={() => print()} className="rounded border px-3 py-1 print:hidden">Print / Save PDF</button>;
}
