import { t } from "./i18n";
import { getLanguage, useData } from "./store";
import { Icon } from "./Art";
import { img } from "./tmdb";
import { useSyncExternalStore } from "react";
import { getStoredSession, getSyncState, subscribeSync } from "./auth";
import { useLayoutEffect, useRef, useState } from "react";

export function SyncBadge() {
  const session = getStoredSession();
  const state = useSyncExternalStore(subscribeSync, getSyncState, () => "idle" as const);
  if (!session || state === "idle") return null;
  const label = state === "saving" ? t("Saving…") : state === "saved" ? t("Saved ✓") : state === "offline" ? t("Offline — will retry") : t("Save failed — retrying");
  return <span className={"sync-badge sync-" + state} role="status">{label}</span>;
}

export const pages = ["home", "library", "activities", "profile"] as const;
// "archive" is not a primary tab any more — it is reached from Profile (like My runs) —
// but the route still exists, so the page type keeps it.
export type Page = (typeof pages)[number] | "archive";

const icons: Record<Page, string> = {
  home: "M4 11q0-2 2-3.5l4-3q2-1.5 4 0l4 3q2 1.5 2 3.5v6q0 4-4 4H8q-4 0-4-4zM9 16q3 2 6 0",
  library: "M4 5h16v4H4zM5 9v10h14V9M9 9v10M15 9v10M8 3h8",
  activities: "M12 3q1 8 9 9q-8 1-9 9q-1-8-9-9q8-1 9-9zM19 3v4M17 5h4",
  archive: "M4 21h16M5 21v-2.5h14V21M12 18.5V9M9 9V6.8C9 5.3 10.2 4 12 4s3 1.3 3 2.8V9M7.5 9h9M7 12.5h10",
  profile: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M8 14q4 4 8 0M9 9v1M15 9v1",
};

const Links = ({ page, withIcons = false }: { page: Page; withIcons?: boolean }) => <>{pages.map(p =>
  <a key={p} href={"#" + p} data-page={p} aria-current={p === page ? "page" : undefined}>
    {withIcons && <svg className="tab-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[p]} /></svg>}
    {t(p[0].toUpperCase() + p.slice(1))}</a>)} </>;

export const Header = ({ page }: { page: Page }) => {
  const { avatar } = useData().profile;
  return (
    <header>
      <a className="logo" href="#home" aria-label={getLanguage() === "ar" ? "FABLE - الرئيسية" : "FABLE home"}>
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M15 2a10 10 0 1 0 7 15A8 8 0 0 1 15 2z"/></svg>
        <span>FABLE</span>
      </a>
      <nav className="top"><Links page={page} /></nav>
      <div className="hactions">
        <a className="search" href="#library?focus=1" aria-label={t("Search")}><Icon name="search" size={26} /><span>{t("Search")}</span></a>
        <a className="settings-link" href="#settings" aria-label={t("Settings")}><Icon name="gear" /></a>
        <a className="me" href="#profile" aria-label={t("Profile")}>
          {avatar.type === "emoji" ? avatar.value : <img src={avatar.type === "poster" ? img(avatar.value, 92) : avatar.value} alt="" />}
        </a>
      </div>
    </header>
  );
};

export const TabBar = ({ page }: { page: Page }) => {
  const navRef = useRef<HTMLElement>(null);
  const [indicator, setIndicator] = useState({ x: 0, width: 0, ready: false });

  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const update = () => {
      const active = nav.querySelector<HTMLElement>(`a[data-page="${page}"]`);
      if (!active) return;
      const navRect = nav.getBoundingClientRect();
      const linkRect = active.getBoundingClientRect();
      setIndicator({ x: linkRect.left - navRect.left, width: linkRect.width, ready: navRect.width > 0 });
    };
    update();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    if (observer) observer.observe(nav);
    window.addEventListener("resize", update);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [page]);

  return <nav ref={navRef} className="tabs" aria-label={getLanguage() === "ar" ? "التنقل الرئيسي" : "Main navigation"}>
    <span className="tab-indicator" aria-hidden="true" style={{ width: indicator.width, transform: `translateX(${indicator.x}px)`, opacity: indicator.ready ? 1 : 0 }} />
    <Links page={page} withIcons />
  </nav>;
};
