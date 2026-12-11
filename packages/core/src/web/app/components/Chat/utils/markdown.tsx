/**
 * A small Markdown renderer for Beamy's answers. It builds React elements directly (never HTML
 * strings), so nothing in an answer can inject markup or script. It covers what the bots write:
 * headings, paragraphs with hard line breaks, emphasis, strikethrough, inline and fenced code,
 * nested lists, blockquotes, tables, rules, links and images. An answer that is still streaming
 * renders fine half-written (an open code fence is a code block up to the last line).
 */
import type { ReactNode } from 'react';
import React, { Fragment, memo } from 'react';

import { match } from 'ts-pattern';

import browser from '@core/implementations/browser';

type Align = 'center' | 'left' | 'right' | undefined;

type Block =
  | { align: Align[]; header: string[]; rows: string[][]; type: 'table' }
  | { blocks: Block[]; type: 'quote' }
  | { items: Block[][]; loose: boolean; ordered: boolean; start: number; type: 'list' }
  | { level: number; text: string; type: 'heading' }
  | { text: string; type: 'code' }
  | { text: string; type: 'paragraph' }
  | { type: 'rule' };

const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const HEADING = /^ {0,3}(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/;
const RULE = /^ {0,3}([-*_])(?:\s*\1){2,}\s*$/;
const QUOTE = /^ {0,3}>\s?/;
const LIST_ITEM = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
const TABLE_DIVIDER = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;

const indentOf = (line: string) => line.length - line.trimStart().length;
const isBlank = (line: string) => !line.trim();

const splitRow = (line: string) => {
  let row = line.trim();

  if (row.startsWith('|')) row = row.slice(1);

  if (row.endsWith('|') && !row.endsWith('\\|')) row = row.slice(0, -1);

  return row.split(/(?<!\\)\|/).map((cell) => cell.trim().replace(/\\\|/g, '|'));
};

const isTableStart = (lines: string[], index: number) =>
  lines[index].includes('|') &&
  index + 1 < lines.length &&
  lines[index + 1].includes('-') &&
  TABLE_DIVIDER.test(lines[index + 1]);

const startsBlock = (lines: string[], index: number) => {
  const line = lines[index];

  return (
    FENCE.test(line) ||
    HEADING.test(line) ||
    RULE.test(line) ||
    QUOTE.test(line) ||
    LIST_ITEM.test(line) ||
    isTableStart(lines, index)
  );
};

const isOrderedMarker = (marker: string) => /\d/.test(marker);

// Declared as functions: lists and blockquotes parse their content with parseBlocks, and back
function parseList(lines: string[], start: number): { block: Block; next: number } {
  const first = LIST_ITEM.exec(lines[start])!;
  const baseIndent = first[1].length;
  const ordered = isOrderedMarker(first[2]);
  const items: Block[][] = [];
  // A list with a blank line between or inside its items is loose: its items keep paragraph spacing
  let loose = false;
  let index = start;

  while (index < lines.length) {
    const match = LIST_ITEM.exec(lines[index]);

    if (!match || match[1].length !== baseIndent || isOrderedMarker(match[2]) !== ordered) break;

    const contentIndent = match[1].length + match[2].length + 1;
    const itemLines = [match[3]];

    index += 1;

    while (index < lines.length) {
      const line = lines[index];

      if (isBlank(line)) {
        let ahead = index + 1;

        while (ahead < lines.length && isBlank(lines[ahead])) ahead += 1;

        // A blank line ends the item unless indented content follows
        if (ahead < lines.length && indentOf(lines[ahead]) > baseIndent) {
          loose = true;
          itemLines.push('');
          index += 1;
          continue;
        }

        break;
      }

      const indent = indentOf(line);

      if (indent > baseIndent) {
        itemLines.push(line.slice(Math.min(indent, contentIndent)));
        index += 1;
      } else if (!startsBlock(lines, index)) {
        // Lazy continuation of the item's paragraph
        itemLines.push(line.trim());
        index += 1;
      } else {
        break;
      }
    }

    items.push(parseBlocks(itemLines));

    // Items of one list may be separated by blank lines
    let ahead = index;

    while (ahead < lines.length && isBlank(lines[ahead])) ahead += 1;

    const nextItem = ahead < lines.length ? LIST_ITEM.exec(lines[ahead]) : null;

    if (nextItem && nextItem[1].length === baseIndent && isOrderedMarker(nextItem[2]) === ordered) {
      if (ahead > index) loose = true;

      index = ahead;
    }
  }

  return {
    block: { items, loose, ordered, start: ordered ? Number.parseInt(first[2], 10) : 1, type: 'list' },
    next: index,
  };
}

function parseBlocks(lines: string[]): Block[] {
  const blocks: Block[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];

    if (isBlank(line)) {
      index += 1;
      continue;
    }

    const fence = FENCE.exec(line);

    if (fence) {
      const code: string[] = [];

      index += 1;

      while (index < lines.length && !lines[index].trimStart().startsWith(fence[1])) {
        code.push(lines[index]);
        index += 1;
      }

      blocks.push({ text: code.join('\n'), type: 'code' });
      index += 1;
      continue;
    }

    const heading = HEADING.exec(line);

    if (heading) {
      blocks.push({ level: heading[1].length, text: heading[2], type: 'heading' });
      index += 1;
      continue;
    }

    if (RULE.test(line)) {
      blocks.push({ type: 'rule' });
      index += 1;
      continue;
    }

    if (QUOTE.test(line)) {
      const quoted: string[] = [];

      while (index < lines.length && QUOTE.test(lines[index])) {
        quoted.push(lines[index].replace(QUOTE, ''));
        index += 1;
      }

      blocks.push({ blocks: parseBlocks(quoted), type: 'quote' });
      continue;
    }

    if (LIST_ITEM.test(line)) {
      const { block, next } = parseList(lines, index);

      blocks.push(block);
      index = next;
      continue;
    }

    if (isTableStart(lines, index)) {
      const header = splitRow(line);
      const align = splitRow(lines[index + 1]).map((cell): Align => {
        if (cell.startsWith(':') && cell.endsWith(':')) return 'center';

        if (cell.endsWith(':')) return 'right';

        return cell.startsWith(':') ? 'left' : undefined;
      });
      const rows: string[][] = [];

      index += 2;

      while (index < lines.length && !isBlank(lines[index]) && lines[index].includes('|')) {
        rows.push(splitRow(lines[index]));
        index += 1;
      }

      blocks.push({ align, header, rows, type: 'table' });
      continue;
    }

    const paragraph = [line.trim()];

    index += 1;

    while (index < lines.length && !isBlank(lines[index]) && !startsBlock(lines, index)) {
      paragraph.push(lines[index].trim());
      index += 1;
    }

    blocks.push({ text: paragraph.join('\n'), type: 'paragraph' });
  }

  return blocks;
}

