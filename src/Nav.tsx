import { t } from "./i18n";
import { getLanguage, useData } from "./store";
import { Icon } from "./Art";
import { img } from "./tmdb";
import { useSyncExternalStore } from "react";
import { getStoredSession, getSyncState, subscribeSync } from "./auth";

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
  home: "M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10",
  library: "M4 4h16v16H4zM8 4v16M16 4v16M4 9h4M4 15h4M16 9h4M16 15h4",
  activities: "M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.700 19.4l1.200-6-4.500-4.1 6-.7z",
  archive: "M4 21h16M5 21v-2.5h14V21M12 18.5V9M9 9V6.8C9 5.3 10.2 4 12 4s3 1.3 3 2.8V9M7.5 9h9M7 12.5h10",
  profile: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.600-6 8-6s8 2 8 6",
};

const Links = ({ page, withIcons = false }: { page: Page; withIcons?: boolean }) => <>{pages.map(p =>
  <a key={p} href={"#" + p} aria-current={p === page ? "page" : undefined}>
    {withIcons && <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[p]} /></svg>}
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

export const TabBar = ({ page }: { page: Page }) => <nav className="tabs"><Links page={page} withIcons /></nav>;
