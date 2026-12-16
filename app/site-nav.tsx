"use client";
// Top navigation shown on every page. Highlights the page you are on.
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Home", match: (p: string) => p === "/" },
  { href: "/karthik", label: "Karthik", match: (p: string) => p.startsWith("/karthik") },
  { href: "/family/1", label: "Family", match: (p: string) => p.startsWith("/family") },
  { href: "/anand", label: "Mr Anand", match: (p: string) => p.startsWith("/anand") },
  { href: "/health", label: "Health", match: (p: string) => p.startsWith("/health") },
];

export default function SiteNav() {
  const path = usePathname() ?? "/";
  return (
    <nav className="nav" aria-label="Main">
      <div className="nav-inner">
        <a href="/" className="brand"><span className="brand-mark" aria-hidden="true" /><span className="word">Anchorline</span></a>
        <div className="navlinks">
          {LINKS.map((l) => (<a key={l.href} href={l.href} aria-current={l.match(path) ? "page" : undefined}>{l.label}</a>))}
        </div>
      </div>
    </nav>
  );
}
