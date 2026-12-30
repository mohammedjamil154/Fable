import { t } from "./i18n";
import { useRef, useState } from "react";
import { ActivityStats } from "./Activities";
import Stats from "./Stats";
import { MyRuns, RunPage } from "./Runs";
import { Moon, TitlePicker, pinOf } from "./Bits";
import { Backdrop, Icon, type IconName } from "./Art";
import { defaultCustomTheme, exportAll, importAll, keyOf, normalizeCustomTheme, setCustomTheme, setLanguage, setProfile, setShowBannerArt, setTheme, storageWorks, useData, wipe, type Pin, type Profile as P, type Saved } from "./store";
import { img } from "./tmdb";
import { getStoredSession, logout } from "./auth";
import { LoginForm, RegisterForm } from "./AuthGate";

const emojis = ["🌙", "🎬", "🍿", "🎞️", "🎭", "👻", "🚀", "🦇", "🐉", "🕵️", "🧙", "🎸"];
function Avatar({ a, size = 88 }: { a: P["avatar"]; size?: number }) {
  return (<span className="avatar" style={{ width: size, height: size, fontSize: size * 0.5 }}>
    {a.type === "emoji" ? a.value : <img src={a.type === "poster" ? img(a.value, 185) : a.value} alt="" />}</span>);
}

function Collection({ name, items }: { name: string; items: Saved[] }) {
  const [shown, setShown] = useState(12);
  return (<section>
    <h2>{t(name)} ({items.length})</h2>
    {!items.length ? <p className="muted">{t("Nothing here yet.")} <a href="#library">{t("Browse the Library")}</a></p> :
      <div className="grid">{items.slice(0, shown).map(item => <a key={item.kind + item.tmdb_id} href={`#title/${item.kind}/${item.tmdb_id}`}>
        <div className="art poster">{item.poster_path && <img src={img(item.poster_path)} alt="" loading="lazy" />}</div>
        <p><bdi>{item.title}</bdi></p>{item.rating && <span className="muted">{t("You gave it {rating}", { rating: item.rating })}</span>}
      </a>)}</div>}
    {items.length > shown && <button className="pill" onClick={() => setShown(shown + 12)}>{t("Show more")}</button>}
  </section>);
}

async function squarePhoto(file: File) {
  const bmp = await createImageBitmap(file), m = Math.min(bmp.width, bmp.height), c = document.createElement("canvas");
  c.width = c.height = 256;
  c.getContext("2d")!.drawImage(bmp, (bmp.width - m) / 2, (bmp.height - m) / 2, m, m, 0, 0, 256, 256);
  return c.toDataURL("image/jpeg", 0.85);
}

function GoalInput() {
  const { profile } = useData();
  return (<label className="cine-goal">{t("Films you want to watch this year")}
    <input type="number" inputMode="numeric" min={1} max={1000} defaultValue={profile.goal} onChange={e => { const n = Math.round(Number(e.target.value)); if (n >= 1 && n <= 1000) setProfile({ goal: n }); }} />
  </label>);
}

function Cover() {
  const { profile: p } = useData();
  const [missing, setMissing] = useState(false);
  return (<section>
    <h2>{t("Cover image")}</h2>
    <p className="muted">{t("Pick a film or show and one of its scenes becomes your cover.")}</p>
    {p.banner && <><img className="cine-preview" src={p.banner} alt="" /><button type="button" className="pill" onClick={() => setProfile({ banner: null })}>{t("Remove cover")}</button></>}
    <TitlePicker label={t("Find a scene")} onPick={f => { const path = f.t.backdrop_path; setMissing(!path); if (path) setProfile({ banner: img(path, 780) }); }} />
    {missing && <p role="alert">{t("This title has no scene image. Try another one.")}</p>}
  </section>);
}

function AccountSection() {
  const session = getStoredSession();
  const [showRegister, setShowRegister] = useState(false);
  if (session) return (<section>
    <h2>{t("Account")}</h2>
    <p className="muted">{t("Signed in as {email}", { email: session.user.email })}</p>
    <p className="muted">{t("Your data is saved on the server and follows your account.")}</p>
    <div className="row"><button className="pill" onClick={() => { void logout(); }}>{t("Sign out")}</button></div>
  </section>);
  return (<section>
    <h2>{t("Account")}</h2>
    <p className="muted">{t("You're browsing as a guest. Your data stays on this device only.")}</p>
    <p className="muted">{t("Sign in or create an account to back up your data on the server.")}</p>
    {showRegister ? <RegisterForm /> : <LoginForm />}
    <p className="muted">{showRegister
      ? <>{t("Already have an account? Sign in")} <button type="button" className="auth-link" onClick={() => setShowRegister(false)}>{t("Sign in")}</button></>
      : <>{t("New here? Create an account")} <button type="button" className="auth-link" onClick={() => setShowRegister(true)}>{t("Create account")}</button></>}</p>
  </section>);
}

