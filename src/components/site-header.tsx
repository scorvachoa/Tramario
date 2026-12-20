"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import BrandMark from "./brand-mark";
import ThemeToggle from "./theme-toggle";

const links = [
  { href: "/", label: "Inicio" },
  { href: "/planificador", label: "Planificador" },
  { href: "/cookie-guide", label: "Guía de importación" },
];

export default function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const pendingTop = useRef(false);
  useEffect(() => {
    if (!pendingTop.current || pathname !== "/") return;
    pendingTop.current = false;
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname]);
  function goHome(event: React.MouseEvent<HTMLAnchorElement>) {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    event.preventDefault();
    pendingTop.current = true;
    if (pathname === "/") {
      pendingTop.current = false;
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    } else router.push("/", { scroll: true });
  }
  return (
    <>
      <a className="skip-link" href="#contenido">
        Saltar al contenido
      </a>
      <header className="topbar shared-header">
        <Link
          href="/"
          className="wordmark"
          aria-label="Tramario, inicio"
          onClick={goHome}
        >
          <span className="brand-symbol" aria-hidden="true">
            <BrandMark className="header-mark" />
          </span>
          Tramario<span className="brand-dot">.</span>
        </Link>
        <nav aria-label="Navegación principal">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={pathname === link.href ? "page" : undefined}
              onClick={link.href === "/" ? goHome : undefined}
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <ThemeToggle />
      </header>
    </>
  );
}
