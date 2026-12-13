import { MagnifyingGlass } from "@phosphor-icons/react/dist/ssr";
import SearchBox from "./SearchBox";
import { tr, type Lang } from "@/lib/i18n";
import { localize } from "@/lib/langurl";

// Plain GET form to /search: works without JS
export default function SearchBar({ q = "", big = false, lang = "en", id = big ? "q-big" : "q" }: { q?: string; big?: boolean; lang?: Lang; id?: string }) {
  return (
    <form action={localize(lang, "/search")} role="search" className={`flex items-center gap-2 rounded-2xl border border-gray-300 bg-white p-2 text-ink focus-within:border-pine-500 ${big ? "pl-5 shadow-[0_20px_50px_rgba(0,0,0,0.2)]" : "pl-4"}`}>
      <MagnifyingGlass size={big ? 20 : 18} className="shrink-0 text-gray-400" />
      <label htmlFor={id} className="sr-only">{tr(lang, "Search")}</label>
      <SearchBox key={q} id={id} q={q} lang={lang} placeholder={tr(lang, "Homestay in Chopta, taxi to Kedarnath, trek guide…")}
        className={`w-full !border-0 !bg-transparent !shadow-none !outline-none ${big ? "h-12 text-base" : "h-10 text-[15px]"}`} />
      <button className={`btn-primary ${big ? "h-12 px-6" : "h-10"}`}>{tr(lang, "Search")}</button>
    </form>
  );
}