function DataSection() {
  const [note, setNote] = useState("");
  const restore = useRef<HTMLInputElement>(null);
  const down = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([exportAll()], { type: "application/json" }));
    a.download = `fable-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click(); URL.revokeObjectURL(a.href);
  };
  return (
    <section>
      <h2>{t("Your data")}</h2>
      <p className="muted">{getStoredSession() ? t("Your data is saved on the server and in this browser. Download a backup to keep an extra copy.") : t("Everything is saved in this browser only. Download a backup to keep it safe or to move to another device.")}</p>
      {!storageWorks && <p role="alert">{t("This browser is blocking storage, so nothing can be saved. Try another browser or turn off private mode.")}</p>}
      <div className="row">
        <button className="pill gold" onClick={down}>{t("Download backup")}</button>
        <button className="pill" onClick={() => restore.current?.click()}>{t("Restore from backup")}</button>
        <input ref={restore} type="file" accept="application/json,.json" hidden onChange={async e => {
          const f = e.target.files?.[0]; if (!f) return;
          const err = importAll(await f.text());
          if (err) setNote(err); else location.reload();
          e.target.value = "";
        }} />
        <button className="pill" onClick={() => { if (confirm(getStoredSession() ? t("Erase everything on this device and on your account? This can’t be undone.") : t("Erase everything saved on this device? This can’t be undone."))) wipe(); }}>{t("Erase everything")}</button>
      </div>
      {note && <p role="alert">{t(note)}</p>}
    </section>
  );
}

function Editor({ onDone }: { onDone: () => void }) {
  const { profile: p, language } = useData();
  const [note, setNote] = useState("");
  const file = useRef<HTMLInputElement>(null);
  return (<>
    <div className="editor-bar"><div><strong>{t("Edit profile")}</strong><p className="muted">{t("Changes save automatically.")}</p></div><button className="pill gold" onClick={onDone}>{t("Save profile")}</button></div>
    <section>
      <h2>{t("Language")}</h2>
      <select aria-label={t("Language")} value={language} onChange={e => setLanguage(e.target.value as "en" | "ar")}>
        <option value="en">{t("English")}</option><option value="ar">{t("Arabic")}</option>
      </select>
    </section>
    <section>
      <h2>{t("About you")}</h2>
      <div className="filters"><input aria-label={t("Display name")} placeholder={t("Display name")} maxLength={30} value={p.name} onChange={e => setProfile({ name: e.target.value })} /></div>
      <div className="filters"><textarea aria-label={t("Bio")} placeholder={t("A short bio")} maxLength={160} value={p.bio} onChange={e => setProfile({ bio: e.target.value })} /></div>
    </section>
    <Cover />
    <section><h2>{t("Yearly goal")}</h2><GoalInput /></section>
    <section>
      <h2>{t("Avatar")}</h2>
      <div className="row avatar-grid">{emojis.map(e => <button key={e} className={"mini big" + (p.avatar.type === "emoji" && p.avatar.value === e ? " on" : "")} aria-label={t("Use {emoji} as avatar", { emoji: e })} onClick={() => setProfile({ avatar: { type: "emoji", value: e } })}>{e}</button>)}</div>
      <div className="row">
        <button className="pill" onClick={() => file.current?.click()}>{t("Upload a photo")}</button>
        <input ref={file} type="file" accept="image/*" hidden onChange={async e => {
          const f = e.target.files?.[0]; if (!f) return;
          try { setProfile({ avatar: { type: "photo", value: await squarePhoto(f) } }); setNote(""); } catch { setNote("Couldn’t use that image."); }
          e.target.value = "";
        }} />
      </div>
      <p className="muted">{t("Or use a poster as your avatar:")}</p>
      <TitlePicker label={t("Find a poster")} onPick={f => f.t.poster_path && setProfile({ avatar: { type: "poster", value: f.t.poster_path } })} />
    </section>
    <section>
      <h2>{t("Top 4 favourites ({count} of 4)", { count: p.top.length })}</h2>
      <div className="row">{p.top.map(t => <button key={t.kind + t.tmdb_id} className="pill" onClick={() => setProfile({ top: p.top.filter(x => x !== t) })}>{t.title} ✕</button>)}</div>
      {p.top.length < 4 && <TitlePicker label={t("Add a favourite")} onPick={f => { const n = pinOf(f); if (!p.top.some(x => x.kind === n.kind && x.tmdb_id === n.tmdb_id)) setProfile({ top: [...p.top, n] }); }} />}
    </section>
    <DataSection />
  </>);
}

const shelves = [["favourites", "Favourites"], ["watchlist", "Watchlist"], ["journey", "Journey"], ["runs", "Runs"], ["archive", "Archive"]] as const;
type Shelf = (typeof shelves)[number][0];
const titles: Record<string, string> = { favourites: "Favourites", watchlist: "Watchlist", journey: "Journey", runs: "My runs", stats: "Your progress", edit: "Edit profile" };

const BackBar = ({ title, to }: { title: string; to: string }) => (
  <div className="cine-bar">
    <a className="cine-back" href={to} aria-label={t("Back")}><Icon name="back" /></a>
    <h1>{t(title)}</h1>
  </div>);

const Posters = ({ items }: { items: Pin[] }) => {
  const { titles: saved } = useData();
  return <div className="cine-shelf">{items.map(i => { const rating = saved[keyOf(i.kind, i.tmdb_id)]?.rating; return <a key={i.kind + i.tmdb_id} href={`#title/${i.kind}/${i.tmdb_id}`} aria-label={rating ? `${i.title}, ${t("You gave it {rating}", { rating })}` : i.title}>
    {i.poster_path ? <img src={img(i.poster_path)} alt="" loading="lazy" /> : <span><bdi>{i.title}</bdi></span>}
    {rating && <b>★ {rating}</b>}
  </a>; })}</div>;
};

