"use client";

// Shown when a page or a save breaks part-way, for any reason. Typed text is kept (components/Drafts.tsx).
export default function ErrorPage() {
  const hi = typeof document !== "undefined" && document.documentElement.lang === "hi";
  return (
    <main className="shell space-y-4 py-16">
      <h1 className="text-2xl font-extrabold text-pine-900">{hi ? "कुछ गड़बड़ हो गई" : "That didn't go through"}</h1>
      <p className="max-w-md text-gray-700">{hi ? "पेज दोबारा खोलें और कोशिश करने से पहले जाँच लें। जो आपने लिखा था, वह इस डिवाइस पर रखा है।" : "Reload the page and check before trying again. What you typed is kept on this device."}</p>
      <button type="button" className="btn-primary h-11 px-5" onClick={() => location.reload()}>{hi ? "दोबारा खोलें" : "Reload"}</button>
    </main>
  );
}
