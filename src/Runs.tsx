import { t as translate } from "./i18n";
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { addRun, addRunWithItems, addToRun, deleteRun, getRuns, keyOf, markRunComplete, moveInRun, patchRunItem, removeFromRun, renameRun, restoreRun, saveTitle, setRunItems, updateRun, useData, type Pin, type Run } from "./store";
import { PRESETS, presetIdsInUse, seedPin } from "./presets";
import { TitlePicker, pinOf } from "./Bits";
import { Icon } from "./Art";
import { img, titleName, tmdb, useTmdb, type Detail, type Title } from "./tmdb";

const has = (r: Run, p: Pin) => r.items.some(i => i.kind === p.kind && i.tmdb_id === p.tmdb_id);

// "Add to a run" on a title page.
export function RunPicker(t: Pin) {
  const d = useData();
  function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget).get("name")).trim();
    if (!name) return;
    addToRun(addRun(name), t);
    e.currentTarget.reset();
  }
  return (<details><summary>{translate("Add to a run")}</summary>
    {d.runs.map(r => <label key={r.id} className="bar"><input type="checkbox" checked={has(r, t)} onChange={() => has(r, t) ? removeFromRun(r.id, t) : addToRun(r.id, t)} />{r.name}</label>)}
    <form className="filters" onSubmit={create}>
      <input name="name" placeholder={translate("New run name")} aria-label={translate("New run name")} maxLength={80} />
      <button className="pill">{translate("Create and add")}</button>
    </form>
  </details>);
}

// Artwork a run can wear. Without a choice, list cards take turns and the run page shows the city.
const covers = [["/art/run-road.webp", "Road"], ["/art/run-moon.webp", "Moon"], ["/art/run-city.webp", "City"]] as const;

function useProgress(run: Run) {
  const d = useData();
  const seen = (p: Pin) => !!d.titles[keyOf(p.kind, p.tmdb_id)]?.watched_at;
  const done = run.items.filter(seen).length;
  return { seen, done, total: run.items.length, percent: run.items.length ? Math.round(done / run.items.length * 100) : 0 };
}

