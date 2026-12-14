// Zero-dependency standards-compliant PDF 1.4 generator for Songa Attendance Reports.

export interface AttendancePdfRow {
  participant: string;
  cohortName: string;
  sessionTitle: string;
  date: string;
  status: string;
}

export interface AttendancePdfOptions {
  programName: string;
  coordinatorName: string;
  filterLabel?: string;
  rows: AttendancePdfRow[];
}

function escapePdfText(input: string): string {
  // Strip non-ASCII chars for Helvetica WinAnsiEncoding compatibility and escape PDF specials
  const ascii = input
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[^\x20-\x7E]/g, " ");
  return ascii
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function truncateText(input: string, maxLen: number): string {
  const clean = input.trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, Math.max(1, maxLen - 3))}...`;
}

export function buildAttendancePdfBytes(options: AttendancePdfOptions): Uint8Array {
  const { programName, coordinatorName, filterLabel, rows } = options;

  const total = rows.length;
  const presentCount = rows.filter((r) => r.status.toLowerCase() === "present").length;
  const lateCount = rows.filter((r) => r.status.toLowerCase() === "late").length;
  const excusedCount = rows.filter((r) => r.status.toLowerCase() === "excused").length;
  const absentCount = rows.filter((r) => r.status.toLowerCase() === "absent").length;
  const attendanceRate =
    total > 0 ? Math.round(((presentCount + lateCount) / total) * 100) : 0;

  const generatedDate = new Date().toLocaleString("en-GB", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

  // A4 portrait in points: 595 x 842
  const pageWidth = 595;
  const pageHeight = 842;
  const margin = 40;
  const rowsFirstPage = 22;
  const rowsPerNextPage = 32;

  // Split rows into pages
  const pagesRows: AttendancePdfRow[][] = [];
  if (rows.length === 0) {
    pagesRows.push([]);
  } else {
    pagesRows.push(rows.slice(0, rowsFirstPage));
    let offset = rowsFirstPage;
    while (offset < rows.length) {
      pagesRows.push(rows.slice(offset, offset + rowsPerNextPage));
      offset += rowsPerNextPage;
    }
  }

  const totalPages = pagesRows.length;
  const pageStreams: string[] = [];

  let globalRowIndex = 0;

  pagesRows.forEach((pageRows, pageIdx) => {
    const cmds: string[] = [];
    const isFirst = pageIdx === 0;

    // Header band on every page (solid Songa Navy #14265B + Burnt Orange #C26227 accent)
    const headerHeight = isFirst ? 74 : 46;
    cmds.push(`0.078 0.149 0.357 rg 0 ${pageHeight - headerHeight} ${pageWidth} ${headerHeight} re f`);
    cmds.push(`0.761 0.384 0.153 rg 0 ${pageHeight - headerHeight - 4} ${pageWidth} 4 re f`);

    // Header text
    cmds.push("1 1 1 rg");
    cmds.push(
      `BT /F2 ${isFirst ? 16 : 12} Tf ${margin} ${pageHeight - (isFirst ? 30 : 28)} Td (${escapePdfText("SONGA SCHOLARS FOUNDATION")}) Tj ET`
    );
    cmds.push("0.937 0.525 0.243 rg");
    cmds.push(
      `BT /F2 10 Tf ${margin} ${pageHeight - (isFirst ? 48 : 40)} Td (${escapePdfText(`${programName} - Official Attendance Report`)}) Tj ET`
    );

    if (isFirst) {
      cmds.push("0.85 0.88 0.94 rg");
      cmds.push(
        `BT /F1 8.5 Tf ${margin} ${pageHeight - 63} Td (${escapePdfText(`Prepared by: ${coordinatorName}  |  Generated: ${generatedDate}  |  Scope: ${filterLabel || "All Cohorts"}`)}) Tj ET`
      );
    }

    let cursorY = pageHeight - headerHeight - 24;

    // Summary box on first page
    if (isFirst) {
      const boxHeight = 52;
      const boxY = cursorY - boxHeight;
      cmds.push(`0.961 0.965 0.980 rg ${margin} ${boxY} ${pageWidth - margin * 2} ${boxHeight} re f`);
      cmds.push(`0.886 0.910 0.941 RG 0.8 w ${margin} ${boxY} ${pageWidth - margin * 2} ${boxHeight} re S`);

      const summaryCols = [
        { label: "TOTAL RECORDS", val: String(total) },
        { label: "PRESENT", val: String(presentCount) },
        { label: "LATE", val: String(lateCount) },
        { label: "EXCUSED", val: String(excusedCount) },
        { label: "ABSENT", val: String(absentCount) },
        { label: "ATTENDANCE RATE", val: `${attendanceRate}%` },
      ];
      const colW = (pageWidth - margin * 2) / summaryCols.length;
      summaryCols.forEach((col, i) => {
        const x = margin + i * colW + 10;
        cmds.push("0.392 0.455 0.545 rg");
        cmds.push(`BT /F2 7 Tf ${x} ${boxY + 34} Td (${escapePdfText(col.label)}) Tj ET`);
        cmds.push("0.078 0.149 0.357 rg");
        cmds.push(`BT /F2 13 Tf ${x} ${boxY + 14} Td (${escapePdfText(col.val)}) Tj ET`);
      });

      cursorY = boxY - 22;
    }

    // Table header
    const tableWidth = pageWidth - margin * 2;
    const rowHeight = 20;
    const cols = [
      { label: "#", x: margin + 6, max: 4 },
      { label: "Participant", x: margin + 28, max: 24 },
      { label: "Cohort", x: margin + 158, max: 20 },
      { label: "Session", x: margin + 278, max: 24 },
      { label: "Date", x: margin + 408, max: 12 },
      { label: "Status", x: margin + 470, max: 10 },
    ];

    cmds.push(`0.078 0.149 0.357 rg ${margin} ${cursorY - rowHeight} ${tableWidth} ${rowHeight} re f`);
    cmds.push("1 1 1 rg");
    for (const c of cols) {
      cmds.push(`BT /F2 8.5 Tf ${c.x} ${cursorY - 13.5} Td (${escapePdfText(c.label)}) Tj ET`);
    }
    cursorY -= rowHeight;

    if (pageRows.length === 0) {
      cmds.push("0.392 0.455 0.545 rg");
      cmds.push(
        `BT /F1 10 Tf ${margin + 12} ${cursorY - 24} Td (${escapePdfText("No attendance records found for the selected filter.")}) Tj ET`
      );
    } else {
      pageRows.forEach((row, idx) => {
        globalRowIndex += 1;
        const rowTop = cursorY;
        const rowBottom = cursorY - rowHeight;

        if (idx % 2 === 1) {
          cmds.push(`0.973 0.980 0.988 rg ${margin} ${rowBottom} ${tableWidth} ${rowHeight} re f`);
        }
        cmds.push(`0.898 0.906 0.922 RG 0.5 w ${margin} ${rowBottom} m ${margin + tableWidth} ${rowBottom} l S`);

        cmds.push("0.118 0.161 0.231 rg");
        const values = [
          String(globalRowIndex),
          truncateText(row.participant, cols[1].max),
          truncateText(row.cohortName, cols[2].max),
          truncateText(row.sessionTitle, cols[3].max),
          truncateText(row.date, cols[4].max),
          truncateText(row.status.toUpperCase(), cols[5].max),
        ];

        values.forEach((val, ci) => {
          if (ci === 5) {
            const st = row.status.toLowerCase();
            if (st === "present") cmds.push("0.016 0.471 0.341 rg");
            else if (st === "late") cmds.push("0.706 0.325 0.035 rg");
            else if (st === "absent") cmds.push("0.725 0.110 0.110 rg");
            else cmds.push("0.078 0.149 0.357 rg");
            cmds.push(`BT /F2 8 Tf ${cols[ci].x} ${rowTop - 13.5} Td (${escapePdfText(val)}) Tj ET`);
          } else {
            cmds.push("0.118 0.161 0.231 rg");
            cmds.push(`BT /F1 8.5 Tf ${cols[ci].x} ${rowTop - 13.5} Td (${escapePdfText(val)}) Tj ET`);
          }
        });

        cursorY -= rowHeight;
      });
    }

    // Footer
    cmds.push(`0.886 0.910 0.941 RG 0.6 w ${margin} 36 m ${pageWidth - margin} 36 l S`);
    cmds.push("0.392 0.455 0.545 rg");
    cmds.push(
      `BT /F1 8 Tf ${margin} 22 Td (${escapePdfText("Songa Scholars Foundation | Kigali, Rwanda | Preparation Before Opportunity")}) Tj ET`
    );
    cmds.push(
      `BT /F2 8 Tf ${pageWidth - margin - 52} 22 Td (${escapePdfText(`Page ${pageIdx + 1} of ${totalPages}`)}) Tj ET`
    );

    pageStreams.push(cmds.join("\n"));
  });

  // Assemble PDF 1.4 objects
  // 1: Catalog, 2: Pages, 3: Font Helvetica (F1), 4: Font Helvetica-Bold (F2)
  // For each page i: pageObj = 5 + i*2, contentObj = 6 + i*2
  const objects: string[] = [];
  const pageObjNums = pageStreams.map((_, i) => 5 + i * 2);

  objects.push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  objects.push(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(" ")}] /Count ${pageObjNums.length} >>\nendobj\n`
  );
  objects.push(
    "3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n"
  );
  objects.push(
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n"
  );

  pageStreams.forEach((stream, i) => {
    const pageNum = 5 + i * 2;
    const contentNum = 6 + i * 2;
    objects.push(
      `${pageNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentNum} 0 R >>\nendobj\n`
    );
    objects.push(
      `${contentNum} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`
    );
  });

  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let byteOffset = 0;

  const pushStr = (s: string) => {
    const bytes = encoder.encode(s);
    chunks.push(bytes);
    byteOffset += bytes.length;
  };

  pushStr("%PDF-1.4\n");
  for (const obj of objects) {
    offsets.push(byteOffset);
    pushStr(obj);
  }

  const xrefOffset = byteOffset;
  pushStr(`xref\n0 ${objects.length + 1}\n`);
  pushStr("0000000000 65535 f \n");
  for (let i = 1; i < offsets.length; i++) {
    pushStr(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }
  pushStr(
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  );

  const output = new Uint8Array(byteOffset);
  let pos = 0;
  for (const chunk of chunks) {
    output.set(chunk, pos);
    pos += chunk.length;
  }
  return output;
}