const SAFE_URL = /^(https?:\/\/|mailto:)/i;

const openLink = (event: React.MouseEvent<HTMLAnchorElement>) => {
  // Never navigate the app itself: links open in the system browser
  event.preventDefault();
  browser.open(event.currentTarget.href);
};

const INLINE = new RegExp(
  [
    /(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/.source, // 1, 2: code span
    /!\[([^\]]*)\]\(<?([^)\s>]+)>?(?:\s+"[^"]*")?\)/.source, // 3, 4: image
    /\[((?:[^\]\\]|\\.)+)\]\(<?([^)\s>]+)>?(?:\s+"[^"]*")?\)/.source, // 5, 6: link
    /<((?:https?:\/\/|mailto:)[^>\s]+)>/.source, // 7: autolink
    /((?:https?:\/\/)[^\s<>()[\]]*[^\s<>()[\].,:;!?"'。，、；：！？）」』】])/.source, // 8: bare URL
    /\*\*(?=\S)([\s\S]*?\S)\*\*/.source, // 9: strong
    /~~(?=\S)([\s\S]*?\S)~~/.source, // 10: strikethrough
    /\*(?=[^\s*])([\s\S]*?[^\s*])\*/.source, // 11: emphasis
    /(\\[\\`*_{}[\]()#+\-.!|~<>])/.source, // 12: escape
    /(\n)/.source, // 13: line break
  ].join('|'),
  'g',
);

const renderLink = (href: string, children: ReactNode, key: number) =>
  SAFE_URL.test(href) ? (
    <a href={href} key={key} onClick={openLink} rel="noreferrer" target="_blank">
      {children}
    </a>
  ) : (
    <Fragment key={key}>{children}</Fragment>
  );

const renderInline = (text: string): ReactNode[] => {
  const nodes: ReactNode[] = [];
  let last = 0;
  let key = 0;

  for (const match of text.matchAll(INLINE)) {
    const index = match.index ?? 0;

    if (index > last) nodes.push(text.slice(last, index));

    key += 1;

    const [, , code, alt, src, label, href, autolink, bareUrl, strong, strike, em, escaped, lineBreak] = match;

    if (code !== undefined) {
      nodes.push(<code key={key}>{code.trim() || code}</code>);
    } else if (src !== undefined) {
      nodes.push(
        /^https:\/\//i.test(src) ? (
          <img alt={alt} key={key} loading="lazy" src={src} />
        ) : (
          <Fragment key={key}>{alt}</Fragment>
        ),
      );
    } else if (href !== undefined) {
      nodes.push(renderLink(href, renderInline(label), key));
    } else if (autolink !== undefined) {
      nodes.push(renderLink(autolink, autolink.replace(/^mailto:/i, ''), key));
    } else if (bareUrl !== undefined) {
      nodes.push(renderLink(bareUrl, bareUrl, key));
    } else if (strong !== undefined) {
      nodes.push(<strong key={key}>{renderInline(strong)}</strong>);
    } else if (strike !== undefined) {
      nodes.push(<del key={key}>{renderInline(strike)}</del>);
    } else if (em !== undefined) {
      nodes.push(<em key={key}>{renderInline(em)}</em>);
    } else if (escaped !== undefined) {
      nodes.push(escaped.slice(1));
    } else if (lineBreak !== undefined) {
      nodes.push(<br key={key} />);
    }

    last = index + match[0].length;
  }

  if (last < text.length) nodes.push(text.slice(last));

  return nodes;
};

const renderBlocks = (blocks: Block[], tight = false): ReactNode[] =>
  blocks.map((block, key) =>
    match(block)
      .with({ type: 'paragraph' }, ({ text }) =>
        // Items of a tight list hold their text without paragraph margins
        tight ? <Fragment key={key}>{renderInline(text)}</Fragment> : <p key={key}>{renderInline(text)}</p>,
      )
      .with({ type: 'heading' }, ({ level, text }) => {
        // Chat-sized headings: the answer sits inside a panel that has its own title
        const Tag = level <= 1 ? 'h3' : level === 2 ? 'h4' : 'h5';

        return <Tag key={key}>{renderInline(text)}</Tag>;
      })
      .with({ type: 'code' }, ({ text }) => (
        <pre key={key}>
          <code>{text}</code>
        </pre>
      ))
      .with({ type: 'quote' }, (quote) => <blockquote key={key}>{renderBlocks(quote.blocks)}</blockquote>)
      .with({ type: 'rule' }, () => <hr key={key} />)
      .with({ type: 'list' }, ({ items, loose, ordered, start }) => {
        const children = items.map((item, itemIndex) => <li key={itemIndex}>{renderBlocks(item, !loose)}</li>);

        return ordered ? (
          <ol key={key} start={start === 1 ? undefined : start}>
            {children}
          </ol>
        ) : (
          <ul key={key}>{children}</ul>
        );
      })
      .with({ type: 'table' }, ({ align, header, rows }) => (
        // Wide tables scroll inside the answer; the region is focusable so the keyboard can scroll it
        <div className="md-table" key={key} tabIndex={0}>
          <table>
            <thead>
              <tr>
                {header.map((cell, cellIndex) => (
                  <th key={cellIndex} style={{ textAlign: align[cellIndex] }}>
                    {renderInline(cell)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {header.map((_, cellIndex) => (
                    <td key={cellIndex} style={{ textAlign: align[cellIndex] }}>
                      {renderInline(row[cellIndex] ?? '')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))
      .exhaustive(),
  );

const parseMarkdown = (text: string): Block[] => parseBlocks(text.replace(/\r\n?/g, '\n').split('\n'));

interface MarkdownProps {
  className?: string;
  text: string;
}

const Markdown = ({ className, text }: MarkdownProps): React.JSX.Element => (
  <div className={className}>{renderBlocks(parseMarkdown(text))}</div>
);

export default memo(Markdown);