const Bar = ({ percent, label }: { percent: number; label: string }) =>
  <span className="run-bar" role="progressbar" aria-label={label} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${percent}%` }} /></span>;

// ---------------------------------------------------------------------------
// Toasts + undo (feature 5). One toast at a time; undo restores the exact
// previous state (item order for a film, position for a whole run).
// ---------------------------------------------------------------------------

interface ToastState { id: number; message: ReactNode; undo?: () => void }

let toastSeq = 0;
function useToast() {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dismiss = useCallback(() => { if (timer.current) clearTimeout(timer.current); timer.current = null; setToast(null); }, []);
  const show = useCallback((message: ReactNode, undo?: () => void) => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ id: ++toastSeq, message, undo });
    timer.current = setTimeout(() => setToast(null), 8000);
  }, []);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const node = toast ? (
    <div className="run-toast" role="status" key={toast.id}>
      <span className="run-toast-msg">{toast.message}</span>
      {toast.undo && <button type="button" className="run-toast-btn" onClick={() => { toast.undo?.(); dismiss(); }}>{translate("Undo")}</button>}
      <button type="button" className="run-toast-x" aria-label={translate("Dismiss")} onClick={dismiss}>✕</button>
    </div>
  ) : null;
  return { show, dismiss, node };
}

const removeWithUndo = (run: Run, item: Pin, show: (m: ReactNode, u?: () => void) => void) => {
  const before = [...run.items];
  removeFromRun(run.id, item);
  show(<>{translate("Removed {title}", { title: item.title })}</>, () => setRunItems(run.id, before));
};

const deleteWithUndo = (run: Run, index: number, show: (m: ReactNode, u?: () => void) => void) => {
  const snapshot: Run = { ...run, items: [...run.items] };
  deleteRun(run.id);
  show(<>{translate("Deleted {name}", { name: run.name })}</>, () => restoreRun(snapshot, index));
};

// ---------------------------------------------------------------------------
// Share card (feature 2): the run rendered to a PNG (covers, progress, badge)
// that can be downloaded or handed to the native share sheet.
// ---------------------------------------------------------------------------

const loadImage = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const im = new Image();
  im.crossOrigin = "anonymous";
  im.onload = () => resolve(im);
  im.onerror = reject;
  im.src = src;
});

const roundRect = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
};

async function buildShareCard(run: Run, done: number, percent: number): Promise<Blob | null> {
  const W = 1080, pad = 64, cols = 4, gap = 20;
  const colW = (W - pad * 2 - gap * (cols - 1)) / cols;
  const posterH = colW * 1.5;
  const rows = Math.max(1, Math.ceil(run.items.length / cols));
  const H = 340 + rows * (posterH + 34) + 90;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#130e0a"; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "#d6a56455"; ctx.lineWidth = 2; ctx.strokeRect(14, 14, W - 28, H - 28);
  ctx.fillStyle = "#d6a564"; ctx.font = "600 30px Georgia, serif"; ctx.textAlign = "center";
  ctx.fillText("F A B L E", W / 2, 78);
  ctx.fillStyle = "#f1e2cf"; ctx.font = "700 58px Georgia, serif";
  const name = run.name.length > 34 ? run.name.slice(0, 33) + "…" : run.name;
  ctx.fillText(name, W / 2, 150);
  ctx.fillStyle = "#a8937c"; ctx.font = "400 32px Georgia, serif";
  ctx.fillText(`${done} of ${run.items.length} watched · ${percent}%`, W / 2, 202);
  if (run.items.length && done === run.items.length) {
    ctx.fillStyle = "#d6a564"; ctx.font = "600 30px Georgia, serif";
    ctx.fillText("★ " + translate("Run complete") + " ★", W / 2, 244);
  }
  // progress track
  const bw = W - pad * 2;
  ctx.fillStyle = "#ffffff22"; roundRect(ctx, pad, 262, bw, 16, 8); ctx.fill();
  ctx.fillStyle = "#d6a564"; roundRect(ctx, pad, 262, Math.max(16, bw * percent / 100), 16, 8); ctx.fill();
  const top = 310;
  for (let i = 0; i < run.items.length; i++) {
    const x = pad + (i % cols) * (colW + gap);
    const y = top + Math.floor(i / cols) * (posterH + 34);
    ctx.fillStyle = "#3b3229"; roundRect(ctx, x, y, colW, posterH, 12); ctx.fill();
    const p = run.items[i];
    if (p.poster_path) {
      try {
        const im = await loadImage(img(p.poster_path, 342));
        ctx.save(); roundRect(ctx, x, y, colW, posterH, 12); ctx.clip();
        const s = Math.max(colW / im.width, posterH / im.height);
        ctx.drawImage(im, x + (colW - im.width * s) / 2, y + (posterH - im.height * s) / 2, im.width * s, im.height * s);
        ctx.restore();
      } catch { /* keep the placeholder tile */ }
    }
    ctx.fillStyle = "#f1e2cf"; ctx.font = "400 20px Georgia, serif";
    const t = p.title.length > 22 ? p.title.slice(0, 21) + "…" : p.title;
    ctx.fillText(t, x + colW / 2, y + posterH + 28);
  }
  ctx.fillStyle = "#a8937c"; ctx.font = "400 24px Georgia, serif";
  ctx.fillText(translate("My runs"), W / 2, H - 36);
  return new Promise(res => c.toBlob(res, "image/png"));
}

function ShareRunButton({ run, done, percent }: { run: Run; done: number; percent: number }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  async function share() {
    setBusy(true); setNote("");
    try {
      const blob = await buildShareCard(run, done, percent);
      if (!blob) { setNote(translate("Couldn’t create the image.")); return; }
      const file = new File([blob], "fable-run.png", { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: run.name, text: `${run.name} — ${done} of ${run.items.length} watched (${percent}%)` });
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url; a.download = `fable-${run.name.replace(/[^\w-]+/g, "-").toLowerCase() || "run"}.png`;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
      }
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") setNote(translate("Couldn’t create the image."));
    } finally { setBusy(false); }
  }
  return (<div className="run-share">
    <button type="button" className="pill" disabled={busy} onClick={share}>{busy ? translate("Preparing…") : translate("Share as image")}</button>
    {note && <p role="alert" className="run-share-note">{note}</p>}
  </div>);
}

// ---------------------------------------------------------------------------
// Completion celebration (feature 3): confetti + a badge, shown once when a
// run first reaches 100%, and kept as a badge on the hero afterwards.
// ---------------------------------------------------------------------------

const CONFETTI_COLORS = ["#d6a564", "#f1e2cf", "#a8937c", "#e8c98a", "#ffffff"];

function Confetti() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    canvas.width = innerWidth; canvas.height = innerHeight;
    const parts = Array.from({ length: 130 }, () => ({
      x: Math.random() * canvas.width, y: -20 - Math.random() * canvas.height * 0.4,
      w: 6 + Math.random() * 7, h: 9 + Math.random() * 10,
      vy: 2.2 + Math.random() * 3.2, vx: -1.2 + Math.random() * 2.4,
      rot: Math.random() * Math.PI, vr: -0.12 + Math.random() * 0.24,
      color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
    }));
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of parts) {
        p.x += p.vx; p.y += p.vy; p.rot += p.vr;
        if (p.y > canvas.height + 30) { p.y = -20; p.x = Math.random() * canvas.width; }
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.globalAlpha = now - start > 4200 ? Math.max(0, 1 - (now - start - 4200) / 800) : 1;
        ctx.fillStyle = p.color; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      if (now - start < 5200) raf = requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} className="run-confetti" aria-hidden="true" />;
}

function CompletionCelebration({ run, onClose }: { run: Run; onClose: () => void }) {
  const [showConfetti, setShowConfetti] = useState(true);
  useEffect(() => { const t = setTimeout(() => setShowConfetti(false), 5400); return () => clearTimeout(t); }, []);
  return (<div className="run-complete-card" role="status">
    {showConfetti && <Confetti />}
    <span className="run-complete-badge" aria-hidden="true"><Icon name="trophy" size={34} /></span>
    <h2>{translate("Run complete!")}</h2>
    <p>{translate("You finished “{name}”. Every title watched.", { name: run.name })}</p>
    <button type="button" className="pill gold" onClick={onClose}>{translate("Nice!")}</button>
  </div>);
}

const CompletedBadge = ({ run }: { run: Run }) =>
  run.completed_at ? <span className="run-done-badge"><Icon name="trophy" size={15} />{translate("Completed")}</span> : null;

// ---------------------------------------------------------------------------
// Ready-made lists (feature 1): add a preset run with one tap.
// ---------------------------------------------------------------------------

function usePresetTitles(presetId: string | null) {
  const [pins, setPins] = useState<Pin[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!presetId) { setPins(null); setFailed(false); return; }
    const preset = PRESETS.find(p => p.id === presetId);
    if (!preset) return;
    let live = true;
    setPins(preset.ids.map(seedPin));
    setFailed(false);
    Promise.all(preset.ids.map(id => tmdb<Title>(`movie/${id}`).catch(() => null))).then(results => {
      if (!live) return;
      if (results.every(r => !r)) { setFailed(true); return; }
      setPins(preset.ids.map((id, i) => {
        const r = results[i];
        return r ? { kind: "movie" as const, tmdb_id: id, title: titleName(r) || seedPin(id).title, poster_path: r.poster_path } : seedPin(id);
      }));
    });
    return () => { live = false; };
  }, [presetId]);
  return { pins, failed };
}

function PresetGallery({ onAdded }: { onAdded: (run: Run) => void }) {
  const d = useData();
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const used = presetIdsInUse(d.runs.map(r => r.preset));
  const { pins, failed } = usePresetTitles(open);
  const preset = PRESETS.find(p => p.id === open);

  async function add(p: (typeof PRESETS)[number]) {
    setBusy(p.id); setError("");
    try {
      const results = await Promise.all(p.ids.map(id => tmdb<Title>(`movie/${id}`).catch(() => null)));
      const items: Pin[] = p.ids.map((id, i) => {
        const r = results[i];
        return r ? { kind: "movie" as const, tmdb_id: id, title: titleName(r) || seedPin(id).title, poster_path: r.poster_path } : seedPin(id);
      });
      const id = addRunWithItems(translate(p.name), items, p.id, translate(p.about));
      const created = getRuns().find(r => r.id === id);
      onAdded(created ?? { id, name: translate(p.name), items, preset: p.id });
    } catch {
      setError(translate("Couldn’t load this list. Check your connection and try again."));
    } finally { setBusy(null); }
  }

  return (<section className="presets" aria-label={translate("Ready-made runs")}>
    <div className="presets-head">
      <div>
        <h2>{translate("Ready-made runs")}</h2>
        <p>{translate("Start with a classic list — add it in one tap, then make it yours.")}</p>
      </div>
    </div>
    <div className="preset-grid">
      {PRESETS.map(p => {
        const already = used.has(p.id);
        return (<article key={p.id} className="preset-card">
          <img src={p.cover} alt="" loading="lazy" />
          <div className="preset-body">
            <h3><bdi>{translate(p.name)}</bdi></h3>
            <p>{translate(p.about)}</p>
            <div className="preset-actions">
              <button type="button" className="pill gold" disabled={already || busy === p.id} onClick={() => add(p)}>
                {already ? translate("Added ✓") : busy === p.id ? translate("Adding…") : translate("Add run")}
              </button>
              <button type="button" className="pill" aria-expanded={open === p.id} onClick={() => setOpen(open === p.id ? null : p.id)}>
                {open === p.id ? translate("Hide list") : translate("Preview")}
              </button>
            </div>
          </div>
        </article>);
      })}
    </div>
    {error && <p role="alert" className="preset-error">{error}</p>}
    {preset && <div className="preset-preview">
      <h3>{translate("Preview")}: <bdi>{translate(preset.name)}</bdi></h3>
      {failed && <p role="alert">{translate("Couldn’t load posters right now — titles are shown instead.")}</p>}
      <ol className="preset-list">
        {(pins ?? preset.ids.map(seedPin)).map(pin => (
          <li key={pin.tmdb_id}>
            <span className="film-art">{pin.poster_path && <img src={img(pin.poster_path, 92)} alt="" loading="lazy" />}</span>
            <bdi>{pin.title}</bdi>
          </li>
        ))}
      </ol>
    </div>}
  </section>);
}

// ---------------------------------------------------------------------------
// Suggestions (feature 4): titles similar to what's already in the run,
// shown under the film list, one tap to add.
// ---------------------------------------------------------------------------

interface Suggestion extends Pin { why: string; score: number }

function useSuggestions(run: Run, seen: (p: Pin) => boolean) {
  const [list, setList] = useState<Suggestion[] | null>(null);
  const [failed, setFailed] = useState(false);
  const idsKey = run.items.map(i => `${i.kind}/${i.tmdb_id}`).join(",");
  useEffect(() => {
    if (!run.items.length) { setList([]); setFailed(false); return; }
    let live = true;
    setList(null); setFailed(false);
    const score = new Map<string, Suggestion>();
    const bump = (pin: Pin, whyTitle: string, weight: number) => {
      const k = keyOf(pin.kind, pin.tmdb_id);
      const cur = score.get(k);
      if (cur) { cur.score += weight; }
      else score.set(k, { ...pin, why: whyTitle, score: weight });
    };
    Promise.all(run.items.slice(0, 6).map(item =>
      tmdb<Detail>(`${item.kind}/${item.tmdb_id}`, { append_to_response: "similar" })
        .then(detail => {
          const unwatched = !seen(item);
          (detail.similar?.results ?? []).slice(0, 10).forEach(t => {
            const kind = item.kind;
            const pin: Pin = { kind, tmdb_id: t.id, title: titleName(t), poster_path: t.poster_path };
            if (has(run, pin)) return;
            bump(pin, item.title, unwatched ? 2 : 1);
          });
        })
        .catch(() => null)
    )).then(results => {
      if (!live) return;
      if (results.every(r => r === null)) { setFailed(true); setList([]); return; }
      setList([...score.values()].sort((a, b) => b.score - a.score).slice(0, 10));
    });
    return () => { live = false; };
    // seen() reads watched state from the store; idsKey is the refetch trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey]);
  return { list, failed };
}

function Suggestions({ run, seen }: { run: Run; seen: (p: Pin) => boolean }) {
  const { list, failed } = useSuggestions(run, seen);
  if (!run.items.length) return null;
  return (<section className="run-suggest" aria-label={translate("Suggested for this run")}>
    <h2>{translate("Suggested for this run")}</h2>
    <p className="muted">{translate("Because of what’s already here — tap to add.")}</p>
    {list === null && !failed && <p role="status">{translate("Finding suggestions…")}</p>}
    {failed && <p role="alert">{translate("Couldn’t load suggestions right now.")}</p>}
    {list !== null && !list.length && !failed && <p className="muted">{translate("No suggestions yet — add a few titles first.")}</p>}
    {!!list?.length && <div className="suggest-row">
      {list.map(s => (
        <span key={s.kind + s.tmdb_id} className="suggest-card">
          <a href={`#title/${s.kind}/${s.tmdb_id}`} aria-label={s.title}>
            <span className="suggest-art">{s.poster_path && <img src={img(s.poster_path, 185)} alt="" loading="lazy" />}</span>
            <strong><bdi>{s.title}</bdi></strong>
          </a>
          <small>{translate("Because you added {title}", { title: s.why })}</small>
          <button type="button" className="pill suggest-add" aria-label={translate("Add {title} to {run}", { title: s.title, run: run.name })} onClick={() => addToRun(run.id, s)}>+ {translate("Add")}</button>
        </span>
      ))}
    </div>}
  </section>);
}

