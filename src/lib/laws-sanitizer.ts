export type SafeStyleMap = {
  color?: string;
  backgroundColor?: string;
  fontSize?: string;
  fontWeight?: string;
  fontStyle?: string;
  textDecoration?: string;
  textAlign?: 'right' | 'left' | 'center' | 'start' | 'end';
};

export type SafeLawNode =
  | { type: 'text'; text: string }
  | {
      type: 'element';
      tag: 'b' | 'strong' | 'i' | 'em' | 'u' | 's' | 'br' | 'div' | 'p' | 'span' | 'ul' | 'ol' | 'li' | 'blockquote';
      style?: SafeStyleMap;
      dir?: 'rtl' | 'ltr' | 'auto';
      children: SafeLawNode[];
    };

const VOID_TAGS = new Set(['br', 'hr', 'img', 'input', 'meta', 'link', 'area', 'base', 'col', 'embed', 'param', 'source', 'track', 'wbr']);
const BLOCKED_CONTAINER_TAGS = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'svg',
  'math',
  'noscript',
  'template',
  'textarea',
  'title',
]);

const ALLOWED_TAGS = new Set([
  'b',
  'strong',
  'i',
  'em',
  'u',
  's',
  'strike',
  'br',
  'div',
  'p',
  'span',
  'font',
  'ul',
  'ol',
  'li',
  'blockquote',
]);

const HEX_COLOR_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const RGB_COLOR_RE = /^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)$/i;
const NAMED_COLOR_RE = /^[a-z]{3,20}$/i;
const FONT_SIZE_RE = /^(\d{1,2}(?:\.\d{1,2})?)(px|rem|em|pt)$/i;

const LEGACY_FONT_SIZE_MAP: Record<string, string> = {
  '1': '12px',
  '2': '14px',
  '3': '16px',
  '4': '19px',
  '5': '23px',
  '6': '28px',
  '7': '34px',
};

function decodeHtmlEntities(input: string): string {
  return input.replace(/&(#x[0-9a-f]+|#\d+|nbsp|lt|gt|amp|quot|apos);/gi, (full, entity: string) => {
    const lower = entity.toLowerCase();
    if (lower === 'nbsp') return '\u00A0';
    if (lower === 'lt') return '<';
    if (lower === 'gt') return '>';
    if (lower === 'amp') return '&';
    if (lower === 'quot') return '"';
    if (lower === 'apos') return "'";
    if (lower.startsWith('#x')) {
      const code = Number.parseInt(lower.slice(2), 16);
      if (Number.isFinite(code) && code > 0 && code <= 0x10ffff) {
        try {
          return String.fromCodePoint(code);
        } catch {
          return full;
        }
      }
    } else if (lower.startsWith('#')) {
      const code = Number.parseInt(lower.slice(1), 10);
      if (Number.isFinite(code) && code > 0 && code <= 0x10ffff) {
        try {
          return String.fromCodePoint(code);
        } catch {
          return full;
        }
      }
    }
    return full;
  });
}

function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeColor(raw: string): string | undefined {
  const val = raw.trim();
  if (!val) return undefined;
  if (HEX_COLOR_RE.test(val) || RGB_COLOR_RE.test(val) || NAMED_COLOR_RE.test(val)) {
    return val;
  }
  return undefined;
}

function sanitizeFontSize(raw: string): string | undefined {
  const val = raw.trim().toLowerCase();
  const match = FONT_SIZE_RE.exec(val);
  if (!match) return undefined;
  const num = Number.parseFloat(match[1]);
  const unit = match[2];
  if (!Number.isFinite(num)) return undefined;
  if (unit === 'px' && (num < 10 || num > 54)) return undefined;
  if (unit === 'pt' && (num < 8 || num > 42)) return undefined;
  if ((unit === 'rem' || unit === 'em') && (num < 0.65 || num > 3.5)) return undefined;
  return `${num}${unit}`;
}

