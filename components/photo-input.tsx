"use client";

import { useEffect, useId, useRef, useState } from "react";

const MAX_SIDE = 800;

/**
 * Choix d'une photo de profil avec aperçu. Dans le navigateur, la photo est réduite à 800 px et réenregistrée en
 * JPEG : le fichier envoyé est léger, bien orienté et sans métadonnées (position GPS…). Le serveur contrôle tout de
 * même le format, la taille et les proportions.
 */
export function PhotoInput({ label, hint, current, name = "photo" }: { label: string; hint: string; current?: string | null; name?: string }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(current ?? null);

  useEffect(() => {
    return () => {
      if (preview?.startsWith("blob:")) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  async function onChange() {
    const el = input.current;
    const file = el?.files?.[0];
    if (!el || !file) return;
    setPreview(URL.createObjectURL(file));
    if (typeof createImageBitmap !== "function" || typeof DataTransfer !== "function") return;
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
      if (!blob) return;
      const transfer = new DataTransfer();
      transfer.items.add(new File([blob], "photo.jpg", { type: "image/jpeg" }));
      el.files = transfer.files;
      setPreview(URL.createObjectURL(blob));
    } catch {
      // format non lu par le navigateur : le fichier d'origine part tel quel, le serveur le contrôle
    }
  }

  return (
    <div className="photo-field">
      <span className="photo-preview" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {preview ? <img src={preview} alt="" /> : <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>}
      </span>
      <div className="field" style={{ flex: 1 }}>
        <label htmlFor={id}>{label}</label>
        <input ref={input} id={id} className="input" type="file" name={name} accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" onChange={onChange} />
        <span className="hint">{hint}</span>
      </div>
    </div>
  );
}