// Profile: every run as a picture card.
export function MyRuns() {
  const d = useData();
  const [adding, setAdding] = useState(false);
  const toast = useToast();
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("fable:pendingUndo");
      if (!raw) return;
      sessionStorage.removeItem("fable:pendingUndo");
      const { run, index } = JSON.parse(raw) as { run: Run; index: number };
      if (run?.id && Array.isArray(run.items)) deleteWithUndo(run, index, toast.show);
    } catch { /* storage is optional */ }
    // Runs once on mount; the toast helper is stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const name = String(f.get("name")).trim();
    if (!name) return;
    const id = addRun(name);
    updateRun(id, { about: String(f.get("about")).trim() });
    location.hash = `#profile/run/${id}`;
  }
  return (<>
    <div className="runs-head">
      <div><h1>{translate("My runs")}</h1><p>{translate("Your personal movie journeys, one film at a time.")}</p></div>
      <button type="button" className="runs-create" aria-expanded={adding} onClick={() => setAdding(!adding)}><Icon name="plus" size={20} />{translate("Create run")}</button>
    </div>
    {adding && <form className="runs-form" onSubmit={create}>
      <input name="name" autoFocus required maxLength={80} placeholder={translate("Run name")} aria-label={translate("Run name")} />
      <input name="about" maxLength={140} placeholder={translate("Short description (optional)")} aria-label={translate("Short description (optional)")} />
      <button className="pill gold">{translate("Create")}</button>
    </form>}
    <PresetGallery onAdded={run => { toast.show(<>{translate("Added {name}", { name: run.name })}</>); location.hash = `#profile/run/${run.id}`; }} />
    {!d.runs.length && <p className="cine-empty">{translate("No runs yet. Create your first one.")}</p>}
    <div className="runs-list">{d.runs.map((r, i) => <RunCard key={r.id} run={r} art={r.cover || covers[i % 2][0]} />)}</div>
    {toast.node}
  </>);
}

