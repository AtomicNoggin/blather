/**
 * Dependency-free HTML/MJML minifier usable in both Node and the browser.
 *
 * Strategy: a single forward token scan. Everything except *inter-tag text
 * whitespace* is copied byte-for-byte verbatim (tags, comments, CDATA, PIs,
 * `pre` bodies). We only ever *reduce whitespace runs* inside plain text, and
 * we additionally compress CSS inside <style> and the bodies of legacy
 * conditional comments (which are themselves recursed as HTML fragments).
 *
 * Contract assumptions (enforced with a loud bail where cheap):
 * - No <script> or <textarea> (throws if found — protects the design).
 * - Comments are NEVER removed; any may be conditional or contain templating
 * (Liquid) that must survive intact.
 * - `pre` is fully opaque (whitespace is content).
 * - `style` whitespace + multiline comments are compressible, string/url aware.
 *
 * Design mirrors the plan we converged on: copy-verbatim-by-default, rewrite
 * only text gaps, barrier on comments/pre/self-closing (when XML mode is off
 * they're treated as opaque atoms anyway, so nothing fuses across them).
 */

export interface HtmlMinifyOptions {
  /** Treat input as XML/XHTML-family (MJML, SVG). Enables <name/> self-closing
   * atoms, CDATA/PI opaqueness, and case-sensitive pre/style matching. */
  xml?: boolean;
  /** Compress CSS inside <style> blocks. Default true. */
  compressStyle?: boolean;
  /** Compress whitespace inside conditional-comment bodies. Default true. */
  compressConditionals?: boolean;
}

const DEFAULT_OPTIONS: Required<Omit<HtmlMinifyOptions, 'xml'>> & { xml: boolean } = {
  xml: false,
  compressStyle: true,
  compressConditionals: true,
};

// Whitespace-run matcher built from char codes to avoid backslash-escape
// corruption in source: tab 9, LF 10, FF 12, CR 13, space 32.
const WS_RUN = new RegExp(`[${String.fromCharCode(9, 10, 12, 13, 32)}]+`, 'g');

// Matches a single top-level token in priority order. Each alternative maps to
// one of: CDATA, PI, comment (incl. abrupt-close `<!-->` and unclosed->EOF),
// downlevel revealed `<![if]>/<`, a tag (consumes quoted attr values so a `>`
// inside them cannot end it early), or a pre/style raw block.
function buildTokenRe(xml: boolean): RegExp {
  // raw block: <style|pre...>...</same>; style case-sensitivity follows mode.
  const rawBody = `<(style|pre|listing|xmp)((?:"[^"]*"|'[^']*'|\`[^\`]*\`|[^>])*)>([\\s\\S]*?)<\\/\\1\\s*>`;
  const tag = `<[^>]*?(?:(?:"[^"]*"|'[^']*'|\`[^\`]*\`)[^>]*?)*?\\/?>`;
  // simpler + spec-true comment: <!--... -->; abrupt <!-->; unclosed to EOF
  const commentTok = '<!--(?:[^]|>(?:[\\s\\S]*?<!\\[endif]-->)?|[\\s\\S]*?(?:-->|$))';
  const revealed = '<!\\[if[^\\]]*]>[\\s\\S]*?<!\\[endif]>';
  const cdata = '<!\\[CDATA\\[[\\s\\S]*?\\]\\]>';
  const pi = '<\\?[\\s\\S]*?\\?>';
  const src = xml
    ? `${cdata}|${pi}|${commentTok}|${revealed}|${rawBody}|${tag}`
    : `${commentTok}|${revealed}|${rawBody}|${tag}`;
  return new RegExp(src, 'gi');
}

/** Collapse one raw-text (gap between tokens) chunk of whitespace in plain HTML text. */
function collapseGap(text: string): string {
  if (!text) return text;
  return text.replace(WS_RUN, ' ').trim();
}

