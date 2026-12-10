import "@fontsource-variable/dm-sans/wght.css";
import "@fontsource/instrument-serif/latin-400.css";
import "./style.css";
import "./aimee.css";
import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Aimée · Espace scolaire",
  icons: { icon: "/aimee-logo.jpg", apple: "/aimee-logo.jpg" },
  description: "Gestion scolaire du Groupe Scolaire Aimée, Hippodrome, Bamako.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
