// Blog authors: the social links are stored as JSON {network: https address}; only these networks and https addresses are kept.
export const NETWORKS = [["instagram", "Instagram"], ["facebook", "Facebook"], ["x", "X (Twitter)"], ["youtube", "YouTube"], ["linkedin", "LinkedIn"], ["website", "Website"]] as const;
export type Links = Partial<Record<(typeof NETWORKS)[number][0], string>>;

const https = (u: unknown) => { try { const x = new URL(String(u).trim()); return x.protocol === "https:" ? x.href : null; } catch { return null; } };

export function parseLinks(json: string): Links {
  try {
    const v = JSON.parse(json || "{}") as Record<string, unknown>;
    return Object.fromEntries(NETWORKS.flatMap(([k]) => { const u = https(v[k]); return u ? [[k, u]] : []; }));
  } catch { return {}; }
}
// from the admin form: one field per network, named link_<network>
export const linksFromForm = (f: FormData) => JSON.stringify(parseLinks(JSON.stringify(Object.fromEntries(NETWORKS.map(([k]) => [k, f.get("link_" + k)])))));
