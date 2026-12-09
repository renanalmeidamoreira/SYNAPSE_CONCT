import React from 'react';

/**
 * Renderizador Markdown leve e seguro para respostas da IA.
 *
 * Sem dependência nova e sem dangerouslySetInnerHTML: o texto vira nós React,
 * então HTML/script vindo da IA é exibido como texto, nunca executado.
 * Suporta o básico que a IA usa: negrito, itálico, destaque, tachado,
 * código, links http(s)/mailto, títulos, listas, citações, tabelas simples
 * e blocos de código.
 */

const INLINE_PATTERN_SOURCE =
  /(`[^`\n]+`)|(\*\*[^*\n]+(?:\*(?!\*)[^*\n]*)*\*\*)|(__[^_\n]+__)|(~~[^~\n]+~~)|(==[^=\n]+==)|(\[[^\]\n]+\]\([^\s)]+(?:\([^\s)]*\)[^\s)]*)?\))|(\*[^*\n]+\*)|((?<![A-Za-z0-9_])_[^_\n]+_(?![A-Za-z0-9_]))/;

function isSafeUrl(url: string): boolean {
  return /^(https?:\/\/|mailto:)/i.test(url.trim());
}

function parseInline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let counter = 0;

  // Regex nova por chamada: parseInline é recursivo (negrito dentro de
  // itálico etc.) e uma regex global compartilhada teria o lastIndex
  // corrompido pelas chamadas internas, gerando loop infinito.
  const pattern = new RegExp(INLINE_PATTERN_SOURCE.source, 'g');
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${counter++}`;

    if (match[1]) {
      nodes.push(
        <code
          key={key}
          className="rounded bg-slate-500/20 px-1 py-0.5 font-mono text-[0.92em] break-words"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (match[2] || match[3]) {
      nodes.push(
        <strong key={key} className="font-bold">
          {parseInline(token.slice(2, -2), key)}
        </strong>
      );
    } else if (match[4]) {
      nodes.push(<s key={key}>{parseInline(token.slice(2, -2), key)}</s>);
    } else if (match[5]) {
      nodes.push(
        <mark key={key} className="rounded bg-amber-300/40 px-0.5 text-inherit">
          {parseInline(token.slice(2, -2), key)}
        </mark>
      );
    } else if (match[6]) {
      const linkMatch = token.match(/^\[([^\]]+)\]\((.+)\)$/);
      const label = linkMatch?.[1] ?? token;
      const url = linkMatch?.[2] ?? '';
      if (isSafeUrl(url)) {
        nodes.push(
          <a
            key={key}
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium underline decoration-current/50 underline-offset-2 break-all hover:decoration-current"
          >
            {parseInline(label, key)}
          </a>
        );
      } else {
        // Link com esquema não permitido (ex.: javascript:) vira só o rótulo.
        nodes.push(<React.Fragment key={key}>{parseInline(label, key)}</React.Fragment>);
      }
    } else if (match[7] || match[8]) {
      nodes.push(<em key={key}>{parseInline(token.slice(1, -1), key)}</em>);
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  return /^\s*\|?[\s:|-]+\|?\s*$/.test(line) && line.includes('-') && line.includes('|');
}

const BLOCK_START =
  /^\s*(#{1,6}\s+|[-*+]\s+|\d+[.)]\s+|>\s?|```|---+\s*$|\*\*\*+\s*$|___+\s*$)/;

export const MarkdownText: React.FC<{ text: string; className?: string }> = ({
  text,
  className = '',
}) => {
  const lines = (text ?? '').replace(/\r\n?/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let blockIndex = 0;

  while (i < lines.length) {
    const line = lines[i];
    const key = `md-${blockIndex++}`;

    if (!line.trim()) {
      i += 1;
      continue;
    }

    // Bloco de código cercado
    if (/^\s*```/.test(line)) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !/^\s*```/.test(lines[i])) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1; // fecha a cerca (ou fim do texto)
      blocks.push(
        <pre
          key={key}
          className="overflow-x-auto rounded-xl bg-slate-500/15 p-3 font-mono text-[0.92em] leading-relaxed"
        >
          <code>{codeLines.join('\n')}</code>
        </pre>
      );
      continue;
    }

    // Tabela simples: linha com | seguida de separador |---|
    if (line.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const header = splitTableRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
        rows.push(splitTableRow(lines[i]));
        i += 1;
      }
      blocks.push(
        <div key={key} className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr>
                {header.map((cell, cellIdx) => (
                  <th
                    key={cellIdx}
                    className="border-b border-current/25 px-2 py-1.5 font-bold align-top"
                  >
                    {parseInline(cell, `${key}-h${cellIdx}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rowIdx) => (
                <tr key={rowIdx}>
                  {header.map((_, cellIdx) => (
                    <td
                      key={cellIdx}
                      className="border-b border-current/10 px-2 py-1.5 align-top"
                    >
                      {parseInline(row[cellIdx] ?? '', `${key}-r${rowIdx}-${cellIdx}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Título
    const heading = line.match(/^\s*(#{1,6})\s+(.*)$/);
    if (heading) {
      const level = heading[1].length;
      const sizeClass =
        level === 1
          ? 'text-[1.25em]'
          : level === 2
            ? 'text-[1.15em]'
            : 'text-[1.05em]';
      blocks.push(
        <p key={key} className={`font-bold leading-snug ${sizeClass}`}>
          {parseInline(heading[2].trim(), key)}
        </p>
      );
      i += 1;
      continue;
    }

    // Linha horizontal
    if (/^\s*(---+|\*\*\*+|___+)\s*$/.test(line)) {
      blocks.push(<hr key={key} className="border-current/20" />);
      i += 1;
      continue;
    }

    // Citação
    if (/^\s*>\s?/.test(line)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^\s*>\s?/, ''));
        i += 1;
      }
      blocks.push(
        <blockquote key={key} className="border-l-2 border-current/30 pl-3 opacity-90">
          <MarkdownText text={quoteLines.join('\n')} />
        </blockquote>
      );
      continue;
    }

    // Lista (com ou sem numeração; indentação vira recuo simples)
    const listMatch = line.match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
    if (listMatch) {
      const ordered = /\d/.test(listMatch[2]);
      const items: { indent: number; content: string }[] = [];
      while (i < lines.length) {
        const itemMatch = lines[i].match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
        if (!itemMatch || /\d/.test(itemMatch[2]) !== ordered) break;
        items.push({
          indent: Math.min(3, Math.floor(itemMatch[1].replace(/\t/g, '  ').length / 2)),
          content: itemMatch[3],
        });
        i += 1;
      }
      const ListTag = ordered ? 'ol' : 'ul';
      blocks.push(
        <ListTag
          key={key}
          className={`${ordered ? 'list-decimal' : 'list-disc'} space-y-1 pl-5`}
        >
          {items.map((item, itemIdx) => {
            const task = item.content.match(/^\[( |x|X)\]\s+(.*)$/);
            return (
              <li
                key={itemIdx}
                className="leading-relaxed"
                style={item.indent ? { marginLeft: `${item.indent}rem` } : undefined}
              >
                {task
                  ? `${task[1].toLowerCase() === 'x' ? '☑ ' : '☐ '}`
                  : null}
                {parseInline(task ? task[2] : item.content, `${key}-${itemIdx}`)}
              </li>
            );
          })}
        </ListTag>
      );
      continue;
    }

    // Parágrafo: linhas seguidas até linha em branco ou novo bloco
    const paragraphLines: string[] = [line.trim()];
    i += 1;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !BLOCK_START.test(lines[i]) &&
      !(lines[i].includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
    ) {
      paragraphLines.push(lines[i].trim());
      i += 1;
    }
    blocks.push(
      <p key={key} className="leading-relaxed">
        {paragraphLines.map((paragraphLine, lineIdx) => (
          <React.Fragment key={lineIdx}>
            {lineIdx > 0 && <br />}
            {parseInline(paragraphLine, `${key}-${lineIdx}`)}
          </React.Fragment>
        ))}
      </p>
    );
  }

  return <div className={`space-y-2 break-words ${className}`}>{blocks}</div>;
};
