import React from "react";

// Minimal Markdown for chat answers: headings, bullet/numbered lists, tables, bold, italics, code.
// Builds React elements only (no HTML injection).

function inline(text, keyBase) {
  const out = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|(?<![\w*])\*[^*\s][^*]*\*(?!\w)|(?<!\w)_[^_\s][^_]*_(?!\w))/g;
  let last = 0, m, i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const t = m[0];
    const k = `${keyBase}-${i++}`;
    if (t.startsWith("**")) out.push(<strong key={k} className="font-semibold text-slate-900">{t.slice(2, -2)}</strong>);
    else if (t.startsWith("`")) out.push(<code key={k} className="px-1 py-0.5 rounded bg-slate-100 text-[0.85em]">{t.slice(1, -1)}</code>);
    else out.push(<em key={k}>{t.slice(1, -1)}</em>);
    last = m.index + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const cells = (line) => line.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());

export default function Markdown({ text }) {
  const lines = (text || "").replace(/\r/g, "").replace(/<br\s*\/?>/gi, "; ").replace(/\s*【[^】]*】/g, "").split("\n");
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const k = `b${i}`;
    if (!line.trim()) { i++; continue; }

    // Table: header row, separator row, body rows
    if (line.trim().startsWith("|") && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1] || "")) {
      const head = cells(line);
      const rows = [];
      i += 2;
      while (i < lines.length && lines[i].trim().startsWith("|")) rows.push(cells(lines[i++]));
      blocks.push(
        <div key={k} className="overflow-x-auto my-2">
          <table className="text-xs border-collapse min-w-full">
            <thead><tr>{head.map((h, j) => <th key={j} className="text-left font-semibold text-slate-700 bg-slate-50 border border-slate-200 px-2 py-1">{inline(h, `${k}h${j}`)}</th>)}</tr></thead>
            <tbody>{rows.map((r, ri) => <tr key={ri}>{r.map((c, j) => <td key={j} className="border border-slate-200 px-2 py-1 align-top">{inline(c, `${k}r${ri}c${j}`)}</td>)}</tr>)}</tbody>
          </table>
        </div>
      );
      continue;
    }

    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    if (h) {
      blocks.push(<p key={k} className="font-semibold text-slate-900 mt-3 mb-1">{inline(h[2], k)}</p>);
      i++;
      continue;
    }

    const listRe = /^\s*([-*•]|\d+[.)])\s+(.*)$/;
    if (listRe.test(line)) {
      const ordered = /^\s*\d/.test(line);
      const items = [];
      while (i < lines.length && listRe.test(lines[i])) {
        const depth = /^\s{2,}/.test(lines[i]) ? 1 : 0;
        items.push({ depth, text: listRe.exec(lines[i])[2] });
        i++;
      }
      const Tag = ordered ? "ol" : "ul";
      blocks.push(
        <Tag key={k} className={`${ordered ? "list-decimal" : "list-disc"} pl-5 my-1.5 space-y-1`}>
          {items.map((it, j) => <li key={j} className={it.depth ? "ml-4" : ""}>{inline(it.text, `${k}-${j}`)}</li>)}
        </Tag>
      );
      continue;
    }

    const para = [];
    while (i < lines.length && lines[i].trim() && !listRe.test(lines[i]) && !/^#{1,4}\s/.test(lines[i]) && !lines[i].trim().startsWith("|")) para.push(lines[i++]);
    if (!para.length) { para.push(lines[i++]); }
    blocks.push(<p key={k} className="my-1.5">{inline(para.join(" "), k)}</p>);
  }
  return <div className="text-sm leading-relaxed text-slate-700">{blocks}</div>;
}