function RunCard({ run, art }: { run: Run; art: string }) {
  const { done, total, percent } = useProgress(run);
  const count = translate("{done} of {total} watched", { done, total });
  const complete = total > 0 && done === total;
  return (<a className="run-card" href={`#profile/run/${run.id}`}>
    <img src={art} alt="" loading="lazy" />
    <div>
      <h2><bdi>{run.name}</bdi></h2>
      <p>{count}</p>
      <span className="run-meter"><Bar percent={percent} label={count} /><small>{percent}%</small></span>
      {complete && <CompletedBadge run={run} />}
    </div>
    <Icon name="next" />
  </a>);
}

const yearOf = (d?: Detail) => (d?.release_date ?? d?.first_air_date ?? "").slice(0, 4);

function Film({ run, item, index, seen, onRemove }: { run: Run; item: Pin; index: number; seen: boolean; onRemove: (item: Pin) => void }) {
  const year = yearOf(useTmdb<Detail>(`${item.kind}/${item.tmdb_id}`).data);
  // Drag the handle onto another row; arrow keys do the same without a pointer.
  return (<li className="film" data-row={index}>
    <button type="button" className="film-grip" aria-label={translate("Reorder {title}. Use the up and down arrows.", { title: item.title })}
      onKeyDown={e => { const step = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0; if (step) { e.preventDefault(); moveInRun(run.id, index, index + step); } }}
      onPointerDown={e => {
        e.preventDefault();
        const list = e.currentTarget.closest("ol")!;
        const from = { i: index };
        const move = (ev: PointerEvent) => {
          const row = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>("[data-row]");
          if (!row || !list.contains(row)) return;
          const to = Number(row.dataset.row);
          if (to !== from.i) { moveInRun(run.id, from.i, to); from.i = to; }
        };
        const stop = () => { removeEventListener("pointermove", move); removeEventListener("pointerup", stop); removeEventListener("pointercancel", stop); };
        addEventListener("pointermove", move); addEventListener("pointerup", stop); addEventListener("pointercancel", stop);
      }}><Icon name="grip" /></button>
    <a href={`#title/${item.kind}/${item.tmdb_id}`}>
      <span className="film-art">{item.poster_path && <img src={img(item.poster_path, 185)} alt="" loading="lazy" />}</span>
      <span className="film-text"><strong><bdi>{item.title}</bdi></strong><small>{year}</small></span>
    </a>
    <button type="button" className="film-check" aria-pressed={seen} aria-label={translate(seen ? "Mark {name} as unwatched" : "Mark {name} as watched", { name: item.title })}
      onClick={() => saveTitle(item, { watched_at: seen ? null : new Date().toISOString() })}>{seen ? "✓" : ""}</button>
    <button type="button" className="film-remove" aria-label={translate("Remove {title} from the run", { title: item.title })} onClick={() => onRemove(item)}>✕</button>
  </li>);
}

