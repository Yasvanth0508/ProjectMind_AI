import React, { createContext, useContext, useState } from 'react';
import { Copy, Check, Code } from 'lucide-react';

import type { Source } from '../types';

export const AnswerSources = createContext<{
  sources?: Source[];
  open: (source: Source) => void;
} | null>(null);

function Reference({ token }: {token: string}) {
  const context = useContext(AnswerSources);
  if (!context?.sources?.length) return token;
  const numbers = token.slice(1, -1).split(',').map(Number);
  const matches = numbers.map(n => context.sources?.find(s => s.citation === n || s.aliases?.includes(n)));
  if (matches.some(source => !source)) return token;
  return numbers.map((n, i) => {
    const source = matches[i]!;
    return <button key={i} type="button" className="pm-ref" aria-haspopup="dialog"
      aria-label={`Source ${n}: ${source.filename}, page ${source.page}`}
      title={`${source.filename} · Page ${source.page}`} onClick={() => context.open(source)}>{n}</button>;
  });
}

interface MarkdownRendererProps {
  content: string;
}

export function MarkdownRenderer({ content }: MarkdownRendererProps) {
  // Simple yet highly functional custom Markdown tokenizer and renderer to avoid dependency conflicts.
  const lines = String(content ?? '').split('\n');
  const elements: React.ReactNode[] = [];

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];

    // 1. Code Block Parsing
    if (line.trim().startsWith('```')) {
      const match = line.trim().match(/^```(\w*)/);
      const language = match ? match[1] : 'code';
      const codeLines: string[] = [];
      i++; // skip opening backticks

      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // skip closing backticks

      const codeString = codeLines.join('\n');
      elements.push(
        <CodeBlock key={`code-${i}`} language={language} code={codeString} />
      );
      continue;
    }

    // 2. Table Parsing
    if (line.trim().startsWith('|') && i + 1 < lines.length && lines[i + 1].trim().startsWith('|')) {
      const headerRow = line.trim();
      const separatorRow = lines[i + 1].trim();
      i += 2; // Move past header and separator match

      const tableRows: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        tableRows.push(lines[i].trim());
        i++;
      }

      elements.push(
        <MarkdownTable
          key={`table-${i}`}
          header={headerRow}
          separator={separatorRow}
          rows={tableRows}
        />
      );
      continue;
    }

    // 3. Headings
    if (line.trim().startsWith('#')) {
      const headerMatch = line.trim().match(/^(#{1,6})\s+(.*)$/);
      if (headerMatch) {
        const level = headerMatch[1].length;
        const text = headerMatch[2];
        const parsedText = parseInlineFormatting(text);

        switch (level) {
          case 1:
            elements.push(<h1 key={`h1-${i}`} id={`md-h1-${i}`} className="text-xl sm:text-2xl font-bold text-slate-100 tracking-tight mt-6 mb-3">{parsedText}</h1>);
            break;
          case 2:
            elements.push(<h2 key={`h2-${i}`} id={`md-h2-${i}`} className="text-lg sm:text-xl font-semibold text-slate-100 mt-5 mb-2.5">{parsedText}</h2>);
            break;
          case 3:
            elements.push(<h3 key={`h3-${i}`} id={`md-h3-${i}`} className="text-md sm:text-lg font-medium text-slate-200 mt-4 mb-2">{parsedText}</h3>);
            break;
          default:
            elements.push(<h4 key={`h4-${i}`} id={`md-h4-${i}`} className="text-sm font-semibold text-slate-300 mt-3 mb-2">{parsedText}</h4>);
        }
        i++;
        continue;
      }
    }

    // 4. Unordered Lists
    if (line.trim().startsWith('- ') || line.trim().startsWith('* ')) {
      const listItems: string[] = [];
      while (i < lines.length && (lines[i].trim().startsWith('- ') || lines[i].trim().startsWith('* '))) {
        listItems.push(lines[i].trim().substring(2));
        i++;
      }
      elements.push(
        <ul key={`ul-${i}`} id={`md-ul-${i}`} className="list-disc pl-5 my-3 space-y-1.5 text-slate-300">
          {listItems.map((item, idx) => (
            <li key={idx}>{parseInlineFormatting(item)}</li>
          ))}
        </ul>
      );
      continue;
    }

    // 5. Ordered Lists
    if (/^\d+\.\s+/.test(line.trim())) {
      const listItems: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        const itemContent = lines[i].trim().replace(/^\d+\.\s+/, '');
        listItems.push(itemContent);
        i++;
      }
      elements.push(
        <ol key={`ol-${i}`} id={`md-ol-${i}`} className="list-decimal pl-5 my-3 space-y-1.5 text-slate-300">
          {listItems.map((item, idx) => (
            <li key={idx}>{parseInlineFormatting(item)}</li>
          ))}
        </ol>
      );
      continue;
    }

    // 6. Blockquote
    if (line.trim().startsWith('> ')) {
      const quoteText = line.trim().substring(2);
      elements.push(
        <blockquote key={`quote-${i}`} className="border-l-4 border-slate-500 pl-4 py-1.5 my-3 text-slate-400 italic bg-slate-900/40 rounded-r">
          {parseInlineFormatting(quoteText)}
        </blockquote>
      );
      i++;
      continue;
    }

    // 7. Divider
    if (line.trim() === '---') {
      elements.push(<hr key={`hr-${i}`} className="border-t border-slate-800 my-6" />);
      i++;
      continue;
    }

    if (line.trim()) {
      elements.push(
        <p key={`p-${i}`} className="text-[14.5px] leading-relaxed text-slate-300 my-2.5">
          {parseInlineFormatting(line)}
        </p>
      );
    }
    i++;
  }

  return <div className="pm-prose select-text">{elements}</div>;
}

// Sub-component for code block with syntax color highlights and copy code capabilities
function CodeBlock({ language, code }: { language: string; code: string; key?: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.warn("Clipboard copy failed", err);
    }
  };

  // Crude helper to color TypeScript/Bash variables and words to look visually stunning
  const highlightCode = (rawCode: string, lang: string) => {
    if (!rawCode) return '';
    const normalizedLang = lang?.toLowerCase() || 'code';
    const escaped = rawCode
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

    const wrapStrings = (code: string) =>
      code.replace(/([`'\"])(.*?)(\1)/g, '<span class="text-amber-200/95">$1$2$3</span>');

    const commonHighlight = (code: string) =>
      code
        .replace(/(\/\/.*$)/gm, '<span class="text-slate-500 italic">$1</span>')
        .replace(/(\/\*[\s\S]*?\*\/)/g, '<span class="text-slate-500 italic">$1</span>')
        .replace(/(\b(?:const|let|var|function|return|import|from|export|async|await|try|catch|class|default|if|else|for|while|switch|case|break|continue|new|extends|super|this|throw|typeof|instanceof|in|of|enum)\b)/g, '<span class="text-indigo-400 font-medium">$1</span>')
        .replace(/(\b(?:string|number|boolean|any|void|unknown|interface|type|null|undefined|true|false|object|readonly|keyof|static|public|private|protected|abstract|final|synchronized|volatile|transient|package|import)\b)/g, '<span class="text-teal-400">$1</span>')
        .replace(/(\b\d+(?:\.\d+)?\b)/g, '<span class="text-emerald-300">$1</span>')
        .replace(/(\b[A-Za-z_][A-Za-z0-9_]*)(?=\s*\()/g, '<span class="text-sky-300">$1</span>')
        .replace(/(\{|\}|\(|\)|\[|\]|;|,|\.)/g, '<span class="text-slate-400">$1</span>');

    if (['typescript', 'javascript', 'json', 'ts', 'jsx', 'tsx'].includes(normalizedLang)) {
      return wrapStrings(commonHighlight(escaped));
    }

    if (['python'].includes(normalizedLang)) {
      return wrapStrings(
        escaped
          .replace(/(#.*$)/gm, '<span class="text-slate-500 italic">$1</span>')
          .replace(/(\b(?:def|return|import|from|as|if|elif|else|for|while|break|continue|class|pass|in|is|and|or|not|with|yield|lambda|try|except|finally|raise|global|nonlocal|assert|async|await)\b)/g, '<span class="text-indigo-400 font-medium">$1</span>')
          .replace(/(\b(?:None|True|False)\b)/g, '<span class="text-teal-400">$1</span>')
          .replace(/(\b\d+(?:\.\d+)?\b)/g, '<span class="text-emerald-300">$1</span>')
      );
    }

    if (['bash', 'shell', 'sh'].includes(normalizedLang)) {
      return wrapStrings(
        escaped
          .replace(/(#[^\n]*)/g, '<span class="text-slate-500 italic">$1</span>')
          .replace(/(\b(?:cd|ls|pwd|curl|npm|npx|node|git|echo|mkdir|rm|cp|mv|cat|python|pip|sudo|chmod|chown)\b)/g, '<span class="text-indigo-400 font-medium">$1</span>')
          .replace(/(--?[A-Za-z0-9_-]+)/g, '<span class="text-emerald-400">$1</span>')
      );
    }

    if (['sql'].includes(normalizedLang)) {
      return wrapStrings(
        escaped
          .replace(/(\/\*[^]*?\*\/|--.*$)/gm, '<span class="text-slate-500 italic">$1</span>')
          .replace(/(\b(?:select|from|where|insert|into|values|update|set|delete|join|left|right|inner|outer|on|group|by|order|limit|as|and|or|not|null|is|in|like)\b)/gi, '<span class="text-indigo-400 font-medium">$1</span>')
          .replace(/(\b\d+(?:\.\d+)?\b)/g, '<span class="text-emerald-300">$1</span>')
      );
    }

    if (['java', 'c', 'cpp', 'csharp', 'cs', 'go', 'rust', 'kotlin'].includes(normalizedLang)) {
      return wrapStrings(
        escaped
          .replace(/(\/\/.*$)/gm, '<span class="text-slate-500 italic">$1</span>')
          .replace(/(\/\*[\s\S]*?\*\/)/g, '<span class="text-slate-500 italic">$1</span>')
          .replace(/(\b(?:class|public|private|protected|static|final|void|int|long|short|byte|float|double|boolean|char|new|return|if|else|for|while|do|switch|case|default|break|continue|extends|implements|this|super|import|package|throw|throws|try|catch|finally|enum|interface|abstract|synchronized|volatile|const)\b)/g, '<span class="text-indigo-400 font-medium">$1</span>')
          .replace(/(\b(?:null|true|false)\b)/g, '<span class="text-teal-400">$1</span>')
          .replace(/(\b\d+(?:\.\d+)?\b)/g, '<span class="text-emerald-300">$1</span>')
      );
    }

    return wrapStrings(commonHighlight(escaped));
  };

  return (
    <div className="my-4 rounded-lg overflow-hidden border border-slate-700/60 bg-slate-900 shadow-md">
      {/* Code Header */}
      <div className="flex items-center justify-between px-4 py-1.5 bg-slate-950 border-b border-slate-800 text-[11px] font-mono tracking-widest text-slate-400 select-none">
        <div className="flex items-center gap-1.5">
          <Code className="size-3.5 text-indigo-400" />
          <span className="uppercase text-slate-305">{language || 'code'}</span>
        </div>
        <button
          onClick={handleCopy}
          id="copy-code-btn"
          className="flex items-center gap-1 hover:text-slate-200 transition-colors py-0.5 px-2 rounded hover:bg-slate-800 cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="size-3 text-emerald-400" />
              <span className="text-emerald-400">Copied!</span>
            </>
          ) : (
            <>
              <Copy className="size-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      {/* Code Body */}
      <div className="p-4 overflow-x-auto font-mono text-xs text-slate-300 leading-relaxed bg-[#0b0f19]">
        <pre>
          <code
            dangerouslySetInnerHTML={{ __html: highlightCode(code, language) }}
            className="block text-left"
          />
        </pre>
      </div>
    </div>
  );
}

// Sub-component for rendering custom markdown Tables
function MarkdownTable({ header, separator, rows }: { header: string; separator: string; rows: string[]; key?: string }) {
  const getCells = (rowStr: string) => {
    return rowStr
      .split('|')
      .map(c => c.trim())
      .filter((_, idx, arr) => idx > 0 && idx < arr.length - 1);
  };

  const headers = getCells(header);

  return (
    <div className="my-4 overflow-hidden rounded-lg border border-slate-200 bg-white max-w-full overflow-x-auto shadow-sm">
      <table className="w-full text-left border-collapse text-xs">
        <thead>
          <tr className="bg-slate-50 border-b border-slate-200 text-slate-800 font-medium font-sans">
            {headers.map((h, i) => (
              <th key={i} className="px-4 py-3 select-none">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200 text-slate-700 font-sans">
          {rows.map((row, rowIdx) => {
            const cells = getCells(row);
            return (
              <tr key={rowIdx} className="hover:bg-slate-50 transition-colors">
                {cells.map((cell, cellIdx) => (
                  <td key={cellIdx} className="px-4 py-2.5 leading-snug">
                    {parseInlineFormatting(cell)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// Helper to replace markdown tokens (**bold**, `code`, etc.) with React elements dynamically
function linkReferences(text: string) {
  return text.split(/(\[\d{1,4}(?:\s*,\s*\d{1,4})*\])(?!\()/g).map((part, i) =>
    i % 2 ? <Reference key={i} token={part} /> : part);
}

function parseInlineFormatting(text: string): React.ReactNode[] {
  if (!text) return [];

  // Match **bold**, *italic*, and `code` tokens
  const regex = /(\*\*.*?\*\*|\*.*?\*|`.*?`)/g;
  const parts = text.split(regex);

  return parts.map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={index} className="font-semibold text-white/95">
          {linkReferences(part.slice(2, -2))}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*')) {
      return (
        <em key={index} className="italic text-slate-250">
          {linkReferences(part.slice(1, -1))}
        </em>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code key={index} className="bg-slate-100 px-1.5 py-0.5 rounded text-xs text-rose-700 font-mono">
          {part.slice(1, -1)}
        </code>
      );
    }
    return linkReferences(part);
  });
}
