"use client";

import { useEffect, useRef, useState } from "react";

export function FilmTicker() {
  const element = useRef<HTMLDivElement>(null);
  const [moving, setMoving] = useState(false);
  useEffect(() => {
    if (!element.current) return;
    let visible = false;
    const update = () => setMoving(visible && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; update(); });
    observer.observe(element.current);
    document.addEventListener("visibilitychange", update);
    return () => { observer.disconnect(); document.removeEventListener("visibilitychange", update); };
  }, []);
  return <div ref={element} className="marquee" data-moving={moving} aria-label="Short films, micro dramas, features and web series">
    <div aria-hidden="true" className="marquee__track">
      {Array.from({ length: 4 }, (_, index) => <span key={index}>Short films ★ Micro dramas ★ Features ★ Web series ★ </span>)}
    </div>
  </div>;
}
