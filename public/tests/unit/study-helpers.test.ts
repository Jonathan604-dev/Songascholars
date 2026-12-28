import { beforeEach, describe, expect, it } from "vitest";
import { ApiClientError } from "@/lib/api/client";
import { clearPrivateIndexedDbCache, invalidateEntityCache } from "@/lib/cache/idb-cache";
import { ROLES_CONFIG } from "@/lib/config/roles.config";
import { RW, RW_PATTERNS } from "@/lib/i18n/rw";
import { translate } from "@/lib/i18n/useLanguage";
import { withOfflineCopy } from "@/lib/offline/offline-copy";
import { searchLessons } from "@/lib/utils/lesson-search";
import { certificateCheckUrl, qrSquares } from "@/lib/utils/qr";
import { readBirthDate, readStudentList, splitTable } from "@/lib/utils/student-list";
import { clockTime, readPlayerTime, resumeAt, trackedEmbedUrl } from "@/lib/utils/video-progress";

describe("student list", () => {
  it("reads cells pasted from a spreadsheet, in any column order", () => {
    const { students, problems } = readStudentList(
      "Email\tSurname\tFirst name\tDate of birth\nana@x.rw\tUwase\tAna\t31/05/2004\n"
    );
    expect(problems).toEqual([]);
    expect(students).toEqual([
      { email: "ana@x.rw", lastName: "Uwase", firstName: "Ana", dateOfBirth: "2004-05-31" },
    ]);
  });

  it("reads a CSV file with commas and quotes inside a cell", () => {
    expect(splitTable('\uFEFFa,"b, ""c""",d\r\n\r\ne,f,g')).toEqual([
      ["a", 'b, "c"', "d"],
      ["e", "f", "g"],
    ]);
  });

  it("names the line that cannot be read and keeps the others", () => {
    const { students, problems } = readStudentList(
      "Ana,Uwase,ana@x.rw,,2004-05-31\nEric,Mugisha,not-an-email,,2004-05-31\nLea,,lea@x.rw,,2004-05-31\nPaul,Keza,p@x.rw,,31/02/2004"
    );
    expect(students).toHaveLength(1);
    expect(problems.map((p) => p.line)).toEqual([2, 3, 4]);
  });

  it("only accepts dates that exist", () => {
    expect(readBirthDate("1/2/2005")).toBe("2005-02-01");
    expect(readBirthDate("30/02/2005")).toBeNull();
    expect(readBirthDate("2005")).toBeNull();
  });
});

describe("video position", () => {
  it("continues in the middle, and starts again near the beginning or the end", () => {
    expect(resumeAt(5, 600)).toBe(0);
    expect(resumeAt(125.7, 600)).toBe(125);
    expect(resumeAt(595, 600)).toBe(0);
    expect(clockTime(3725)).toBe("1:02:05");
  });

  it("starts YouTube at the saved time and reads the time it reports", () => {
    const url = trackedEmbedUrl("https://www.youtube.com/embed/abc", 90, "https://songa.test");
    expect(url).toContain("start=90");
    expect(url).toContain("enablejsapi=1");
    expect(
      readPlayerTime('{"event":"infoDelivery","info":{"currentTime":12.5,"duration":60}}')
    ).toEqual({ position: 12.5, duration: 60 });
    expect(readPlayerTime("hello")).toBeNull();
    expect(readPlayerTime(null)).toBeNull();
  });
});

describe("search in lessons", () => {
  const lesson = (id: string, title: string, contentMarkdown: string) => ({
    id,
    cohortId: "c",
    title,
    moduleName: "Chapter 1",
    description: "",
    contentMarkdown,
  });
  const lessons = [
    lesson("1", "Budget", "Write **every** cost down."),
    lesson("2", "Saving money", "Make a budget first."),
  ];

  it("shows title matches first, and needs every word", () => {
    expect(searchLessons(lessons, "budget").map((h) => h.lesson.id)).toEqual(["1", "2"]);
    expect(searchLessons(lessons, "budget cost").map((h) => h.lesson.id)).toEqual(["1"]);
    expect(searchLessons(lessons, "every")[0].excerpt).toBe("Write every cost down.");
    expect(searchLessons(lessons, "a")).toEqual([]);
  });
});

describe("certificate QR code", () => {
  it("points to the public check page", () => {
    const url = certificateCheckUrl("SONGA 1&2");
    expect(url).toMatch(/\/certificates\?code=SONGA%201%262$/);
    const squares = qrSquares(url);
    expect(squares.length).toBeGreaterThan(20);
    expect(squares.every((row) => row.length === squares.length)).toBe(true);
    // The corner of every QR code is a dark square
    expect(squares[0][0]).toBe(true);
  });
});

describe("Kinyarwanda", () => {
  it("covers the whole student menu, and leaves unknown texts in English", () => {
    for (const item of ROLES_CONFIG.applicant.navItems) {
      expect(translate("rw", item.label), item.label).not.toBe(item.label);
    }
    expect(translate("rw", "A lesson title")).toBe("A lesson title");
    expect(translate("en", "Settings")).toBe("Settings");
  });

  it("puts numbers and names in the right place, also when they are already in the text", () => {
    expect(translate("en", "{0} of {1} lessons finished", 2, 5)).toBe("2 of 5 lessons finished");
    expect(translate("rw", "{0} of {1} lessons finished", 2, 5)).toBe(
      "Ibyigisho 2 kuri 5 byarangiye"
    );
    expect(translate("rw", "5 lessons · A course name")).toBe("ibyigisho 5 · A course name");
    expect(translate("rw", "Finished lesson: What is $1?")).toBe(
      "Warangije icyigisho: What is $1?"
    );
    expect(translate("rw", undefined)).toBe("");
  });

  it("never loses a value that the English text shows", () => {
    // In these two the number already says it, so the counted word is left out
    const shorter = ["{0} {1} left", " · You can send it {0} more {1}"];
    for (const [english, kinyarwanda] of Object.entries({ ...RW, ...RW_PATTERNS })) {
      if (shorter.includes(english)) continue;
      const values = (text: string) => (text.match(/\{\d\}/g) ?? []).sort();
      expect(values(kinyarwanda), english).toEqual(values(english));
    }
  });
});

describe("lessons without internet", () => {
  const offline = () =>
    Promise.reject(new ApiClientError("No internet", 0, "NETWORK_ERROR"));
  beforeEach(() => clearPrivateIndexedDbCache());

  it("uses the kept copy, also after the normal cache was cleared", async () => {
    await withOfflineCopy("u1", "workspace", async () => ({ lessons: 3 }));
    await new Promise((r) => setTimeout(r, 20));
    await invalidateEntityCache("learning");
    expect(await withOfflineCopy("u1", "workspace", offline)).toEqual({ lessons: 3 });
  });

  it("never shows it to another person, after signing out, or when the server refused", async () => {
    await withOfflineCopy("u1", "workspace", async () => ({ lessons: 3 }));
    await new Promise((r) => setTimeout(r, 20));
    await expect(withOfflineCopy("u2", "workspace", offline)).rejects.toThrow("No internet");
    await expect(
      withOfflineCopy("u1", "workspace", () =>
        Promise.reject(new ApiClientError("Not allowed", 403, "FORBIDDEN"))
      )
    ).rejects.toThrow("Not allowed");
    await clearPrivateIndexedDbCache();
    await expect(withOfflineCopy("u1", "workspace", offline)).rejects.toThrow("No internet");
  });
});
