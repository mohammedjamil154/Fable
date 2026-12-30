import { useId } from "react";
import { t as translate } from "./i18n";

// Centered loading indicator in FABLE's identity: a golden crescent moon
// that keeps completing its cycle (new moon -> full moon -> new moon),
// with a soft glow and the loading label underneath. Used wherever a page
// or section previously showed a plain corner "Loading…" text.
export default function MoonLoader({ label = "Loading…", small = false }: { label?: string; small?: boolean }) {
  const text = translate(label);
  const uid = useId().replace(/:/g, "");
  const clipId = `moon-loader-clip-${uid}`;
  const glowId = `moon-loader-glow-${uid}`;
  return (
    <div className={"moon-loader" + (small ? " small" : "")} role="status" aria-label={text}>
      <span className="moon-loader-art" aria-hidden="true">
        <svg className="moon-loader-svg" viewBox="0 0 64 64" width="72" height="72" focusable="false">
          <defs>
            <clipPath id={clipId}><circle cx="32" cy="32" r="26" /></clipPath>
            <radialGradient id={glowId} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="var(--gold)" stopOpacity=".35" />
              <stop offset="100%" stopColor="var(--gold)" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle className="moon-loader-halo" cx="32" cy="32" r="30" fill={`url(#${glowId})`} />
          <circle cx="32" cy="32" r="26" fill="#171310" stroke="var(--gold)" strokeOpacity=".45" strokeWidth="1.5" />
          <g clipPath={`url(#${clipId})`}>
            <circle className="moon-loader-fill" cx="32" cy="32" r="26" fill="var(--gold)" />
            <circle className="moon-loader-shadow" cx="32" cy="32" r="26" fill="#171310" />
          </g>
          <circle cx="32" cy="32" r="26" fill="none" stroke="var(--gold)" strokeOpacity=".25" strokeWidth="1" />
        </svg>
        <span className="moon-loader-star s1" />
        <span className="moon-loader-star s2" />
        <span className="moon-loader-star s3" />
      </span>
      <span className="moon-loader-text">{text}</span>
    </div>
  );
}
