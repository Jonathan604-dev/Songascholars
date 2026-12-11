import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { brandConfig } from "@/lib/config/brand.config";

export const alt = `${brandConfig.organizationName} — ${brandConfig.philosophy}`;
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default async function OpenGraphImage() {
  let logoDataUrl: string | null = null;
  try {
    const logoBytes = await readFile(
      path.join(
        process.cwd(),
        "public",
        "logo",
        "Songa Scholars Foundation Logo.png"
      )
    );
    logoDataUrl = `data:image/png;base64,${logoBytes.toString("base64")}`;
  } catch {
    logoDataUrl = null;
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#14265B",
          color: "#FFFFFF",
          padding: "64px",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "24px",
          }}
        >
          {logoDataUrl && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: "#FFFFFF",
                borderRadius: "16px",
                padding: "12px",
              }}
            >
              <img
                src={logoDataUrl}
                alt={brandConfig.organizationName}
                width={84}
                height={84}
                style={{ objectFit: "contain" }}
              />
            </div>
          )}
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span
              style={{
                fontSize: "20px",
                fontWeight: 700,
                letterSpacing: "0.14em",
                color: "#EF863E",
                textTransform: "uppercase",
              }}
            >
              KIGALI, RWANDA
            </span>
            <span style={{ fontSize: "34px", fontWeight: 700, marginTop: "4px" }}>
              {brandConfig.organizationName}
            </span>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div
            style={{
              fontSize: "56px",
              fontWeight: 700,
              lineHeight: 1.15,
              color: "#FFFFFF",
            }}
          >
            {brandConfig.philosophy}
          </div>
          <div
            style={{
              fontSize: "26px",
              lineHeight: 1.4,
              color: "#E6EAF4",
              maxWidth: "960px",
            }}
          >
            {brandConfig.mission}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderTop: "2px solid rgba(239, 134, 62, 0.45)",
            paddingTop: "24px",
            fontSize: "20px",
            color: "#FDEEE3",
          }}
        >
          <span>Songa Leadership Academy · Songa Girls Initiative</span>
          <span>{brandConfig.email}</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