function sanitizeStyleAttr(rawStyle: string): SafeStyleMap | undefined {
  const result: SafeStyleMap = {};
  const declarations = rawStyle.split(';');
  for (const decl of declarations) {
    const colonIdx = decl.indexOf(':');
    if (colonIdx === -1) continue;
    const prop = decl.slice(0, colonIdx).trim().toLowerCase();
    const val = decl.slice(colonIdx + 1).replace(/!important/gi, '').trim();
    if (!val || /url\s*\(|expression\s*\(|javascript:/i.test(val)) continue;

    if (prop === 'color') {
      const c = sanitizeColor(val);
      if (c) result.color = c;
    } else if (prop === 'background-color') {
      const bg = sanitizeColor(val);
      if (bg && bg.toLowerCase() !== 'transparent') result.backgroundColor = bg;
    } else if (prop === 'font-size') {
      const fs = sanitizeFontSize(val);
      if (fs) result.fontSize = fs;
    } else if (prop === 'font-weight') {
      const lower = val.toLowerCase();
      if (lower === 'bold' || lower === 'bolder' || lower === 'normal' || /^(400|500|600|700|800|900)$/.test(lower)) {
        result.fontWeight = lower;
      }
    } else if (prop === 'font-style') {
      const lower = val.toLowerCase();
      if (lower === 'italic' || lower === 'normal') {
        result.fontStyle = lower;
      }
    } else if (prop === 'text-decoration' || prop === 'text-decoration-line') {
      const lower = val.toLowerCase();
      if (lower === 'underline' || lower === 'line-through' || lower === 'none') {
        result.textDecoration = lower;
      }
    } else if (prop === 'text-align') {
      const lower = val.toLowerCase();
      if (lower === 'right' || lower === 'left' || lower === 'center' || lower === 'start' || lower === 'end') {
        result.textAlign = lower;
      }
    }
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

function parseAttributes(rawAttrStr: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRegex = /([a-zA-Z0-9_-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match: RegExpExecArray | null;
  while ((match = attrRegex.exec(rawAttrStr)) !== null) {
    const name = match[1].toLowerCase();
    const value = match[2] ?? match[3] ?? match[4] ?? '';
    attrs[name] = decodeHtmlEntities(value);
  }
  return attrs;
}

function styleMapToCssString(style: SafeStyleMap | undefined): string {
  if (!style) return '';
  const parts: string[] = [];
  if (style.color) parts.push(`color:${style.color}`);
  if (style.backgroundColor) parts.push(`background-color:${style.backgroundColor}`);
  if (style.fontSize) parts.push(`font-size:${style.fontSize}`);
  if (style.fontWeight) parts.push(`font-weight:${style.fontWeight}`);
  if (style.fontStyle) parts.push(`font-style:${style.fontStyle}`);
  if (style.textDecoration) parts.push(`text-decoration:${style.textDecoration}`);
  if (style.textAlign) parts.push(`text-align:${style.textAlign}`);
  return parts.join(';');
}

export function parseLawsHtmlToAst(rawHtml: string): SafeLawNode[] {
  if (typeof rawHtml !== 'string' || rawHtml.length === 0) return [];

  // Strip HTML comments first
  const input = rawHtml.replace(/<!--[\s\S]*?-->/g, '');
  const root: { children: SafeLawNode[] } = { children: [] };
  const stack: Array<{
    rawTag: string;
    node: Extract<SafeLawNode, { type: 'element' }> | null;
    skipDepth: boolean;
  }> = [];

  let cursor = 0;
  let skipCounter = 0;

  const currentChildren = (): SafeLawNode[] => {
    for (let idx = stack.length - 1; idx >= 0; idx -= 1) {
      const target = stack[idx].node;
      if (target) return target.children;
    }
    return root.children;
  };

  while (cursor < input.length) {
    const lt = input.indexOf('<', cursor);
    if (lt === -1) {
      if (skipCounter === 0) {
        const text = decodeHtmlEntities(input.slice(cursor));
        if (text) currentChildren().push({ type: 'text', text });
      }
      break;
    }

    if (lt > cursor && skipCounter === 0) {
      const text = decodeHtmlEntities(input.slice(cursor, lt));
      if (text) currentChildren().push({ type: 'text', text });
    }

    const gt = input.indexOf('>', lt + 1);
    if (gt === -1) {
      if (skipCounter === 0) {
        const text = decodeHtmlEntities(input.slice(lt));
        if (text) currentChildren().push({ type: 'text', text });
      }
      break;
    }

    const tagContent = input.slice(lt + 1, gt).trim();
    cursor = gt + 1;

    if (!tagContent) continue;

    // Closing tag
    if (tagContent.startsWith('/')) {
      const closeName = tagContent.slice(1).trim().split(/\s+/)[0]?.toLowerCase() || '';
      if (!closeName) continue;
      for (let idx = stack.length - 1; idx >= 0; idx -= 1) {
        if (stack[idx].rawTag === closeName) {
          while (stack.length > idx) {
            const popped = stack.pop();
            if (popped?.skipDepth) {
              skipCounter = Math.max(0, skipCounter - 1);
            }
          }
          break;
        }
      }
      continue;
    }

    // Opening or self-closing tag
    const selfClosing = tagContent.endsWith('/');
    const cleaned = selfClosing ? tagContent.slice(0, -1).trim() : tagContent;
    const spaceIdx = cleaned.search(/\s/);
    const rawTag = (spaceIdx === -1 ? cleaned : cleaned.slice(0, spaceIdx)).toLowerCase();
    const attrStr = spaceIdx === -1 ? '' : cleaned.slice(spaceIdx + 1);

    if (!/^[a-z][a-z0-9-]*$/i.test(rawTag)) {
      continue;
    }

    if (BLOCKED_CONTAINER_TAGS.has(rawTag)) {
      if (!selfClosing && !VOID_TAGS.has(rawTag)) {
        const hasClosingTag = input.toLowerCase().includes(`</${rawTag}`, cursor);
        if (hasClosingTag) {
          skipCounter += 1;
          stack.push({ rawTag, node: null, skipDepth: true });
        }
      }
      continue;
    }

    if (skipCounter > 0) {
      continue;
    }

    if (!ALLOWED_TAGS.has(rawTag)) {
      if (!selfClosing && !VOID_TAGS.has(rawTag)) {
        stack.push({ rawTag, node: null, skipDepth: false });
      }
      continue;
    }

    const attrs = parseAttributes(attrStr);
    let normalizedTag: Extract<SafeLawNode, { type: 'element' }>['tag'] =
      rawTag === 'font'
        ? 'span'
        : rawTag === 'strike'
          ? 's'
          : (rawTag as Extract<SafeLawNode, { type: 'element' }>['tag']);

    let style = attrs.style ? sanitizeStyleAttr(attrs.style) : undefined;
    if (rawTag === 'font') {
      const merged: SafeStyleMap = { ...(style || {}) };
      if (attrs.color) {
        const c = sanitizeColor(attrs.color);
        if (c) merged.color = c;
      }
      if (attrs.size && LEGACY_FONT_SIZE_MAP[attrs.size.trim()]) {
        merged.fontSize = LEGACY_FONT_SIZE_MAP[attrs.size.trim()];
      }
      style = Object.keys(merged).length > 0 ? merged : undefined;
      normalizedTag = 'span';
    }

    let dir: 'rtl' | 'ltr' | 'auto' | undefined;
    if ((normalizedTag === 'div' || normalizedTag === 'p') && attrs.dir) {
      const d = attrs.dir.toLowerCase();
      if (d === 'rtl' || d === 'ltr' || d === 'auto') dir = d;
    }

    const elem: Extract<SafeLawNode, { type: 'element' }> = {
      type: 'element',
      tag: normalizedTag,
      ...(style ? { style } : {}),
      ...(dir ? { dir } : {}),
      children: [],
    };

    currentChildren().push(elem);

    if (!selfClosing && !VOID_TAGS.has(rawTag)) {
      stack.push({ rawTag, node: elem, skipDepth: false });
    }
  }

  return root.children;
}

function serializeNodes(nodes: SafeLawNode[]): string {
  let out = '';
  for (const node of nodes) {
    if (node.type === 'text') {
      out += escapeHtmlText(node.text);
      continue;
    }
    if (node.tag === 'br') {
      out += '<br>';
      continue;
    }
    const attrParts: string[] = [];
    const css = styleMapToCssString(node.style);
    if (css) {
      attrParts.push(`style="${escapeHtmlText(css)}"`);
    }
    if (node.dir) {
      attrParts.push(`dir="${node.dir}"`);
    }
    const attrSuffix = attrParts.length > 0 ? ` ${attrParts.join(' ')}` : '';
    out += `<${node.tag}${attrSuffix}>${serializeNodes(node.children)}</${node.tag}>`;
  }
  return out;
}

export function sanitizeLawsHtml(rawHtml: string): string {
  const ast = parseLawsHtmlToAst(rawHtml);
  return serializeNodes(ast);
}

function extractTextFromAst(nodes: SafeLawNode[]): string {
  let out = '';
  for (const node of nodes) {
    if (node.type === 'text') {
      out += node.text;
    } else if (node.tag === 'br') {
      out += '\n';
    } else {
      const inner = extractTextFromAst(node.children);
      out += inner;
      if (node.tag === 'div' || node.tag === 'p' || node.tag === 'li' || node.tag === 'blockquote') {
        out += '\n';
      }
    }
  }
  return out;
}

export function extractLawsPlainText(rawHtml: string): string {
  const ast = parseLawsHtmlToAst(rawHtml);
  return extractTextFromAst(ast).replace(/\u200B/g, '');
}
