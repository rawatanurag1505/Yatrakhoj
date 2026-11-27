import { MagnifyingGlass } from "@phosphor-icons/react/dist/ssr";

// Plain GET form to /search: works without JS
export default function SearchBar({ q = "", big = false }: { q?: string; big?: boolean }) {
  return (
    <form action="/search" role="search" className={`flex items-center gap-2 rounded-full border border-gray-300 bg-white p-1.5 shadow-[0_18px_40px_-28px_oklch(30%_0.04_60/0.5)] focus-within:border-pine-500 ${big ? "pl-5" : "pl-4"}`}>
      <MagnifyingGlass size={big ? 20 : 18} className="shrink-0 text-gray-400" />
      <label htmlFor={big ? "q-big" : "q"} className="sr-only">Search</label>
      <input id={big ? "q-big" : "q"} name="q" defaultValue={q} placeholder="Homestay in Chopta, taxi to Kedarnath, trek guide…"
        className={`min-w-0 flex-1 !border-0 !bg-transparent !shadow-none !outline-none ${big ? "h-12 text-base" : "h-10 text-[15px]"}`} />
      <button className={`btn-primary ${big ? "h-12 px-6" : "h-10"}`}>Search</button>
    </form>
  );
}