/** Compress CSS safely: string/url-aware, drops multiline comments */
function collapseCss(css: string): string {
  const QUOTED = /(\"(?:[^\"\\\\]|\\\\.)*\"|'(?:[^'\\\\]|\\\\.)*'|url\((?:[^)]*)\))/g;
  return css
    .replace(QUOTED, q => `\u0000${q}\u0000`) // quarantine strings & url(...)
    .replace(/\/\*[\s\S]*?\*\//g, '') // strip /* */ (quotes quarantined)
    .replace(/[ \t\r\n\f]+/g, ' ') // collapse whitespace runs
    .replace(/\s*([{}:;,>])\s*/g, '$1') // tidy structural punctuation
    .replace(/\0([^\0]*)\0/g, '$1'); // restore quarantined
}

/** True when the token opens a legacy hidden conditional. */
function isHiddenConditional(token: string): boolean {
  return /^<!--\[if\b/i.test(token);
}
/** True when token is a revealed-downlevel conditional wrapper. */
function isRevealedConditional(token: string): boolean {
  return /^<!\[if\b/i.test(token);
}

function balanced(token: string): boolean {
  const ifs = (token.match(/\[if\b/gi) || []).length;
  const ends = (token.match(/\[endif\b/gi) || []).length;
  return ifs === ends && ifs > 0;
}

/**
 * Main recursive driver. Returns a new string; copies verbatim except text gaps,
 * CSS in style, and bodies of well-balanced legacy conditionals.
 */
export function minifyHtml(source: string, options: HtmlMinifyOptions = {}): string {
  const opts = { ...DEFAULT_OPTIONS, ...options };

  // Guard the contract assumptions; cheap and definitive.
  if (/<script\b/i.test(source) || /<textarea\b/i.test(source)) {
    throw new Error(
      'minifyHtml: <script> or <textarea> detected; this minifier assumes neither exists.'
    );
  }

  return _minify(source, opts);
}

function _minify(src: string, opts: typeof DEFAULT_OPTIONS): string {
  if (src === '' || src == null) return src;
  const tokenRe = buildTokenRe(opts.xml);
  const out: string[] = [];
  let last = 0;
  let m: RegExpExecArray | null;

  // reset global regex state
  tokenRe.lastIndex = 0;

  while ((m = tokenRe.exec(src)) !== null) {
    // copy the gap (plain text) before this token, with whitespace collapse
    if (m.index > last) {
      out.push(collapseGap(src.slice(last, m.index)));
    }
    const tok = m[0];
    const end = m.index + tok.length;

    // ---- conditional bodies (recursed as HTML; markers preserved) ----
    if (isHiddenConditional(tok) && opts.compressConditionals && balanced(tok)) {
      out.push(compressHiddenConditional(tok, opts));
      last = end;
      continue;
    }
    if (isRevealedConditional(tok) && opts.compressConditionals && balanced(tok)) {
      out.push(compressRevealedConditional(tok, opts));
      last = end;
      continue;
    }

    // ---- pre / listing / xmp / style raw blocks ----
    if (/^<(style|pre|listing|xmp)\b/i.test(tok)) {
      out.push(handleRawBlock(tok, opts));
      last = end;
      continue;
    }

    // ---- everything else: tags, comments, cdata, pi -> verbatim ----
    if (/[a-zA-Z]/.test(tok[1])) {
      out.push(tok.replace(WS_RUN, ' '));
    } else {
      out.push(tok);
    }
    last = end;
  }

  if (last < src.length) out.push(collapseGap(src.slice(last)));
  return out.join('');
}

/** <style> compresses (CSS-aware, if enabled); <pre>/<listing>/<xmp> opaque. */
function handleRawBlock(tok: string, opts: typeof DEFAULT_OPTIONS): string {
  const openEnd = indexOfFirstUnquotedGt(tok, tok.indexOf('>'));
  const innerStart = openEnd + 1;
  const closeIdx = tok.toLowerCase().lastIndexOf('</');
  if (closeIdx <= 0) return tok; // unclosed → verbatim fail-open
  const inner = tok.slice(innerStart, closeIdx);
  const head = tok.slice(0, innerStart);
  const tail = tok.slice(closeIdx);

  if (/^<style/i.test(head) && opts.compressStyle) {
    return head + collapseCss(inner) + tail;
  }
  return tok; // pre/listing/xmp → fully verbatim
}

/** Find the '>' that ends the start tag, skipping quoted attribute values. */
function indexOfFirstUnquotedGt(tok: string, from: number): number {
  // start tag begins at index 0 '<'; skip to first tag-name boundary
  let i = from;
  let q: string | null = null;
  while (i < tok.length) {
    const c = tok[i];
    if (q) {
      if (c === q) q = null;
    } else if (c === '"' || c === "'" || c === '`') {
      q = c;
    } else if (c === '>') {
      return i;
    }
    i++;
  }
  return from; // not found (shouldn't happen) → fall back
}

function compressHiddenConditional(tok: string, opts: typeof DEFAULT_OPTIONS): string {
  // `<!--[if...]> BODY <![endif]-->`
  const open = tok.indexOf('>');
  const closeOpen = tok.lastIndexOf('<![endif]-->');
  if (open < 0 || closeOpen < 0) return tok; // fail-open
  const prefix = tok.slice(0, open + 1); // keep verbatim
  const suffix = tok.slice(closeOpen); // '<![endif]-->'
  const body = tok.slice(open + 1, closeOpen);
  // recurse body as HTML with conditionals-on, but xml-off (legacy IE = HTML)
  const compressed = _minify(body, { ...opts, xml: false });
  return prefix + compressed + suffix;
}

function compressRevealedConditional(tok: string, opts: typeof DEFAULT_OPTIONS): string {
  // `<![if...]> BODY <![endif]>`
  const open = tok.indexOf('>');
  const closeOpen = tok.lastIndexOf('<![endif]>');
  if (open < 0 || closeOpen < 0) return tok; // fail-open
  const prefix = tok.slice(0, open + 1);
  const suffix = tok.slice(closeOpen); // '<![endif]>'
  const body = tok.slice(open + 1, closeOpen);
  const compressed = _minify(body, { ...opts, xml: false });
  return prefix + compressed + suffix;
}

export default minifyHtml;
