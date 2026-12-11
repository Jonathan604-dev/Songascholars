import { formatInTimeZone } from "date-fns-tz";
import { brandConfig } from "@/lib/config/brand.config";
import { useDemoStore } from "@/lib/store/demo-store";

function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export interface CsvColumn<T> {
  header: string;
  accessor: (row: T) => unknown;
}

/**
 * Exports rows to a UTF-8 CSV file with BOM so Excel opens it cleanly.
 * Filename format: songa-{module}-{yyyy-mm-dd}.csv
 */
export function buildCsvContent<T>(rows: T[], columns: CsvColumn<T>[]): string {
  const headerLine = columns.map((c) => escapeCsvCell(c.header)).join(",");
  const dataLines = rows.map((row) =>
    columns.map((c) => escapeCsvCell(c.accessor(row))).join(",")
  );
  return `\uFEFF${[headerLine, ...dataLines].join("\r\n")}`;
}

export function exportToCsv<T>(
  moduleName: string,
  rows: T[],
  columns: CsvColumn<T>[]
): void {
  if (typeof window === "undefined") return;
  const csv = buildCsvContent(rows, columns);
  const dateStamp = formatInTimeZone(
    new Date(),
    brandConfig.timezone,
    "yyyy-MM-dd"
  );
  const safeModule = moduleName.toLowerCase().replace(/[^a-z0-9-]+/g, "-");
  const filename = `songa-${safeModule}-${dateStamp}.csv`;

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);

  const state = useDemoStore.getState();
  const actorId = state.session?.userId;
  if (actorId) {
    state.updateDb((db) => ({
      ...db,
      auditLogs: [
        {
          id: `aud_${Date.now()}`,
          userId: actorId,
          action: "export",
          module: safeModule,
          timestamp: new Date().toISOString(),
          description: `Exported ${rows.length} record(s) to ${filename}`,
          status: "success" as const,
        },
        ...db.auditLogs,
      ],
    }));
  }
}
