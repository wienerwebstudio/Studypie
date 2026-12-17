import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "StudyPie",
    short_name: "StudyPie",
    description: "Deine persönliche KI-Lernplattform – Karteikarten, Quiz, Lernplan und Pie, die alles erklärt.",
    lang: "de",
    dir: "ltr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#fff0f5",
    theme_color: "#fff0f5",
    categories: ["education", "productivity"],
    icons: [
      { src: "/icons/icon-72.png", sizes: "72x72", type: "image/png" },
      { src: "/icons/icon-96.png", sizes: "96x96", type: "image/png" },
      { src: "/icons/icon-128.png", sizes: "128x128", type: "image/png" },
      { src: "/icons/icon-144.png", sizes: "144x144", type: "image/png" },
      { src: "/icons/icon-152.png", sizes: "152x152", type: "image/png" },
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-256.png", sizes: "256x256", type: "image/png" },
      { src: "/icons/icon-384.png", sizes: "384x384", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
    shortcuts: [
      { name: "Karten lernen", short_name: "Lernen", url: "/lernen", icons: [{ src: "/icons/icon-96.png", sizes: "96x96" }] },
      { name: "Mit Pie chatten", short_name: "Pie", url: "/chat", icons: [{ src: "/icons/icon-96.png", sizes: "96x96" }] },
      { name: "Pomodoro-Timer", short_name: "Timer", url: "/timer", icons: [{ src: "/icons/icon-96.png", sizes: "96x96" }] },
    ],
  };
}
