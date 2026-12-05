"use client";

import Image from "next/image";
import { decode } from "blurhash";
import { useEffect, useRef, useState, type ComponentProps } from "react";

export function FilmImage({ src, alt = "", className, style, sizes = "(max-width: 640px) 100vw, 50vw", loading, fetchPriority }: ComponentProps<"img"> & { src: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [loaded, setLoaded] = useState("");
  const source = src.split("#", 1)[0];
  const base = process.env.NEXT_PUBLIC_IMAGE_BASE_URL?.replace(/\/+$/, "");
  const optimized = (source.startsWith("/") && !source.startsWith("//")) || Boolean(base && source.startsWith(base + "/"));
  const hash = src.includes("#blurhash=") ? src.split("#blurhash=")[1] : "";
  useEffect(() => {
    if (!hash || !canvas.current) return;
    const context = canvas.current.getContext("2d");
    if (!context) return;
    try {
      context.putImageData(new ImageData(new Uint8ClampedArray(decode(decodeURIComponent(hash), 32, 20)), 32, 20), 0, 0);
    } catch {
      context.clearRect(0, 0, 32, 20);
    }
  }, [hash]);
  return (
    <span className={className} style={style}>
      {hash && loaded !== src && <canvas ref={canvas} width={32} height={20} aria-hidden="true" className="absolute inset-0 size-full" />}
      {optimized ? (
        <Image src={source} alt={alt} fill sizes={sizes} loading={loading} fetchPriority={fetchPriority}
          className="object-cover" onLoad={() => setLoaded(src)} />
      ) : <img src={source} alt={alt} loading={loading} fetchPriority={fetchPriority}
        className="absolute inset-0 size-full object-cover" onLoad={() => setLoaded(src)} />}
    </span>
  );
}
