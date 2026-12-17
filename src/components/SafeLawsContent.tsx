import { Fragment, type CSSProperties, type ReactNode } from 'react';
import { parseLawsHtmlToAst, type SafeLawNode } from '../lib/laws-sanitizer';

function renderAstNode(node: SafeLawNode, key: string): ReactNode {
  if (node.type === 'text') {
    return <Fragment key={key}>{node.text}</Fragment>;
  }

  if (node.tag === 'br') {
    return <br key={key} />;
  }

  const style: CSSProperties | undefined = node.style ? { ...node.style } : undefined;
  const children = node.children.map((child, idx) => renderAstNode(child, `${key}-${idx}`));

  switch (node.tag) {
    case 'b':
    case 'strong':
      return (
        <strong key={key} style={style}>
          {children}
        </strong>
      );
    case 'i':
    case 'em':
      return (
        <em key={key} style={style}>
          {children}
        </em>
      );
    case 'u':
      return (
        <u key={key} style={style}>
          {children}
        </u>
      );
    case 's':
      return (
        <s key={key} style={style}>
          {children}
        </s>
      );
    case 'span':
      return (
        <span key={key} style={style}>
          {children}
        </span>
      );
    case 'p':
      return (
        <p key={key} dir={node.dir} style={style} className="min-h-[1.5em] m-0">
          {children.length > 0 ? children : <br />}
        </p>
      );
    case 'div':
      return (
        <div key={key} dir={node.dir} style={style} className="min-h-[1.5em]">
          {children.length > 0 ? children : <br />}
        </div>
      );
    case 'ul':
      return (
        <ul key={key} style={style} className="list-disc ps-6 my-1 space-y-1">
          {children}
        </ul>
      );
    case 'ol':
      return (
        <ol key={key} style={style} className="list-decimal ps-6 my-1 space-y-1">
          {children}
        </ol>
      );
    case 'li':
      return (
        <li key={key} style={style}>
          {children}
        </li>
      );
    case 'blockquote':
      return (
        <blockquote key={key} style={style} className="my-1 px-3 py-1 bg-[var(--bg-inset)] rounded-md">
          {children}
        </blockquote>
      );
    default:
      return (
        <span key={key} style={style}>
          {children}
        </span>
      );
  }
}

export function SafeLawsContent({
  content,
  className = '',
}: {
  content: string;
  className?: string;
}) {
  const ast = parseLawsHtmlToAst(content);

  return (
    <div
      dir="auto"
      className={`whitespace-pre-wrap break-words leading-relaxed text-[var(--text-secondary)] text-sm sm:text-[15.5px] select-text ${className}`}
    >
      {ast.map((node, index) => renderAstNode(node, `law-${index}`))}
    </div>
  );
}

function buildSafeDomNode(doc: Document, node: SafeLawNode): Node {
  if (node.type === 'text') {
    return doc.createTextNode(node.text);
  }

  const el = doc.createElement(node.tag);

  if (node.dir) {
    el.setAttribute('dir', node.dir);
  }

  if (node.style) {
    if (node.style.color) el.style.color = node.style.color;
    if (node.style.backgroundColor) el.style.backgroundColor = node.style.backgroundColor;
    if (node.style.fontSize) el.style.fontSize = node.style.fontSize;
    if (node.style.fontWeight) el.style.fontWeight = node.style.fontWeight;
    if (node.style.fontStyle) el.style.fontStyle = node.style.fontStyle;
    if (node.style.textDecoration) el.style.textDecoration = node.style.textDecoration;
    if (node.style.textAlign) el.style.textAlign = node.style.textAlign;
  }

  for (const child of node.children) {
    el.appendChild(buildSafeDomNode(doc, child));
  }

  return el;
}

export function populateEditableElementFromHtml(container: HTMLElement, html: string): void {
  const doc = container.ownerDocument;
  container.replaceChildren();
  if (!html) return;
  const ast = parseLawsHtmlToAst(html);
  const frag = doc.createDocumentFragment();
  for (const node of ast) {
    frag.appendChild(buildSafeDomNode(doc, node));
  }
  container.appendChild(frag);
}
