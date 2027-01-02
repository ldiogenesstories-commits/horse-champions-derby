// Sam's words wiggle a little: each letter bobs and tilts, a beat after the one before it.
// Letters are grouped by word, so lines still break between words.

/** Japanese has no spaces: ask the browser where its words are, keeping punctuation with them. */
function words(text: string): string[] {
  if (!/[\u3040-\u30ff\u4e00-\u9fff]/.test(text) || !('Segmenter' in Intl)) return text.split(/( )/);
  const out: string[] = [];
  for (const s of new Intl.Segmenter('ja', { granularity: 'word' }).segment(text)) {
    if (!s.isWordLike && s.segment !== ' ' && out.length) out[out.length - 1] += s.segment;
    else out.push(s.segment);
  }
  return out;
}

const span = (name: string, text = ''): HTMLSpanElement => {
  const el = document.createElement('span');
  el.className = name;
  el.textContent = text;
  return el;
};

export function wiggle(el: Element, text: string): void {
  // Screen readers get the sentence whole; the moving letters are for the eyes.
  const shown = span('tour-said');
  shown.setAttribute('aria-hidden', 'true');
  let n = 0;
  for (const word of words(text)) {
    if (word === ' ') { shown.append(' '); continue; }
    const group = span('tour-word');
    for (const letter of word) {
      const l = span('tour-letter', letter);
      l.style.animationDelay = `${(-0.082 * n++).toFixed(3)}s`;
      group.append(l);
    }
    shown.append(group);
  }
  el.replaceChildren(span('tour-spoken', text), shown);
}
