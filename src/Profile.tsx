import { t } from "./i18n";
import { useRef, useState } from "react";
import { ActivityStats } from "./Activities";
import Stats from "./Stats";
import { MyRuns } from "./Runs";
import { Moon, TitlePicker, pinOf } from "./Bits";
import { exportAll, importAll, setLanguage, setProfile, storageWorks, useData, wipe, type Pin, type Profile as P, type Saved } from "./store";
import { img } from "./tmdb";

const emojis = ["🌙", "🎬", "🍿", "🎞️", "🎭", "👻", "🚀", "🦇", "🐉", "🕵️", "🧙", "🎸"];
const tabs = [["overview", "Overview"], ["runs", "My runs"], ["watchlist", "Watchlist"], ["stats", "Stats"]] as const;
type Tab = (typeof tabs)[number][0] | "settings";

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
        <p>{item.title}</p>{item.rating && <span className="muted">{t("You gave it {rating}", { rating: item.rating })}</span>}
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

function Editor({ onDone }: { onDone: () => void }) {
  const { profile: p, language } = useData();
  const [note, setNote] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const restore = useRef<HTMLInputElement>(null);
  const down = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([exportAll()], { type: "application/json" }));
    a.download = `fable-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click(); URL.revokeObjectURL(a.href);
  };
  return (<>
    <div className="editor-bar"><div><strong>{t("Edit profile")}</strong><p className="muted">{t("Changes are saved on this device automatically.")}</p></div><button className="pill gold" onClick={onDone}>{t("Save profile")}</button></div>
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
    <section>
      <h2>{t("Avatar")}</h2>
      <div className="row">{emojis.map(e => <button key={e} className={"mini big" + (p.avatar.type === "emoji" && p.avatar.value === e ? " on" : "")} aria-label={t("Use {emoji} as avatar", { emoji: e })} onClick={() => setProfile({ avatar: { type: "emoji", value: e } })}>{e}</button>)}</div>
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
    <section>
      <h2>{t("Your data")}</h2>
      <p className="muted">{t("Everything is saved in this browser only. Download a backup to keep it safe or to move to another device.")}</p>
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
        <button className="pill" onClick={() => { if (confirm(t("Erase everything saved on this device? This can’t be undone."))) wipe(); }}>{t("Erase everything")}</button>
      </div>
      {note && <p role="alert">{t(note)}</p>}
    </section>
  </>);
}

export default function Profile() {
  const d = useData();
  const [tab, setTab] = useState<Tab>("overview");
  const rows = Object.values(d.titles);
  const watched = rows.filter(r => r.watched_at).sort((a, b) => b.watched_at!.localeCompare(a.watched_at!));
  const rated = rows.filter(r => r.rating);
  const average = rated.length ? (rated.reduce((s, r) => s + r.rating!, 0) / rated.length).toFixed(1) : "–";
  const p = d.profile;
  return (<>
    <section className="phead">
      <Avatar a={p.avatar} />
      <h1>{p.name || t("Movie lover")}</h1>
      {p.bio && <p>{p.bio}</p>}
      <div className="profile-actions"><button className={`pill${tab === "settings" ? " gold" : ""}`} aria-pressed={tab === "settings"} onClick={() => setTab("settings")}>{t("Edit profile")}</button><button className="pill gold" onClick={() => { setProfile({}); setTab("overview"); }}>{t("Save profile")}</button></div>
      <dl className="pstats">{([
        ["Movies", watched.filter(r => r.kind === "movie").length],
        ["TV Shows", watched.filter(r => r.kind === "tv").length],
        ["Rating", average],
        ["My runs", d.runs.length],
      ] as const).map(([n, v]) => <div key={n}><dt>{t(n)}</dt><dd>{v}</dd></div>)}</dl>
    </section>
    <div className="row ptabs" role="tablist">{tabs.map(([k, n]) => <button key={k} role="tab" className={"pill" + (tab === k ? " gold" : "")} aria-selected={tab === k} onClick={() => setTab(k)}>{t(n)}</button>)}</div>
    {tab === "overview" && <>
      <section>
        <h2>{t("Top 4")}</h2>
        {!p.top.length ? <p className="muted">{t("Pin your four favourites in")} <button className="link" onClick={() => setTab("settings")}>{t("Edit profile")}</button>.</p> :
          <div className="grid">{p.top.map((t: Pin) => <a key={t.kind + t.tmdb_id} href={`#title/${t.kind}/${t.tmdb_id}`}><div className="art poster">{t.poster_path && <img src={img(t.poster_path)} alt="" />}</div><p>{t.title}</p></a>)}</div>}
      </section>
      <Collection name={t("Recently watched")} items={watched} />
      <Collection name={t("Favourites")} items={rows.filter(r => r.favourite)} />
      <Collection name={t("Rated")} items={rated} />
    </>}
    {tab === "runs" && <MyRuns />}
    {tab === "watchlist" && <Collection name={t("Watchlist")} items={rows.filter(r => r.watchlist)} />}
    {tab === "stats" && <>
      <section className="runhead"><Moon value={watched.length} max={100} size={56} /><p>{t("{count} of 100 titles on the way to a full moon.", { count: watched.length })}</p></section>
      <Stats watched={watched} />
      <ActivityStats />
    </>}
    {tab === "settings" && <Editor onDone={() => setTab("overview")} />}
  </>);
}
