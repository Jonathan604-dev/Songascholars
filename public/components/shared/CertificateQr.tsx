import { certificateCheckUrl, qrSquares } from "@/lib/utils/qr";

/** Scanning it opens the page that says whether the certificate is real. */
export function CertificateQr({ code, className }: { code: string; className?: string }) {
  const squares = qrSquares(certificateCheckUrl(code));
  const size = squares.length + 4;
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label="QR code to check this certificate"
      shapeRendering="crispEdges"
      className={className}
    >
      <rect width={size} height={size} fill="#fff" />
      <path
        fill="#14265B"
        d={squares
          .flatMap((row, y) => row.map((dark, x) => (dark ? `M${x + 2} ${y + 2}h1v1h-1z` : "")))
          .join("")}
      />
    </svg>
  );
}
