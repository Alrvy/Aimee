import "@fontsource-variable/dm-sans/wght.css";
import "@fontsource/instrument-serif/latin-400.css";
import "./style.css";
import "./aimee.css";
import type { Metadata } from "next";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

const schoolImages = [
  "aimee-campus.webp",
  "aimee-panorama.webp",
  "aimee-inscriptions.webp",
];
const images = schoolImages.filter((file) =>
  ["public", "apps/web/public"].some((dir) => existsSync(resolve(dir, file))),
);
export const metadata: Metadata = {
  title: "Aimée · Espace scolaire",
  icons: { icon: "/aimee-logo.jpg", apple: "/aimee-logo.jpg" },
  description: "Gestion scolaire du Groupe Scolaire Aimée, Hippodrome, Bamako.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body
        data-campus={
          images.includes("aimee-campus.webp") ||
          images.includes("aimee-panorama.webp")
            ? ""
            : undefined
        }
        data-students-illustration={
          images.includes("aimee-inscriptions.webp") ? "" : undefined
        }
        data-school-photo={
          images.includes("aimee-campus.webp") ? "" : undefined
        }
      >
        {children}
      </body>
    </html>
  );
}
