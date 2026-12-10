// SRCH-03: "केदारनाथ", "Kedarnath" and "Kedarnaath" should find the same place. Every word is reduced to a rough consonant skeleton
// (Devanagari to Latin first, then vowels, h, y and doubled letters dropped), so spellings that sound alike meet.
// ponytail: a sound-alike heuristic, not a dictionary; short words (under 3 consonants) are not matched this way to avoid false hits.
const CONS: Record<string, string> = { क: "k", ख: "k", ग: "g", घ: "g", ङ: "n", च: "c", छ: "c", ज: "j", झ: "j", ञ: "n", ट: "t", ठ: "t", ड: "d", ढ: "d", ण: "n", त: "t", थ: "t", द: "d", ध: "d", न: "n", प: "p", फ: "p", ब: "b", भ: "b", म: "m", य: "y", र: "r", ल: "l", व: "v", श: "s", ष: "s", स: "s", ह: "h", ड़: "d", ढ़: "d", ज़: "j", फ़: "p", क़: "k", ख़: "k", ग़: "g" };
export function skeleton(word: string) {
  let out = "";
  for (const ch of word.normalize("NFC").toLowerCase()) {
    if (CONS[ch]) out += CONS[ch];
    else if (ch === "ं" || ch === "ँ") out += "n";
    else if (/[a-z]/.test(ch)) out += ch;
    // vowels, matras, halant, nukta and everything else carry no consonant
  }
  return out.replace(/[aeiouhy]/g, "").replace(/[wv]/g, "v").replace(/[ckq]/g, "k").replace(/z/g, "j").replace(/f/g, "p").replace(/(.)\1+/g, "$1");
}
export const words = (s: string) => s.split(/[\s,.\-/()]+/).filter(Boolean);
// does every query word sound like some word of the text? Words with fewer than three consonants must match exactly.
export function soundsLike(query: string, text: string) {
  const have = words(text).map((w) => ({ w: w.toLowerCase(), s: skeleton(w) }));
  return words(query).every((q) => { const s = skeleton(q); return have.some((h) => h.w === q.toLowerCase() || (s.length >= 3 && (h.s === s || (s.length >= 4 && h.s.startsWith(s))))); });
}
