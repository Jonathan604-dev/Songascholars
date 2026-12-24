import * as React from "react";

const INLINE =
  /\*\*(.+?)\*\*|__(.+?)__|`([^`]+)`|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|\*([^*\s](?:[^*]*[^*\s])?)\*/g;

function inline(text: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const key = m.index;
    const bold = m[1] ?? m[2];
    if (bold) out.push(<strong key={key}>{bold}</strong>);
    else if (m[3])
      out.push(
        <code key={key} className="rounded bg-slate-100 px-1 text-[0.9em] dark:bg-slate-800">
          {m[3]}
        </code>
      );
    else if (m[4])
      out.push(
        <a
          key={key}
          href={m[5]}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-[#C26227] underline"
        >
          {m[4]}
        </a>
      );
    else out.push(<em key={key}>{m[6]}</em>);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** Shows lesson text written with simple formatting (headings, bold, lists, links) without any raw HTML. */
export function LessonText({ text }: { text: string }) {
  const blocks: React.ReactNode[] = [];
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const bullet = /^\s*[-*•]\s+(.*)$/;
  const numbered = /^\s*(\d+)[.)]\s+(.*)$/;
  const isPlain = (line: string) =>
    line.trim() !== "" &&
    !/^#{1,6}\s/.test(line) &&
    !line.startsWith("```") &&
    !bullet.test(line) &&
    !numbered.test(line);

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const key = i;
    const heading = /^#{1,6}\s+(.*)$/.exec(line);
    if (line.trim() === "") {
      i += 1;
    } else if (heading) {
      blocks.push(
        <h4 key={key} className="pt-1 text-base font-bold text-[#14265B] dark:text-slate-100">
          {inline(heading[1])}
        </h4>
      );
      i += 1;
    } else if (line.startsWith("```")) {
      const code: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].startsWith("```")) code.push(lines[i++]);
      i += 1;
      blocks.push(
        <pre key={key} className="overflow-x-auto rounded-lg bg-slate-100 p-3 text-xs dark:bg-slate-800">
          {code.join("\n")}
        </pre>
      );
    } else if (bullet.test(line)) {
      const items: string[] = [];
      while (i < lines.length && bullet.test(lines[i])) items.push(bullet.exec(lines[i++])![1]);
      blocks.push(
        <ul key={key} className="list-disc space-y-1 pl-5">
          {items.map((item, n) => (
            <li key={n}>{inline(item)}</li>
          ))}
        </ul>
      );
    } else if (numbered.test(line)) {
      const start = Number(numbered.exec(line)![1]);
      const items: string[] = [];
      while (i < lines.length && numbered.test(lines[i])) items.push(numbered.exec(lines[i++])![2]);
      blocks.push(
        <ol key={key} start={start} className="list-decimal space-y-1 pl-5">
          {items.map((item, n) => (
            <li key={n}>{inline(item)}</li>
          ))}
        </ol>
      );
    } else {
      const part: string[] = [];
      while (i < lines.length && isPlain(lines[i])) part.push(lines[i++]);
      blocks.push(
        <p key={key} className="whitespace-pre-line">
          {inline(part.join("\n"))}
        </p>
      );
    }
  }
  return <div className="space-y-3 break-words">{blocks}</div>;
}
