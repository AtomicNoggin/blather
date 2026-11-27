const segmenter =
  typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    : null;

export function characterGuidance(value: string, minimum: number, maximum: number) {
  const count = segmenter ? Array.from(segmenter.segment(value)).length : Array.from(value).length;
  const warning = count < minimum ? 'below' : count > maximum ? 'above' : null;
  return { count, warning };
}