function RunStats({ run }: { run: Run }) {
  const { seen, done, total } = useProgress(run);
  const [details, setDetails] = useState<(Detail | null)[] | null>(null);
  const ids = run.items.map(i => `${i.kind}/${i.tmdb_id}`).join();
  useEffect(() => {
    let live = true;
    Promise.all(run.items.map(i => tmdb<Detail>(`${i.kind}/${i.tmdb_id}`).catch(() => null))).then(d => live && setDetails(d));
    return () => { live = false; };
  }, [ids]);
  // Film running times only: a series has no single length.
  const minutes = (watched: boolean) => run.items.reduce((sum, p, i) => sum + (p.kind === "movie" && seen(p) === watched ? details?.[i]?.runtime ?? 0 : 0), 0);
  const time = (m: number) => !details ? "…" : translate("{h} h {m} min", { h: Math.floor(m / 60), m: m % 60 });
  const decades = (details ?? []).reduce<Record<string, number>>((o, d) => { const y = yearOf(d ?? undefined); if (y) o[`${y.slice(0, 3)}0s`] = (o[`${y.slice(0, 3)}0s`] ?? 0) + 1; return o; }, {});
  const films = run.items.filter(i => i.kind === "movie").length;
  return (<>
    <dl className="run-stats">{([
      ["Watched", done], ["Left", total - done], ["Time watched", time(minutes(true))], ["Time left", time(minutes(false))], ["Movies", films], ["TV Shows", total - films],
    ] as const).map(([label, value]) => <div key={label}><dt>{translate(label)}</dt><dd>{value}</dd></div>)}</dl>
    {Object.keys(decades).length > 0 && <section><h2>{translate("Decades")}</h2>{Object.entries(decades).sort().map(([k, n]) =>
      <label key={k} className="bar">{k} ({n})<progress value={n} max={total} /></label>)}</section>}
  </>);
}

