"use client";

import * as React from "react";

/**
 * The film is 2 MB, so it waits until the page itself has loaded, and stays off
 * for people who asked for less data or less motion. The poster shows until it plays.
 */
export function HeroVideo() {
  const [load, setLoad] = React.useState(false);
  const [playing, setPlaying] = React.useState(false);
  React.useEffect(() => {
    const saving = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
    if (saving || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let t: ReturnType<typeof setTimeout>;
    const go = () => {
      t = setTimeout(() => setLoad(true), 300);
    };
    if (document.readyState === "complete") go();
    else window.addEventListener("load", go, { once: true });
    return () => {
      clearTimeout(t);
      window.removeEventListener("load", go);
    };
  }, []);
  if (!load) return null;
  return (
    <video
      className="hero-video absolute inset-0 size-full object-cover transition-opacity duration-700"
      style={{ opacity: playing ? 1 : 0 }}
      src="/brand/hero.mp4"
      autoPlay
      muted
      loop
      playsInline
      onPlaying={() => setPlaying(true)}
    />
  );
}
