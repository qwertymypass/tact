function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderInlineMarkdownToHtml(text: string): string {
  const escaped = escapeHtml(text);
  return escaped
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/~~([^~]+)~~/g, "<s>$1</s>")
    .replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>")
    .replace(
      /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>'
    );
}

const HTML_ROOT_RE =
  /^\s*<(p|h[1-6]|ul|ol|blockquote|pre|div|img|hr|figure)\b/i;

/**
 * Converts stored note content into Tiptap-compatible HTML.
 * - If the content is already HTML (saved by the rich-text editor), returns it as-is.
 * - If the content is Markdown or plain text (e.g., created by an AI agent via MCP),
 *   parses headings, lists, checklists, quotes, code blocks, and inline formatting.
 */
export function noteContentToHtml(raw: string): string {
  if (!raw || !raw.trim()) return "";
  if (HTML_ROOT_RE.test(raw)) return raw;

  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    if (line.trim().startsWith("```")) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      out.push(`<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
      continue;
    }

    if (!line.trim()) {
      i++;
      continue;
    }

    // Headings
    const heading = line.match(/^(#{1,3})\s+(.*)$/);
    if (heading) {
      const lvl = heading[1].length;
      out.push(`<h${lvl}>${renderInlineMarkdownToHtml(heading[2])}</h${lvl}>`);
      i++;
      continue;
    }

    // Blockquote
    if (line.trim().startsWith("> ")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith("> ")) {
        quoteLines.push(lines[i].trim().slice(2));
        i++;
      }
      out.push(
        `<blockquote>${quoteLines
          .map((q) => `<p>${renderInlineMarkdownToHtml(q)}</p>`)
          .join("")}</blockquote>`
      );
      continue;
    }

    // Checklist (- [ ] / - [x])
    if (/^\s*[-*]\s+\[[ xX]\]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+\[[ xX]\]\s+/.test(lines[i])) {
        const m = lines[i].match(/^\s*[-*]\s+\[([ xX])\]\s+(.*)$/);
        if (m) {
          const checked = m[1].toLowerCase() === "x" ? "true" : "false";
          items.push(
            `<li data-type="taskItem" data-checked="${checked}"><p>${renderInlineMarkdownToHtml(
              m[2]
            )}</p></li>`
          );
        }
        i++;
      }
      out.push(`<ul data-type="taskList">${items.join("")}</ul>`);
      continue;
    }

    // Dashed list (— item)
    if (/^\s*—\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*—\s+/.test(lines[i])) {
        const text = lines[i].replace(/^\s*—\s+/, "");
        items.push(`<li><p>${renderInlineMarkdownToHtml(text)}</p></li>`);
        i++;
      }
      out.push(`<ul data-list-style="dash">${items.join("")}</ul>`);
      continue;
    }

    // Bulleted list (- item / * item)
    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (
        i < lines.length &&
        /^\s*[-*]\s+/.test(lines[i]) &&
        !/^\s*[-*]\s+\[[ xX]\]\s+/.test(lines[i])
      ) {
        const text = lines[i].replace(/^\s*[-*]\s+/, "");
        items.push(`<li><p>${renderInlineMarkdownToHtml(text)}</p></li>`);
        i++;
      }
      out.push(`<ul data-list-style="disc">${items.join("")}</ul>`);
      continue;
    }

    // Numbered list (1. item)
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        const text = lines[i].replace(/^\s*\d+\.\s+/, "");
        items.push(`<li><p>${renderInlineMarkdownToHtml(text)}</p></li>`);
        i++;
      }
      out.push(`<ol>${items.join("")}</ol>`);
      continue;
    }

    // Paragraph
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith("```") &&
      !/^(#{1,3})\s+/.test(lines[i]) &&
      !lines[i].trim().startsWith("> ") &&
      !/^\s*[-*]\s+/.test(lines[i]) &&
      !/^\s*—\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i])
    ) {
      paraLines.push(lines[i]);
      i++;
    }
    out.push(`<p>${paraLines.map(renderInlineMarkdownToHtml).join("<br>")}</p>`);
  }

  return out.join("");
}

/**
 * Extracts readable plain text from either HTML or Markdown note content
 * for card previews and search indexing.
 */
export function noteContentToPlainText(raw: string): string {
  if (!raw) return "";
  if (HTML_ROOT_RE.test(raw) || /<\/?[a-z][\s\S]*>/i.test(raw)) {
    return raw
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<\/(p|div|h[1-6]|li|blockquote|pre)>/gi, " ")
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/\s+/g, " ")
      .trim();
  }

  return raw
    .replace(/^#+\s*/gm, "")
    .replace(/^\s*[-*]\s+\[[ xX]\]\s+/gm, "")
    .replace(/[`*_~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
