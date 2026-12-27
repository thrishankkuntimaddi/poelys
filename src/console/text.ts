/** Split edited text into a clean list: trimmed, no empty entries, at most `max`. */
export const parseList = (text: string, split: RegExp, max = Infinity) =>
  text.split(split).map((s) => s.trim()).filter(Boolean).slice(0, max);