function RunSettings({ run, onRemoveItem, onDeleteRun }: { run: Run; onRemoveItem: (item: Pin) => void; onDeleteRun: () => void }) {
  const d = useData();
  const [name, setName] = useState(run.name);
  const [missing, setMissing] = useState(false);
  const queue = Object.values(d.titles).filter(t => t.watchlist && !has(run, t)).slice(0, 8);
  return (<div className="run-settings">
    <label>{translate("Run name")}<input value={name} maxLength={80} onChange={e => { setName(e.target.value); if (e.target.value.trim()) renameRun(run.id, e.target.value); }} /></label>
    <label>{translate("Description")}<input value={run.about ?? ""} maxLength={140} onChange={e => updateRun(run.id, { about: e.target.value })} /></label>
    <h2>{translate("Cover image")}</h2>
    <div className="run-covers">
      <button type="button" aria-pressed={!run.cover} onClick={() => updateRun(run.id, { cover: undefined })}>{translate("Automatic")}</button>
      {covers.map(([src, label]) => <button key={src} type="button" aria-pressed={run.cover === src} aria-label={translate(label)} onClick={() => updateRun(run.id, { cover: src })}><img src={src} alt="" /></button>)}
    </div>
    <TitlePicker label="Or use a scene from a film" onPick={f => { const path = f.t.backdrop_path; setMissing(!path); if (path) updateRun(run.id, { cover: img(path, 780) }); }} />
    {missing && <p role="alert">{translate("This title has no scene image. Try another one.")}</p>}
    {queue.length > 0 && <><h2>{translate("From your watchlist")}</h2><div className="row">{queue.map(t => <button key={t.kind + t.tmdb_id} type="button" className="pill" onClick={() => addToRun(run.id, t)}>+ {t.title}</button>)}</div></>}
    {run.items.length > 0 && <><h2>{translate("Remove titles")}</h2><ul className="run-remove">{run.items.map(p => <li key={p.kind + p.tmdb_id}><bdi>{p.title}</bdi><button type="button" className="mini" aria-label={translate("Remove {title} from the run", { title: p.title })} onClick={() => onRemoveItem(p)}>✕</button></li>)}</ul></>}
    <button type="button" className="run-delete" onClick={onDeleteRun}>{translate("Delete run")}</button>
  </div>);
}

