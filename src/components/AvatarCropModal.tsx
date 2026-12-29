import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, X, ZoomIn } from 'lucide-react';
import { useModalA11y } from '../hooks/useModalA11y';

interface AvatarCropModalProps {
  open: boolean;
  imageSrc: string | null;
  onCancel: () => void;
  onConfirm: (dataUrl: string) => void;
}

const PREVIEW_SIZE = 220;
const OUTPUT_SIZE = 256;

/**
 * Ritaglio/centratura circolare in-app per la foto profilo.
 * Trascina con dito/mouse per spostare, usa lo slider per zoomare.
 * Salva in 256x256 WebP (fallback JPEG) per restare leggerissima nel caveau SQLite.
 */
export const AvatarCropModal: React.FC<AvatarCropModalProps> = ({
  open,
  imageSrc,
  onCancel,
  onConfirm,
}) => {
  const dialogRef = useModalA11y<HTMLDivElement>(open, onCancel);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragRef = useRef<{ startX: number; startY: number; originX: number; originY: number } | null>(null);

  useEffect(() => {
    if (!open || !imageSrc) return;
    setZoom(1);
    setOffset({ x: 0, y: 0 });

    let cancelled = false;
    const probe = new Image();
    probe.onload = () => {
      if (!cancelled && probe.naturalWidth > 0 && probe.naturalHeight > 0) {
        setNaturalSize({ w: probe.naturalWidth, h: probe.naturalHeight });
      }
    };
    probe.src = imageSrc;

    // Fallback se l'immagine DOM è già decodificata sincronamente (data URL su WebView).
    if (probe.complete && probe.naturalWidth > 0 && probe.naturalHeight > 0) {
      setNaturalSize({ w: probe.naturalWidth, h: probe.naturalHeight });
    } else if (imgRef.current?.complete && imgRef.current.naturalWidth > 0) {
      setNaturalSize({
        w: imgRef.current.naturalWidth,
        h: imgRef.current.naturalHeight,
      });
    } else {
      setNaturalSize(null);
    }

    return () => {
      cancelled = true;
    };
  }, [open, imageSrc]);

  if (!open || !imageSrc) return null;

  const baseScale = naturalSize
    ? Math.max(PREVIEW_SIZE / naturalSize.w, PREVIEW_SIZE / naturalSize.h)
    : 1;
  const totalScale = baseScale * zoom;
  const renderedW = naturalSize ? naturalSize.w * totalScale : PREVIEW_SIZE;
  const renderedH = naturalSize ? naturalSize.h * totalScale : PREVIEW_SIZE;

  const clampOffset = (x: number, y: number, z = zoom) => {
    if (!naturalSize) return { x: 0, y: 0 };
    const s = Math.max(PREVIEW_SIZE / naturalSize.w, PREVIEW_SIZE / naturalSize.h) * z;
    const maxX = Math.max(0, (naturalSize.w * s - PREVIEW_SIZE) / 2);
    const maxY = Math.max(0, (naturalSize.h * s - PREVIEW_SIZE) / 2);
    return {
      x: Math.max(-maxX, Math.min(maxX, x)),
      y: Math.max(-maxY, Math.min(maxY, y)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX: offset.x,
      originY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setOffset(clampOffset(dragRef.current.originX + dx, dragRef.current.originY + dy));
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const handleZoomChange = (nextZoom: number) => {
    setZoom(nextZoom);
    setOffset((prev) => clampOffset(prev.x, prev.y, nextZoom));
  };

  const handleSave = () => {
    const img = imgRef.current;
    if (!img || !naturalSize) return;
    const canvas = document.createElement('canvas');
    canvas.width = OUTPUT_SIZE;
    canvas.height = OUTPUT_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const ratio = OUTPUT_SIZE / PREVIEW_SIZE;
    const drawW = renderedW * ratio;
    const drawH = renderedH * ratio;
    const drawX = (OUTPUT_SIZE - drawW) / 2 + offset.x * ratio;
    const drawY = (OUTPUT_SIZE - drawH) / 2 + offset.y * ratio;

    ctx.drawImage(img, drawX, drawY, drawW, drawH);
    let dataUrl = canvas.toDataURL('image/webp', 0.85);
    if (!dataUrl.startsWith('data:image/webp')) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    }
    onConfirm(dataUrl);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center sm:p-4"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.65)' }}
      onClick={onCancel}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Ritaglia foto profilo"
        className="m3-sheet-enter w-full max-w-[360px] rounded-t-[26px] p-5 outline-none sm:rounded-[22px]"
        style={{
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-strong)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="text-[16px] font-semibold" style={{ color: 'var(--text-primary)' }}>
            Centra foto profilo
          </h2>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Chiudi"
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--bg-elevated)] sm:h-9 sm:w-9"
            style={{ color: 'var(--text-muted)' }}
          >
            <X size={18} strokeWidth={1.8} />
          </button>
        </div>

        <div className="flex flex-col items-center gap-4">
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="relative touch-none select-none overflow-hidden rounded-full cursor-grab active:cursor-grabbing"
            style={{
              width: PREVIEW_SIZE,
              height: PREVIEW_SIZE,
              border: '3px solid var(--accent-primary)',
              backgroundColor: 'var(--bg-canvas)',
            }}
          >
            <img
              ref={imgRef}
              src={imageSrc}
              alt="Anteprima foto profilo"
              draggable={false}
              onLoad={(e) => {
                const el = e.currentTarget;
                setNaturalSize({ w: el.naturalWidth, h: el.naturalHeight });
              }}
              className="pointer-events-none absolute top-1/2 left-1/2 max-w-none"
              style={{
                width: renderedW,
                height: renderedH,
                transform: `translate(-50%, -50%) translate(${offset.x}px, ${offset.y}px)`,
              }}
            />
          </div>

          <div className="flex w-full items-center gap-3 px-1">
            <ZoomIn size={16} strokeWidth={1.8} style={{ color: 'var(--text-muted)' }} />
            <input
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={zoom}
              onChange={(e) => handleZoomChange(Number(e.target.value))}
              aria-label="Zoom foto profilo"
              className="h-11 flex-1 accent-[var(--accent-primary)]"
            />
            <span className="w-9 text-right text-[12px] font-medium tabular-nums" style={{ color: 'var(--text-secondary)' }}>
              {zoom.toFixed(1)}×
            </span>
          </div>

          <p className="text-center text-[12px]" style={{ color: 'var(--text-muted)' }}>
            Trascina per centrare il viso dentro il cerchio.
          </p>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-11 cursor-pointer rounded-xl px-4 text-[13px] font-medium hover:bg-[var(--bg-elevated)] sm:min-h-9"
            style={{ color: 'var(--text-secondary)' }}
          >
            Annulla
          </button>
          <button
            type="button"
            disabled={!naturalSize}
            onClick={handleSave}
            className="m3-pressable inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-[13px] font-semibold disabled:opacity-50 sm:min-h-9"
            style={{
              backgroundColor: 'var(--accent-soft)',
              border: '1px solid var(--accent-primary)',
              color: 'var(--accent-primary)',
            }}
          >
            <Check size={15} strokeWidth={2.2} />
            Usa foto
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
