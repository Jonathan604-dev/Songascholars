import QRCode from "qrcode";
import { siteConfig } from "@/lib/config/site.config";

/** The public page where anyone can check a certificate. */
export function certificateCheckUrl(code: string): string {
  return `${siteConfig.siteUrl.replace(/\/+$/, "")}/certificates?code=${encodeURIComponent(code)}`;
}

/** The dark squares of a QR code, as rows from top to bottom. */
export function qrSquares(text: string): boolean[][] {
  const { size, data } = QRCode.create(text, { errorCorrectionLevel: "M" }).modules;
  return Array.from({ length: size }, (_, row) =>
    Array.from({ length: size }, (_, col) => Boolean(data[row * size + col]))
  );
}
