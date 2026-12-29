const paths = {
  plus: "M12 5v14M5 12h14",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  grip: "M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01",
  play: "M8 5l11 7-11 7z",
  download: "M12 3v12M7 10l5 5 5-5M4 21h16",
  bookmark: "M6 3h12v18l-6-4-6 4z",
  saved: "M6 3h12v18l-6-4-6 4zM9 10l2 2 4-4",
  compass: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM15.500 8.500l-2 5-5 2 2-5z",
  sliders: "M4 7h9M17 7h3M15 5v4M4 12h3M11 12h9M9 10v4M4 17h11M19 17h1M17 15v4",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l5 5",
  gear: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z",
  back: "M15 4l-8 8 8 8",
  next: "M9 5l7 7-7 7",
  arrow: "M4 12h16M14 6l6 6-6 6",
  pencil: "M4 20l1-5L16 4l4 4L9 19zM14 6l4 4",
  reel: "M12 3a9 9 0 1 0 0 18h9M12 3a9 9 0 0 1 9 9c0 3-2 5-4 7M12 6.5v2M12 15.500v2M6.500 12h2M15.500 12h2M12 11.500v1",
  tv: "M3 8h18v12H3zM8 3l4 5 4-5",
  star: "M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4l-5.3 3 1.2-6-4.500-4.1 6-.7z",
  trophy: "M7 3h10v6a5 5 0 0 1-10 0zM7 5H3c0 4 2 6 5 6M17 5h4c0 4-2 6-5 6M12 14v5M8 21h8",
  clapper: "M3 10h18v10H3zM3 10L2.500 6l17.500-3 .7 4L3 10M7.500 5.200l2 3.700M13 4.200l2 3.700",
  bars: "M5 20v-6M12 20V9M19 20V4",
  user: "M12 3.500a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9zM4 21c0-4 3.500-6 8-6s8 2 8 6z",
  globe: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c-5 5-5 13 0 18M12 3c5 5 5 13 0 18",
  palette: "M12 3a9 9 0 1 0 0 18c2 0 2-1.500 1.500-2.500s0-2.500 1.500-2.500h3c2 0 3-1.500 3-4 0-5-4-9-9-9zM7.500 11h.01M10 7.500h.01M14.500 7.500h.01M17 11h.01",
  shield: "M12 3l8 3v5c0 5-3.500 8.500-8 10-4.500-1.500-8-5-8-10V6zM8.500 12l2.500 2.500 4.500-5",
  info: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7.500h.01",
  headset: "M4 15v-3a8 8 0 0 1 16 0v3M4 13h3v6H4zM17 13h3v6h-3zM18.500 19c0 2-3 2.500-5.500 2.500",
  heart: "M12 20.5S3.5 15.3 3.5 9.3A4.6 4.6 0 0 1 8.1 4.7c1.7 0 3.1.9 3.9 2.2a4.6 4.6 0 0 1 3.9-2.2 4.6 4.6 0 0 1 4.6 4.6c0 6-8.5 11.2-8.5 11.2z",
  close: "M6 6l12 12M18 6L6 18",
  archive: "M4 21h16M5 21v-2.5h14V21M12 18.5V9M9 9V6.8C9 5.3 10.2 4 12 4s3 1.3 3 2.8V9M7.5 9h9M7 12.5h10",
};
export type IconName = keyof typeof paths;

export const Icon = ({ name, size = 24 }: { name: IconName; size?: number }) => (
  <svg className={"icon icon-" + name} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>);

// The chosen film scene, faded into the page. Without one: a soft glow, plus a crescent on request.
export const Backdrop = ({ src, moon = false }: { src: string | null; moon?: boolean }) => (
  <div className="cine-art" aria-hidden="true">
    {src ? <img src={src} alt="" /> : moon && <svg width="54" height="54" viewBox="0 0 24 24"><path fill="currentColor" d="M15 2a10 10 0 1 0 7 15A8 8 0 0 1 15 2z" /></svg>}
  </div>);

// Elegant abstract corner artwork for Home/Library: thin overlapping rings,
// smooth sweeping curves and a soft accent glow. Pure SVG/CSS — colours come
// from --accent/--text, so it follows Classic, Thmanyah and Custom themes.
export const HeroArt = ({ variant = "home" }: { variant?: "home" | "library" }) => (
  <svg className={`hero-art hero-art--${variant}`} viewBox="0 0 400 270" aria-hidden="true" focusable="false">
    <circle className="hero-glow" cx="288" cy="122" r="108" />
    <circle className="hero-ring hero-ring--accent" cx="282" cy="132" r="106" />
    <circle className="hero-ring hero-ring--soft" cx="282" cy="132" r="80" />
    <circle className="hero-ring hero-ring--overlap" cx="338" cy="92" r="62" />
    <circle className="hero-disc" cx="232" cy="168" r="48" />
    <path className="hero-curve hero-curve--accent" d="M36 222C126 140 208 252 362 106" />
    <path className="hero-curve hero-curve--soft" d="M68 246C148 174 226 264 368 140" />
    <circle className="hero-dot" cx="338" cy="92" r="3" />
    <circle className="hero-dot hero-dot--soft" cx="172" cy="104" r="2" />
  </svg>);