export default function Profile({ route = "" }: { route?: string }) {
  const d = useData();
  const [shelf, setShelf] = useState<Shelf>("favourites");
  const rows = Object.values(d.titles);
  const watched = rows.filter(r => r.watched_at).sort((a, b) => b.watched_at!.localeCompare(a.watched_at!));
  const rated = rows.filter(r => r.rating);
  const average = rated.length ? (rated.reduce((s, r) => s + r.rating!, 0) / rated.length).toFixed(1) : "–";
  const p = d.profile;
  const name = p.name || t("Movie lover");
  const favourites = [...new Map([...p.top, ...rows.filter(r => r.favourite)].map(x => [keyOf(x.kind, x.tmdb_id), x])).values()];
  const watchlist = rows.filter(r => r.watchlist);
  const inRuns = new Set(d.runs.flatMap(r => r.items.map(x => keyOf(x.kind, x.tmdb_id))));
  const archiveCount = rows.filter(r => r.watched_at || r.rating || r.favourite || r.watchlist || inRuns.has(keyOf(r.kind, r.tmdb_id))).length;
  const year = new Date().getFullYear();
  const thisYear = watched.filter(r => r.kind === "movie" && new Date(r.watched_at!).getFullYear() === year).length;
  const percent = Math.min(100, Math.round(thisYear / p.goal * 100));
  const progress = t("{done} of {goal} films this year", { done: thisYear, goal: p.goal });
  const view = route.startsWith("?edit") ? "edit" : route.slice(1);

  if (view === "runs") return <MyRuns />;
  if (view.startsWith("run/")) return <RunPage id={view.slice(4)} />;

  if (titles[view]) return (<>
    <BackBar title={titles[view]} to="#profile" />
    {view === "edit" && <Editor onDone={() => { location.hash = "#profile"; }} />}
    {view === "favourites" && <>
      {p.top.length > 0 && <section><h2>{t("Top 4")}</h2><Posters items={p.top} /></section>}
      <Collection name="Favourites" items={rows.filter(r => r.favourite)} />
      <Collection name="Rated" items={rated} />
    </>}
    {view === "watchlist" && <Collection name="Watchlist" items={watchlist} />}
    {view === "journey" && <>
      <a className="pill cine-wide" href="#activities/journey">{t("Movie Journey")}</a>
      <Collection name="Recently watched" items={watched} />
    </>}
    {view === "stats" && <>
      <section className="prog-hero">
        <div className="prog-moon"><Moon value={thisYear} max={p.goal} size={88} /></div>
        <div className="prog-hero-copy">
          <p className="prog-percent">{percent}%</p>
          <p className="prog-line">{progress}</p>
          <p className="muted">{thisYear >= p.goal ? t("Goal reached!") : t("Keep watching, {name}.", { name })}</p>
          <div className="prog-track prog-track-lg" role="progressbar" aria-label={progress} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${percent}%` }} /></div>
        </div>
      </section>
      <dl className="prog-counters">
        <div><dd>{watched.length}</dd><dt>{t("Titles watched")}</dt></div>
        <div><dd>{watched.filter(r => r.kind === "movie").length}</dd><dt>{t("Movies")}</dt></div>
        <div><dd>{watched.filter(r => r.kind === "tv").length}</dd><dt>{t("TV Shows")}</dt></div>
        <div><dd>{average}</dd><dt>{t("Average rating")}</dt></div>
      </dl>
      <section className="prog-card prog-goal"><GoalInput /></section>
      <Stats watched={watched} />
      <ActivityStats />
    </>}
  </>);

  const stats: [IconName, string, string | number][] = [
    ["reel", "Movies", watched.filter(r => r.kind === "movie").length],
    ["tv", "TV Shows", watched.filter(r => r.kind === "tv").length],
    ["star", "Rating", average],
    ["trophy", "My runs", d.runs.length],
    ["archive", "Archive", archiveCount],
  ];
  const items: Pin[] = shelf === "favourites" ? favourites : shelf === "watchlist" ? watchlist : watched;

  return (<>
    <section className="cine-hero">
      <Backdrop src={p.banner} />
      <Avatar a={p.avatar} size={104} />
      <div className="cine-who">
        <h1 dir="auto">{name}</h1>
        <p dir="auto">{p.bio || t("Cinema enthusiast")}</p>
        <a className="cine-edit" href="#profile?edit=1"><Icon name="pencil" size={18} />{t("Edit profile")}</a>
      </div>
      <a className="cine-next" href="#settings/account" aria-label={t("Account")}><Icon name="next" /></a>
    </section>

    <dl className="cine-stats">{stats.map(([icon, label, value]) =>
      <div key={label}><dt>{t(label)}</dt><dd>{value}</dd><Icon name={icon} />{label === "My runs" && <a href="#profile/runs" aria-label={t("My runs")} />}{label === "Archive" && <a href="#archive" aria-label={t("Archive")} />}</div>)}</dl>

    <section className="cine-mine">
      <div className="cine-head">
        <h2><Icon name="clapper" />{t("My Cinema")}</h2>
        {(shelf === "runs" || shelf === "archive") ? null : <a href={`#profile/${shelf}`}>{t("View all")}<Icon name="arrow" size={18} /></a>}
      </div>
      <div className="cine-chips" role="tablist">{shelves.map(([k, n]) =>
        <button key={k} type="button" role="tab" aria-selected={shelf === k} onClick={() => k === "runs" ? location.hash = "#profile/runs" : k === "archive" ? location.hash = "#archive" : setShelf(k)}>{t(n)}</button>)}</div>
      {items.length
          ? <Posters items={items.slice(0, 12)} />
          : <p className="cine-empty">{t("Nothing here yet.")} <a href="#library">{t("Browse the Library")}</a></p>}
    </section>

    <section className="cine-progress">
      <Icon name="bars" />
      <h2>{t("Your progress")}</h2>
      <a href="#profile/stats">{t("View details")}<Icon name="arrow" size={16} /></a>
      <Icon name="reel" />
      <div className="cine-track" role="progressbar" aria-label={progress} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${percent}%` }} /></div>
      <b>{percent}%</b>
      <p>{progress}. {thisYear >= p.goal ? t("Goal reached!") : t("Keep watching, {name}.", { name })}</p>
    </section>
  </>);
}

const settings: [string, string, IconName][] = [
  ["account", "Account", "user"], ["edit", "Edit profile", "pencil"], ["language", "Language", "globe"], ["appearance", "Appearance", "palette"],
  ["privacy", "Privacy", "shield"],
  ["about", "About FABLE", "info"], ["help", "Help & Support", "headset"],
];
const notes: Record<string, string> = {
  account: "Sign in to keep your lists, ratings and runs saved on the server — even if you reinstall or switch devices. Guests keep their data on this device only.",
  appearance: "Classic gold is the default look in both languages. Switch to Thmanyah for its orange identity.",
  privacy: "If you are signed in, your lists, ratings and profile are saved on the server so they follow your account. As a guest they stay in this browser. Searches are sent to TMDB to fetch film information.",
  about: "FABLE — discover films and series, build watchlists and track what you have watched.",
  help: "To move to another device, download a backup from Account and restore it there.",
};

function ThemePicker() {
  const { theme, customTheme, showBannerArt } = useData();
  const current = theme === "custom" ? "custom" : theme === "thmanyah" ? "thmanyah" : "classic";
  const colors = normalizeCustomTheme(customTheme);
  const pickColor = (key: keyof typeof colors, value: string) => setCustomTheme({ ...colors, [key]: value });
  return (<section className="theme-picker">
    <div className="theme-options" role="radiogroup" aria-label={t("Appearance")}>
      <button type="button" role="radio" aria-checked={current === "thmanyah"} className={`theme-option theme-thmanyah${current === "thmanyah" ? " on" : ""}`} onClick={() => setTheme("thmanyah")}>
        <span className="theme-swatches" aria-hidden="true"><i /><i /><i /></span><span>{t("Thmanyah")}</span>
      </button>
      <button type="button" role="radio" aria-checked={current === "classic"} className={`theme-option theme-classic${current === "classic" ? " on" : ""}`} onClick={() => setTheme("classic")}>
        <span className="theme-swatches" aria-hidden="true"><i /><i /><i /></span><span>{t("Classic gold")}</span>
      </button>
      <button type="button" role="radio" aria-checked={current === "custom"} className={`theme-option theme-custom${current === "custom" ? " on" : ""}`} onClick={() => setCustomTheme(colors)}>
        <span className="theme-swatches" aria-hidden="true"><i style={{ background: colors.bg }} /><i style={{ background: colors.accent }} /><i style={{ background: colors.text }} /></span><span>{t("Custom")}</span>
      </button>
    </div>
    {current === "custom" && (<div className="custom-colors">
      <p className="muted">{t("Pick your own colours for the background, cards, text and accent.")}</p>
      {([["bg", "Background"], ["panel", "Cards"], ["text", "Text"], ["accent", "Accent"]] as const).map(([key, label]) => (
        <label key={key} className="custom-color-row">
          <span>{t(label)}</span>
          <input type="color" aria-label={t(label)} value={colors[key]} onChange={e => pickColor(key, e.target.value)} />
          <code dir="ltr">{colors[key]}</code>
        </label>))}
      <button type="button" className="pill" onClick={() => setCustomTheme({ ...defaultCustomTheme })}>{t("Reset colours")}</button>
    </div>)}
    <div className="appearance-toggle">
      <div>
        <strong>{t("Corner artwork")}</strong>
        <p className="muted">{t("Show the corner artwork on Home and Library")}</p>
      </div>
      <button type="button" role="switch" aria-checked={showBannerArt !== false} aria-label={t("Corner artwork")} className={`appearance-switch${showBannerArt !== false ? " on" : ""}`} onClick={() => setShowBannerArt(showBannerArt === false)}>
        <span>{t(showBannerArt !== false ? "On" : "Off")}</span>
      </button>
    </div>
  </section>);
}

export function SettingsPage({ section }: { section?: string }) {
  const { language, profile } = useData();
  const open = settings.find(([k]) => k === section && k in notes);
  if (open) return (<div className="cine-settings-body">
    <BackBar title={open[1]} to="#settings" />
    <p>{t(notes[open[0]])}</p>
    {open[0] === "appearance" && <ThemePicker />}
    {(open[0] === "account" || open[0] === "privacy") && <><AccountSection /><DataSection /></>}
  </div>);

  const row = ([key, label, icon]: (typeof settings)[number]) => {
    const inner = <><Icon name={icon} /><span>{t(label)}</span></>;
    if (key === "language") return (<div key={key} className="set-row">{inner}
      <em>{language === "ar" ? "العربية" : "English"}</em><Icon name="next" size={18} />
      <select aria-label={t("Language")} value={language} onChange={e => setLanguage(e.target.value as "en" | "ar")}>
        <option value="en">English</option><option value="ar">العربية</option>
      </select></div>);
    return <a key={key} className="set-row" href={key === "edit" ? "#profile?edit=1" : "#settings/" + key}>{inner}<Icon name="next" size={18} /></a>;
  };
  return (<div className="cine-settings-body">
    <Backdrop src={profile.banner} moon />
    <BackBar title="Settings" to="#profile" />
    <nav className="set-list">{settings.slice(0, 5).map(row)}</nav>
    <nav className="set-list">{settings.slice(5).map(row)}</nav>
  </div>);
}