export function downloadAttendancePdf(
  options: AttendancePdfOptions,
  filename?: string
): void {
  const bytes = buildAttendancePdfBytes(options);
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const safeProgram = options.programName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  const dateStamp = new Date().toISOString().slice(0, 10);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename || `${safeProgram || "songa"}-attendance-${dateStamp}.pdf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface CertificatePdfOptions {
  studentName: string;
  programName: string;
  cohortName: string;
  issuedDate: string;
  verificationCode: string;
}

export function downloadCertificatePdf(options: CertificatePdfOptions): void {
  // Landscape A4: 842 x 595
  const w = 842;
  const h = 595;
  const cmds: string[] = [];

  // Outer Navy frame + inner Burnt Orange frame
  cmds.push(`0.078 0.149 0.357 rg 0 0 ${w} ${h} re f`);
  cmds.push(`1 1 1 rg 26 26 ${w - 52} ${h - 52} re f`);
  cmds.push(`0.761 0.384 0.153 RG 3 w 38 38 ${w - 76} ${h - 76} re S`);
  cmds.push(`0.078 0.149 0.357 RG 1 w 46 46 ${w - 92} ${h - 92} re S`);

  // Top Header Band
  cmds.push(`0.078 0.149 0.357 rg 46 ${h - 126} ${w - 92} 80 re f`);
  cmds.push("1 1 1 rg");
  cmds.push(`BT /F2 22 Tf 190 ${h - 82} Td (${escapePdfText("SONGA SCHOLARS FOUNDATION")}) Tj ET`);
  cmds.push("0.937 0.525 0.243 rg");
  cmds.push(`BT /F2 11 Tf 295 ${h - 106} Td (${escapePdfText("PREPARATION BEFORE OPPORTUNITY")}) Tj ET`);

  // Certificate Heading
  cmds.push("0.078 0.149 0.357 rg");
  cmds.push(`BT /F2 28 Tf 215 ${h - 185} Td (${escapePdfText("CERTIFICATE OF COMPLETION")}) Tj ET`);

  cmds.push("0.392 0.455 0.545 rg");
  cmds.push(`BT /F1 13 Tf 310 ${h - 225} Td (${escapePdfText("THIS CERTIFIES THAT")}) Tj ET`);

  // Student Name
  cmds.push("0.078 0.149 0.357 rg");
  const safeName = truncateText(options.studentName.toUpperCase(), 42);
  const nameX = Math.max(80, Math.round((w - safeName.length * 14) / 2));
  cmds.push(`BT /F2 26 Tf ${nameX} ${h - 270} Td (${escapePdfText(safeName)}) Tj ET`);
  cmds.push(`0.761 0.384 0.153 RG 2 w 220 ${h - 282} m ${w - 220} ${h - 282} l S`);

  // Course / Program Body
  cmds.push("0.118 0.161 0.231 rg");
  cmds.push(`BT /F1 13 Tf 235 ${h - 320} Td (${escapePdfText("has successfully completed all requirements for")}) Tj ET`);

  const safeCohort = truncateText(options.cohortName, 58);
  const cohortX = Math.max(80, Math.round((w - safeCohort.length * 10) / 2));
  cmds.push("0.761 0.384 0.153 rg");
  cmds.push(`BT /F2 18 Tf ${cohortX} ${h - 355} Td (${escapePdfText(safeCohort)}) Tj ET`);

  const safeProg = truncateText(options.programName, 64);
  const progX = Math.max(80, Math.round((w - safeProg.length * 7.5) / 2));
  cmds.push("0.078 0.149 0.357 rg");
  cmds.push(`BT /F2 13 Tf ${progX} ${h - 385} Td (${escapePdfText(safeProg)}) Tj ET`);

  // Footer: Issue Date & Verification Code
  cmds.push(`0.886 0.910 0.941 RG 1 w 90 120 m ${w - 90} 120 l S`);
  cmds.push("0.392 0.455 0.545 rg");
  cmds.push(`BT /F2 10 Tf 100 95 Td (${escapePdfText(`ISSUED: ${options.issuedDate}`)}) Tj ET`);
  cmds.push(`BT /F2 10 Tf 520 95 Td (${escapePdfText(`VERIFICATION CODE: ${options.verificationCode}`)}) Tj ET`);
  cmds.push("0.078 0.149 0.357 rg");
  cmds.push(`BT /F1 9 Tf 100 72 Td (${escapePdfText("Songa Scholars Foundation - Kigali, Rwanda | Official E-Learning Credential")}) Tj ET`);

  const stream = cmds.join("\n");
  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [5 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n",
    `5 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents 6 0 R >>\nendobj\n`,
    `6 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`,
  ];

  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let byteOffset = 0;
  const pushStr = (s: string) => {
    const b = encoder.encode(s);
    chunks.push(b);
    byteOffset += b.length;
  };
  pushStr("%PDF-1.4\n");
  for (const obj of objects) {
    offsets.push(byteOffset);
    pushStr(obj);
  }
  const xrefOffset = byteOffset;
  pushStr(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`);
  for (let i = 1; i < offsets.length; i++) {
    pushStr(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  const output = new Uint8Array(byteOffset);
  let pos = 0;
  for (const chunk of chunks) {
    output.set(chunk, pos);
    pos += chunk.length;
  }

  const blob = new Blob([output.buffer as ArrayBuffer], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `songa-certificate-${options.verificationCode.toLowerCase()}.pdf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
