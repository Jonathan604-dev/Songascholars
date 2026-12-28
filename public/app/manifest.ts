import type { MetadataRoute } from "next";

/** Lets students put Songa Academy on their phone like an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Songa Academy",
    short_name: "Songa",
    description: "Courses, lessons and live classes of Songa Scholars Foundation.",
    id: "/applicant",
    start_url: "/applicant",
    scope: "/",
    display: "standalone",
    background_color: "#14265B",
    theme_color: "#14265B",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
