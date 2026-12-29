import { useEffect, useRef, useState } from "react";
import { fetchFanart } from "./fanart";
import type { Kind } from "./tmdb";
import { keyOf, useData } from "./store";

// An <img> that starts from the TMDB poster and swaps to the Fanart.tv
// poster once it loads (only fetched when the card nears the viewport, so
// long shelves don't fire a request per card up front). Falls back to the
// TMDB image whenever Fanart has no poster. A poster picked on the
// details page (saved on the title) always wins over the Fanart default.
export default function FanartImg({ kind, id, src, className, alt = "" }: {
  kind: Kind;
  id: number;
  src?: string | null;
  className?: string;
  alt?: string;
}) {
  const [current, setCurrent] = useState<string | undefined>(src ?? undefined);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const spanRef = useRef<HTMLSpanElement | null>(null);
  const d = useData();
  const savedPoster = d.titles[keyOf(kind, id)]?.artPoster ?? undefined;

  useEffect(() => { setCurrent(savedPoster ?? src ?? undefined); }, [src, savedPoster]);

  useEffect(() => {
    const el = imgRef.current ?? spanRef.current;
    if (!el || !id) return;
    let live = true;
    const load = () => { fetchFanart(kind, id).then(a => { if (live && !savedPoster && a?.poster) setCurrent(a.poster); }); };
    if (!("IntersectionObserver" in window)) { load(); return () => { live = false; }; }
    const observer = new IntersectionObserver(entries => {
      if (entries[0]?.isIntersecting) { load(); observer.disconnect(); }
    }, { rootMargin: "900px" });
    observer.observe(el);
    return () => { live = false; observer.disconnect(); };
  }, [kind, id, savedPoster]);

  if (!current) return <span ref={spanRef} className={className} aria-hidden="true" style={{ display: "block", width: "100%", aspectRatio: "2 / 3" }} />;
  return <img ref={imgRef} className={className} src={current} alt={alt} loading="lazy" onError={() => { if (current !== src) setCurrent(src ?? undefined); }} />;
}
