/** Words that open a choice: "on attaque", "à gauche", "le pont", "l'auberge". */
const SUBJECT = /^(on|nous|je|tu|il|elle|ils|elles|vous|j['’].*)$/i;
const LINK = /^(à|a|au|aux|le|la|les|un|une|du|de|des|par|vers|dans|sur|sous|chez|avec|sans|en|pour|ce|cette|ces|[ld]['’].*)$/i;
/** Infinitives: "tuer le chef ou fuir", "ou le libérer". */
const VERB = /^(?!(mer|fer|hiver|enfer|père|mère|frère|arbre|pierre|terre)$)(?:[sld]['’])?\p{L}+(er|ir|(?<!è)re)$/iu;

const last = (list: string[], ok: (w: string) => boolean) => list.map(ok).lastIndexOf(true);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The two answers written in the question ("à gauche ou à droite ?"), or null for a plain yes/no question. */
export function choicesOf(question: string): [string, string] | null {
  const m = question.match(/^(.*)\s+ou(?:\s+(?:bien|plutôt|alors))?\s+(.+)$/i);
  if (!m) return null;
  const right = m[2].split(/[?!.,;:]/)[0].trim();
  const words = (m[1].split(/[?!.,;:]/).pop() ?? "").trim().split(/\s+/).filter(Boolean);
  if (!right || !words.length || /^(pas|non)\b/i.test(right)) return null;
  const r = right.split(/\s+/);

  // The first answer starts at the word that mirrors how the second one starts.
  const verb = VERB.test(r[0]) || (/^(le|la|les|se|ne|y|en)$/i.test(r[0]) && VERB.test(r[1] ?? ""));
  let start = verb ? last(words, (w) => VERB.test(w)) : -1;
  if (start >= 0) return [cap(words.slice(start).join(" ")), cap(right)];
  start = last(words, (w) => w.toLowerCase() === r[0].toLowerCase());
  const kind = [SUBJECT, LINK].find((k) => k.test(r[0]));
  if (start < 0 && kind) {
    start = last(words, (w) => kind.test(w));
    while (kind === LINK && start > 0 && LINK.test(words[start - 1])) start--;
  }
  if (start < 0 || (start === words.length - 1 && r.length > 1 && !/['’]/.test(words[start]))) start = Math.max(0, words.length - r.length);
  return [cap(words.slice(start).join(" ")), cap(right)];
}