const runTabs = [["films", "Films"], ["stats", "Stats"], ["settings", "Settings"]] as const;

export function RunPage({ id }: { id: string }) {
  const run = useData().runs.find(r => r.id === id);
  if (!run) return <p className="cine-empty">{translate("This run no longer exists.")} <a href="#profile/runs">{translate("My runs")}</a></p>;
  return <RunView run={run} />;
}

function RunView({ run }: { run: Run }) {
  const { seen, done, total, percent } = useProgress(run);
  const [tab, setTab] = useState<(typeof runTabs)[number][0]>("films");
  const [adding, setAdding] = useState(false);
  const [info, setInfo] = useState(false);
  const [celebrating, setCelebrating] = useState(false);
  const toast = useToast();
  // Start as "already complete" when the badge is stamped, so reopening a
  // finished run shows the badge quietly instead of celebrating again.
  const wasComplete = useRef<boolean>(run.completed_at != null);
  const complete = total > 0 && done === total;
  const next = run.items.find(p => !seen(p));
  const count = translate("{done} of {total} watched", { done, total });

  // Stamp the completion once (badge) and celebrate the moment it happens.
  useEffect(() => {
    if (complete && !run.completed_at) markRunComplete(run.id, new Date().toISOString());
    if (!complete && run.completed_at) markRunComplete(run.id, null);
    if (complete && !wasComplete.current) setCelebrating(true);
    wasComplete.current = complete;
  }, [complete, run.completed_at, run.id]);

  // Poster backfill: preset seeds start without artwork until TMDB answers.
  useEffect(() => {
    run.items.filter(i => !i.poster_path).forEach(item => {
      tmdb<Title>(`${item.kind}/${item.tmdb_id}`)
        .then(t => { if (t.poster_path) patchRunItem(run.id, item, { poster_path: t.poster_path, title: titleName(t) || item.title }); })
        .catch(() => null);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run.items.map(i => `${i.kind}/${i.tmdb_id}:${i.poster_path ?? ""}`).join(",")]);

  const handleRemove = (item: Pin) => removeWithUndo(run, item, toast.show);
  const handleDelete = () => {
    if (!confirm(translate("Delete the run “{name}”? Your watched titles stay saved.", { name: run.name }))) return;
    const index = getRuns().findIndex(r => r.id === run.id);
    const snapshot: Run = { ...run, items: [...run.items] };
    deleteRun(run.id);
    location.hash = "#profile/runs";
    // The toast lives on the list page after navigation; show it via a
    // one-shot session flag the list page reads on mount.
    try {
      sessionStorage.setItem("fable:pendingUndo", JSON.stringify({ run: snapshot, index: Math.max(index, 0) }));
    } catch { /* storage is optional */ }
  };

  return (<>
    <section className="run-hero">
      <img src={run.cover || covers[2][0]} alt="" />
      <a className="cine-back" href="#profile/runs" aria-label={translate("Back")}><Icon name="back" /></a>
      <button type="button" className="run-more" aria-label={translate("Settings")} onClick={() => setTab("settings")}><Icon name="more" /></button>
      <h1><bdi>{run.name}</bdi></h1>
      <p className="run-count">{count}<span>•</span>{percent}%</p>
      <Bar percent={percent} label={count} />
      {complete && <CompletedBadge run={run} />}
    </section>
    <div className="run-about">
      <p><bdi>{run.about || translate("Your own journey, one title at a time.")}</bdi></p>
      <button type="button" aria-expanded={info} aria-label={translate("About runs")} onClick={() => setInfo(!info)}><Icon name="info" size={22} /></button>
    </div>
    {info && <p className="run-note">{translate("A run is your own ordered list of films or shows to get through. Tick a title and it counts as watched everywhere.")}</p>}
    {celebrating && complete && <CompletionCelebration run={run} onClose={() => setCelebrating(false)} />}
    <div className="run-share-row">
      <ShareRunButton run={run} done={done} percent={percent} />
    </div>
    <div className="run-tabs" role="tablist">{runTabs.map(([k, n]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{translate(n)}</button>)}</div>
    {tab === "films" && <>
      {!total && <p className="cine-empty">{translate("Empty. Add your first title.")}</p>}
      <ol className="films">{run.items.map((p, i) => <Film key={p.kind + p.tmdb_id} run={run} item={p} index={i} seen={seen(p)} onRemove={handleRemove} />)}</ol>
      <button type="button" className="run-add" aria-expanded={adding} onClick={() => setAdding(!adding)}><Icon name="plus" size={20} />{translate(adding ? "Done adding" : "Add titles")}</button>
      {adding && <TitlePicker onPick={f => addToRun(run.id, pinOf(f))} />}
      {next ? <a className="run-continue" href={`#title/${next.kind}/${next.tmdb_id}`}><Icon name="play" size={22} />{translate("Continue run")}</a>
        : total > 0 && <p className="run-continue">✓ {translate("Run complete")}</p>}
      <Suggestions run={run} seen={seen} />
    </>}
    {tab === "stats" && <RunStats run={run} />}
    {tab === "settings" && <RunSettings run={run} onRemoveItem={handleRemove} onDeleteRun={handleDelete} />}
    {toast.node}
  </>);
}
