import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { maxPublicMediaBytes } from "../src/config/s3.js";
import { verifyMagicBytes } from "../src/services/s3.service.js";
import { extractDocxText, extractSyllabusText } from "../src/services/syllabus.service.js";

/** Builds a minimal single-entry zip (deflated) like a .docx. */
function makeZip(name: string, content: string): Buffer {
  const data = deflateRawSync(Buffer.from(content, "utf8"));
  const nameBuf = Buffer.from(name, "utf8");
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(8, 8);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(Buffer.byteLength(content), 22);
  local.writeUInt16LE(nameBuf.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(data.length, 20);
  central.writeUInt32LE(Buffer.byteLength(content), 24);
  central.writeUInt16LE(nameBuf.length, 28);
  central.writeUInt32LE(0, 42);
  const cdOffset = local.length + nameBuf.length + data.length;
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(central.length + nameBuf.length, 12);
  eocd.writeUInt32LE(cdOffset, 16);
  return Buffer.concat([local, nameBuf, data, central, nameBuf, eocd]);
}

const bytes = (...parts: Array<string | number[]>) =>
  new Uint8Array(
    Buffer.concat(parts.map((p) => (typeof p === "string" ? Buffer.from(p, "latin1") : Buffer.from(p))))
  );

describe("course media uploads", () => {
  it("recognises video, caption and office file signatures", () => {
    expect(verifyMagicBytes(bytes([0, 0, 0, 0x20], "ftypisom"), "video/mp4")).toBe(true);
    expect(verifyMagicBytes(bytes([0, 0, 0, 0x14], "ftypqt  "), "video/quicktime")).toBe(true);
    expect(verifyMagicBytes(bytes([0x1a, 0x45, 0xdf, 0xa3, 0, 0]), "video/webm")).toBe(true);
    expect(verifyMagicBytes(bytes("WEBVTT\n\n00:00.000 --> 00:01.000\nHi"), "text/vtt")).toBe(true);
    expect(verifyMagicBytes(bytes("1\n00:00:00,000 --> 00:00:01,000\nHi\n"), "application/x-subrip")).toBe(true);
    expect(
      verifyMagicBytes(
        bytes([0x50, 0x4b, 0x03, 0x04, 0, 0]),
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      )
    ).toBe(true);
    expect(verifyMagicBytes(bytes("%PDF-1.7\n"), "application/pdf")).toBe(true);
  });

  it("rejects disguised HTML and mismatched content", () => {
    expect(verifyMagicBytes(bytes("<!DOCTYPE html><script>x</script>"), "text/plain")).toBe(false);
    expect(verifyMagicBytes(bytes("<svg onload=alert(1)>"), "text/vtt")).toBe(false);
    expect(verifyMagicBytes(bytes("%PDF-1.7\n"), "video/mp4")).toBe(false);
    expect(verifyMagicBytes(bytes("hello world"), "application/pdf")).toBe(false);
  });

  it("applies a size limit per file type", () => {
    expect(maxPublicMediaBytes("video/mp4")).toBeGreaterThan(maxPublicMediaBytes("image/png"));
    expect(maxPublicMediaBytes("application/pdf")).toBeGreaterThanOrEqual(50 * 1024 * 1024);
  });
});

describe("syllabus extraction", () => {
  it("extracts paragraphs from a .docx", () => {
    const xml =
      '<?xml version="1.0"?><w:document><w:body>' +
      "<w:p><w:r><w:t>Week 1: Intro &amp; Setup</w:t></w:r></w:p>" +
      "<w:p><w:r><w:t>Week 2: Variables</w:t></w:r></w:p>" +
      "</w:body></w:document>";
    const text = extractDocxText(makeZip("word/document.xml", xml));
    expect(text).toBe("Week 1: Intro & Setup\nWeek 2: Variables");
  });

  it("reads plain text and rejects fake files", async () => {
    const ok = await extractSyllabusText({
      fileName: "s.txt",
      mimeType: "text/plain",
      dataBase64: Buffer.from("Module 1\nModule 2").toString("base64"),
    });
    expect(ok.text).toBe("Module 1\nModule 2");
    await expect(
      extractSyllabusText({
        fileName: "s.docx",
        mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        dataBase64: Buffer.from("not a zip").toString("base64"),
      })
    ).rejects.toThrow(/valid Word/);
    await expect(
      extractSyllabusText({
        fileName: "s.pdf",
        mimeType: "application/pdf",
        dataBase64: Buffer.from("not a pdf").toString("base64"),
      })
    ).rejects.toThrow(/valid PDF/);
  });
});
