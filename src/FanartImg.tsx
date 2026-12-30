import { useEffect, useRef, useState } from "react";
import { fetchFanart } from "./fanart";
import type { Kind } from "./tmdb";
import { keyOf, useData } from "./store";

// TMDB is shown immediately. Fanart is fetched only when no TMDB image exists
// or the TMDB image fails; an artwork choice made on the details page wins.
export default function FanartImg({ kind, id, src, className, alt = "" }: {
  kind: Kind;
  id: number;
  src?: string | null;
  className?: string;
  alt?: string;
}) {
  const d = useData();
  const savedPoster = d.titles[keyOf(kind, id)]?.artPoster ?? undefined;
  const [current, setCurrent] = useState<string | undefined>(savedPoster ?? src ?? undefined);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const spanRef = useRef<HTMLSpanElement | null>(null);
  const fallbackRequested = useRef(false);

  useEffect(() => {
    setCurrent(savedPoster ?? src ?? undefined);
    fallbackRequested.current = false;
  }, [src, savedPoster]);

  const requestFallback = () => {
    if (fallbackRequested.current || !id || savedPoster) return;
    fallbackRequested.current = true;
    fetchFanart(kind, id).then(art => {
      if (art?.poster) setCurrent(art.poster);
    });
  };

  useEffect(() => {
    if (src || savedPoster) return;
    const el = spanRef.current;
    if (!el || !id) return;
    if (!("IntersectionObserver" in window)) { requestFallback(); return; }
    const observer = new IntersectionObserver(entries => {
      if (entries[0]?.isIntersecting) { requestFallback(); observer.disconnect(); }
    }, { rootMargin: "500px" });
    observer.observe(el);
    return () => observer.disconnect();
  }, [kind, id, savedPoster, src]);

  if (!current) return <span ref={spanRef} className={className} aria-hidden="true" style={{ display: "block", width: "100%", aspectRatio: "2 / 3" }} />;
  return <img ref={imgRef} className={className} src={current} alt={alt} loading="lazy" onError={() => {
    if (src && current !== src) { setCurrent(src); return; }
    requestFallback();
  }} />;
}
