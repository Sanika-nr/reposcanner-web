import React, { useEffect, useRef, useState, useCallback } from 'react';
import { QuadPoints } from '../types';

interface CropCanvasProps {
  imageUrl: string;
  quad: QuadPoints;
  onChange: (quad: QuadPoints) => void;
}

/**
 * Interactive 4-corner quadrilateral crop canvas.
 * Supports mouse & touch dragging of any corner handle to trim edges/backgrounds
 * for perspective correction.
 */
export const CropCanvas: React.FC<CropCanvasProps> = ({ imageUrl, quad, onChange }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const [displaySize, setDisplaySize] = useState({ width: 0, height: 0 });
  const [imgLoaded, setImgLoaded] = useState(false);

  // Load image
  useEffect(() => {
    setImgLoaded(false);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imgRef.current = img;
      setImgLoaded(true);
    };
    img.src = imageUrl;
  }, [imageUrl]);

  // Compute fitted display size inside container
  const updateSize = useCallback(() => {
    const container = containerRef.current;
    const img = imgRef.current;
    if (!container || !img) return;

    const maxW = Math.max(200, container.clientWidth - 16);
    const maxH = Math.max(220, container.clientHeight - 16);
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const scale = Math.min(maxW / iw, maxH / ih);

    setDisplaySize({
      width: Math.max(100, Math.round(iw * scale)),
      height: Math.max(100, Math.round(ih * scale)),
    });
  }, []);

  useEffect(() => {
    if (!imgLoaded) return;
    updateSize();
    const ro = new ResizeObserver(updateSize);
    if (containerRef.current) ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, [imgLoaded, updateSize]);

  // Render image + darkened outer mask + crisp indigo quad overlay + corner handles
  useEffect(() => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img || !displaySize.width || !displaySize.height) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = displaySize.width * dpr;
    canvas.height = displaySize.height * dpr;
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const w = displaySize.width;
    const h = displaySize.height;

    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    // Dim outside area
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.52)';
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.moveTo(quad[0].x * w, quad[0].y * h);
    ctx.lineTo(quad[3].x * w, quad[3].y * h);
    ctx.lineTo(quad[2].x * w, quad[2].y * h);
    ctx.lineTo(quad[1].x * w, quad[1].y * h);
    ctx.closePath();
    ctx.fill('evenodd');
    ctx.restore();

    // Quad outline
    ctx.save();
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(quad[0].x * w, quad[0].y * h);
    ctx.lineTo(quad[1].x * w, quad[1].y * h);
    ctx.lineTo(quad[2].x * w, quad[2].y * h);
    ctx.lineTo(quad[3].x * w, quad[3].y * h);
    ctx.closePath();
    ctx.stroke();

    // Corner handles
    quad.forEach((pt, i) => {
      const px = pt.x * w;
      const py = pt.y * h;
      const active = draggingIdx === i;

      ctx.beginPath();
      ctx.arc(px, py, active ? 15 : 12, 0, Math.PI * 2);
      ctx.fillStyle = active ? 'rgba(14, 165, 233, 0.35)' : 'rgba(79, 70, 229, 0.28)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(px, py, active ? 9 : 7.5, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = active ? '#0EA5E9' : '#4F46E5';
      ctx.stroke();
    });
    ctx.restore();
  }, [quad, displaySize, draggingIdx, imgLoaded]);

  const getNormalizedPoint = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    return { x, y };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getNormalizedPoint(e.clientX, e.clientY);
    if (!pt) return;
    let bestIdx = -1;
    let bestDist = 0.085;
    quad.forEach((q, idx) => {
      const d = Math.hypot(q.x - pt.x, q.y - pt.y);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = idx;
      }
    });
    if (bestIdx >= 0) {
      e.currentTarget.setPointerCapture(e.pointerId);
      setDraggingIdx(bestIdx);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (draggingIdx === null) return;
    const pt = getNormalizedPoint(e.clientX, e.clientY);
    if (!pt) return;
    const next: QuadPoints = [
      { ...quad[0] },
      { ...quad[1] },
      { ...quad[2] },
      { ...quad[3] },
    ];
    next[draggingIdx] = pt;
    onChange(next);
  };

  const handlePointerUp = () => {
    setDraggingIdx(null);
  };

  return (
    <div ref={containerRef} className="w-full h-full flex items-center justify-center select-none touch-none">
      {displaySize.width > 0 ? (
        <canvas
          ref={canvasRef}
          style={{ width: displaySize.width, height: displaySize.height }}
          className="rounded-lg shadow-xl cursor-crosshair touch-none"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        />
      ) : (
        <div className="text-sm text-slate-400">Loading preview...</div>
      )}
    </div>
  );
};
