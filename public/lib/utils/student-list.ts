import type { ImportRow } from "@/lib/api/study-tools-api";

export const STUDENT_LIST_COLUMNS = [
  "First name",
  "Last name",
  "Email",
  "Phone",
  "Date of birth",
  "Guardian name",
  "Guardian phone",
] as const;

const COLUMN_NAMES: Record<string, keyof ImportRow> = {
  firstname: "firstName",
  givenname: "firstName",
  lastname: "lastName",
  surname: "lastName",
  familyname: "lastName",
  email: "email",
  emailaddress: "email",
  phone: "phone",
  phonenumber: "phone",
  telephone: "phone",
  dateofbirth: "dateOfBirth",
  birthdate: "dateOfBirth",
  birthday: "dateOfBirth",
  dob: "dateOfBirth",
  guardianname: "guardianName",
  parentname: "guardianName",
  guardianphone: "guardianPhone",
  parentphone: "guardianPhone",
};
const DEFAULT_ORDER: (keyof ImportRow)[] = [
  "firstName",
  "lastName",
  "email",
  "phone",
  "dateOfBirth",
  "guardianName",
  "guardianPhone",
];
const REQUIRED: Array<[keyof ImportRow, string]> = [
  ["firstName", "first name"],
  ["lastName", "last name"],
  ["email", "email"],
  ["dateOfBirth", "date of birth"],
];

/** Splits pasted cells or a CSV file into rows. Quoted cells may hold commas and new lines. */
export function splitTable(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, "");
  const firstLine = source.split(/\r?\n/, 1)[0] ?? "";
  const separator =
    ["\t", ";", ","].find((s) => firstLine.includes(s)) ?? ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const endRow = () => {
    row.push(cell.trim());
    if (row.some(Boolean)) rows.push(row);
    row = [];
    cell = "";
  };
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (source[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else quoted = false;
    } else if (ch === '"' && cell.trim() === "") {
      quoted = true;
      cell = "";
    } else if (ch === separator) {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n") endRow();
    else if (ch !== "\r") cell += ch;
  }
  endRow();
  return rows;
}

/** Reads 2004-05-31 and, day first, 31/05/2004. Returns null when the date does not exist. */
export function readBirthDate(text: string): string | null {
  const parts = text.trim().split(/[-/.]/).map((p) => p.trim());
  if (parts.length !== 3 || parts.some((p) => !/^\d+$/.test(p))) return null;
  const [year, month, day] = parts[0].length === 4 ? parts : [parts[2], parts[1], parts[0]];
  if (year.length !== 4) return null;
  const iso = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  const date = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === iso ? iso : null;
}

/** Turns pasted cells or a CSV file into students, and says which lines cannot be read. */
export function readStudentList(text: string): {
  students: ImportRow[];
  problems: Array<{ line: number; message: string }>;
} {
  const rows = splitTable(text);
  const header = (rows[0] ?? []).map(
    (name) => COLUMN_NAMES[name.toLowerCase().replace(/[^a-z]/g, "")]
  );
  const hasHeader = header.includes("email");
  const columns = hasHeader ? header : DEFAULT_ORDER;
  const students: ImportRow[] = [];
  const problems: Array<{ line: number; message: string }> = [];
  rows.slice(hasHeader ? 1 : 0).forEach((cells, i) => {
    const line = i + (hasHeader ? 2 : 1);
    const raw: Partial<Record<keyof ImportRow, string>> = {};
    columns.forEach((key, c) => {
      if (key && cells[c]) raw[key] = cells[c];
    });
    const missing = REQUIRED.filter(([key]) => !raw[key]).map(([, label]) => label);
    if (missing.length > 0) {
      problems.push({ line, message: `Add the ${missing.join(", ")}.` });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw.email!)) {
      problems.push({ line, message: `"${raw.email}" is not an email address.` });
      return;
    }
    const dateOfBirth = readBirthDate(raw.dateOfBirth!);
    if (!dateOfBirth) {
      problems.push({
        line,
        message: `"${raw.dateOfBirth}" is not a date. Write it as day/month/year, for example 31/05/2004.`,
      });
      return;
    }
    students.push({ ...(raw as ImportRow), dateOfBirth });
  });
  return { students, problems };
}
