/**
 * Emoji search in Search Applications (as in Raycast): type `emoji`, press Return, then a name or a
 * keyword. Copaste supplies its own emoji list as { id, emoji, name, keywords } and the IDs used most
 * recently, newest first. With nothing typed, recent emoji come first and the rest follow in
 * Unicode's order. Otherwise every typed word has to start a word of the name or keywords. The name
 * itself comes first, then a name that starts with what was typed, then whole words, then the start
 * of a word; among equal matches a recent one comes first, then Unicode's order. Case and accents
 * are ignored, a `:shortcode:` works without its colons, and an emoji itself finds its own entry.
 */

const LIMIT = 100;
const LETTERS = { ß: 'ss', æ: 'ae', ð: 'd', ø: 'o', þ: 'th', đ: 'd', ı: 'i', ł: 'l', œ: 'oe' };

function fold(text) {
  return text
    .normalize('NFKD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[æðđıłøœßþ]/g, letter => LETTERS[letter])
    .replace(/[’']/g, '');
}

const words = text =>
  fold(text)
    .split(/[^\p{L}\p{N}+]+/u)
    .filter(Boolean);

/** Lower is better; null when a typed word starts no word of the emoji. */
function rank(candidate, phrase, typed) {
  const name = fold(candidate.name);
  if (name === phrase) return 0;
  const nameWords = words(candidate.name);
  const allWords = nameWords.concat(words(candidate.keywords));
  if (!typed.every(word => allWords.some(other => other.startsWith(word)))) return null;
  if (name.startsWith(phrase)) return 1;
  if (typed.every(word => allWords.includes(word))) return 2;
  if (typed.every(word => nameWords.some(other => other.startsWith(word)))) return 3;
  return 4;
}

globalThis.copastePlugin = {
  query(query, emoji, recent) {
    const recency = new Map(recent.map((id, index) => [id, index]));
    const raw = query.trim();
    if (!raw) {
      const recentFirst = recent.filter(id => emoji.some(candidate => candidate.id === id));
      const rest = emoji.filter(candidate => !recency.has(candidate.id)).map(candidate => candidate.id);
      return recentFirst.concat(rest).slice(0, LIMIT);
    }
    const itself = emoji.find(candidate => candidate.emoji === raw || candidate.emoji.replace(/️/g, '') === raw);
    if (itself) return [itself.id];

    const phrase = fold(raw.replace(/^:+|:+$/g, ''))
      .replace(/[_\s]+/g, ' ')
      .trim();
    const typed = words(phrase);
    if (!typed.length) return [];
    const order = (id, index) => [recency.get(id) ?? Infinity, index];
    return emoji
      .flatMap((candidate, index) => {
        const score = rank(candidate, phrase, typed);
        return score === null ? [] : [{ id: candidate.id, key: [score, ...order(candidate.id, index)] }];
      })
      .sort((a, b) => a.key[0] - b.key[0] || a.key[1] - b.key[1] || a.key[2] - b.key[2])
      .slice(0, LIMIT)
      .map(match => match.id);
  },
};
