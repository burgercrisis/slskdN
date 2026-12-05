import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getPosition, hslToRgb, maxSatForSpace, okLchToRgb, toHexForSpace, CENTER, INNER_DIAL_RADIUS, OUTER_RADIUS, WHEEL_SIZE, WHEEL_THICKNESS } from '../../lib/color';
import { interfaceText } from '../../lib/interfaceLocale';
import './ThemeDesigner.css';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

const buildWheelBackground = (colorSpace, lightness) => {
  const maxSat = maxSatForSpace(colorSpace);
  const step = colorSpace === 'OkLCh' ? 5 : 10;
  const stops = [];
  for (let h = 0; h <= 360; h += step) {
    stops.push(`${toHexForSpace(colorSpace, h, maxSat, lightness)} ${h}deg`);
  }
  return `conic-gradient(${stops.join(', ')})`;
};

/**
 * Inner-dial field. The dial controls two axes, so the background shows both:
 * - vertical: absolute lightness (top = light, bottom = dark);
 * - horizontal: contrast. At low contrast (left) the lightness range is
 *   compressed toward the base colour, so the column is nearly flat; at high
 *   contrast (right) the full light-to-dark range shows. The handle always sits
 *   on the base colour because the range is centred on the base lightness.
 *
 * Rendered to a small canvas (scaled up by CSS) so the bilinear field is cheap
 * to repaint during a drag.
 */
const INNER_DIAL_RES = 100;

const paintInnerDial = (canvas, colorSpace, baseColor) => {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const res = INNER_DIAL_RES;
  if (canvas.width !== res || canvas.height !== res) {
    canvas.width = res;
    canvas.height = res;
  }

  const image = ctx.createImageData(res, res);
  const data = image.data;
  const maxSat = maxSatForSpace(colorSpace);
  const sat = clamp(baseColor.s, 0, maxSat);
  const hue = baseColor.h;
  const baseL = clamp(baseColor.l, 0, 100);
  const isOk = colorSpace === 'OkLCh';
  const denom = res - 1;

  let offset = 0;
  for (let y = 0; y < res; y += 1) {
    // Absolute lightness at this row (top = 100, bottom = 0).
    const rowLightness = (1 - y / denom) * 100;
    for (let x = 0; x < res; x += 1) {
      // Contrast at this column (left = 0, right = 1).
      const c = x / denom;
      // Compress the lightness range toward the base as contrast decreases.
      const l = baseL + (rowLightness - baseL) * c;
      const rgb = isOk ? okLchToRgb(l, sat, hue) : hslToRgb(hue, sat, l);
      data[offset] = rgb.r;
      data[offset + 1] = rgb.g;
      data[offset + 2] = rgb.b;
      data[offset + 3] = 255;
      offset += 4;
    }
  }

  ctx.putImageData(image, 0, 0);
};

/**
 * Native colour-wheel device: conic hue/saturation ring + inner lightness/contrast
 * dial + SVG harmony handles. Pointer, touch and keyboard accessible.
 */
const ColorWheel = ({
  baseColor,
  paletteGroups,
  onChange,
  contrast,
  onContrastChange,
  colorSpace = 'HSL',
}) => {
  const containerRef = useRef(null);
  const [activeDrag, setActiveDrag] = useState(null);
  const maxSat = maxSatForSpace(colorSpace);

  // Latest values in refs so the pointer-move handler can stay referentially
  // stable (deps: maxSat + callbacks only). Otherwise it is recreated on every
  // render and the window listeners are torn down/re-added on every move.
  const activeDragRef = useRef(activeDrag);
  activeDragRef.current = activeDrag;
  const baseColorRef = useRef(baseColor);
  baseColorRef.current = baseColor;

  const handleInteraction = useCallback((clientX, clientY) => {
    const drag = activeDragRef.current;
    if (!containerRef.current || !drag) return;
    const base = baseColorRef.current;
    const rect = containerRef.current.getBoundingClientRect();
    const x = clientX - (rect.left + rect.width / 2);
    const y = clientY - (rect.top + rect.height / 2);

    if (drag === 'main') {
      let angle = (Math.atan2(y, x) * 180) / Math.PI + 90;
      if (angle < 0) angle += 360;
      const dist = Math.sqrt(x * x + y * y);
      const clampedDist = clamp(dist, INNER_DIAL_RADIUS, OUTER_RADIUS);
      const ratio = (clampedDist - INNER_DIAL_RADIUS) / WHEEL_THICKNESS;
      const s = ratio * maxSat;
      onChange({ ...base, h: Math.round(angle * 100) / 100, s: Math.round(s * 100) / 100 });
    } else if (drag === 'inner') {
      const maxR = INNER_DIAL_RADIUS - 5;
      const dist = Math.sqrt(x * x + y * y);
      let effectiveX = x;
      let effectiveY = y;
      if (dist > maxR) {
        const ratio = maxR / dist;
        effectiveX = x * ratio;
        effectiveY = y * ratio;
      }
      const newContrast = ((effectiveX / maxR) + 1) / 2 * 100;
      const newLightness = (1 - ((effectiveY / maxR) + 1) / 2) * 100;
      onContrastChange(Math.round(clamp(newContrast, 0, 100) * 100) / 100);
      onChange({ ...base, l: Math.round(clamp(newLightness, 0, 100) * 100) / 100 });
    }
  }, [maxSat, onChange, onContrastChange]);

  useEffect(() => {
    if (!activeDrag) return undefined;
    const onMove = (event) => {
      const point = event.touches ? event.touches[0] : event;
      if (!point) return;
      handleInteraction(point.clientX, point.clientY);
    };
    const onUp = () => setActiveDrag(null);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onUp);
    };
  }, [activeDrag, handleInteraction]);

  const startDrag = (type) => (event) => {
    event.preventDefault();
    event.stopPropagation();
    setActiveDrag(type);
  };

  const innerCanvasRef = useRef(null);

  const wheelBackground = useMemo(
    () => buildWheelBackground(colorSpace, baseColor.l),
    [colorSpace, baseColor.l],
  );

  // Repaint the two-axis inner dial whenever the base colour or space changes.
  useEffect(() => {
    paintInnerDial(innerCanvasRef.current, colorSpace, baseColor);
  }, [colorSpace, baseColor]);

  const mainPos = getPosition(baseColor.h, baseColor.s, maxSat);
  const innerHandlePos = useMemo(() => {
    const r = INNER_DIAL_RADIUS - 5;
    const x = ((contrast / 100) * 2 - 1) * r;
    const y = ((1 - baseColor.l / 100) * 2 - 1) * r;
    return { x: CENTER + x, y: CENTER + y };
  }, [contrast, baseColor.l]);

  const harmonyPoints = paletteGroups
    .map((group) => {
      const h = group.base.coords?.h ?? group.base.hsl.h;
      const s = group.base.coords?.c ?? group.base.hsl.s;
      const pos = getPosition(h, s, maxSat);
      return pos;
    });

  const handleKeyDown = (event) => {
    const step = event.shiftKey ? 10 : 2;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
      event.preventDefault();
      onChange({ ...baseColor, h: (baseColor.h - step + 360) % 360 });
    } else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
      event.preventDefault();
      onChange({ ...baseColor, h: (baseColor.h + step) % 360 });
    } else if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      onChange({ ...baseColor, l: clamp(baseColor.l + step, 0, 100) });
    } else if (event.key === '-' || event.key === '_') {
      event.preventDefault();
      onChange({ ...baseColor, l: clamp(baseColor.l - step, 0, 100) });
    }
  };

  return (
    <div className="theme-designer-wheel-wrap">
      <div
        aria-label={interfaceText("Colour wheel. Use arrow keys to adjust hue, plus and minus to adjust lightness.")}
        aria-valuemax={360}
        aria-valuemin={0}
        aria-valuenow={Math.round(baseColor.h)}
        aria-valuetext={interfaceText("Hue {h} degrees, saturation {s}, lightness {l}.", {
          h: Math.round(baseColor.h),
          l: Math.round(baseColor.l),
          s: Math.round(baseColor.s),
        })}
        className="theme-designer-wheel"
        onKeyDown={handleKeyDown}
        ref={containerRef}
        role="slider"
        style={{ height: WHEEL_SIZE, width: WHEEL_SIZE }}
        tabIndex={0}
      >
        <svg
          className="theme-designer-wheel-svg"
          height={WHEEL_SIZE}
          width={WHEEL_SIZE}
        >
          {harmonyPoints.length >= 2 && (
            <polygon
              fill="rgba(255,255,255,0.05)"
              points={harmonyPoints.map((pos) => `${pos.x},${pos.y}`).join(' ')}
              stroke="rgba(255,255,255,0.4)"
              strokeLinejoin="round"
              strokeWidth="1.5"
            />
          )}
          {harmonyPoints.length > 0 && (
            <line
              stroke="rgba(255,255,255,0.15)"
              strokeDasharray="4 2"
              x1={CENTER}
              x2={mainPos.x}
              y1={CENTER}
              y2={mainPos.y}
            />
          )}
        </svg>

        <div
          className="theme-designer-wheel-ring"
          onMouseDown={startDrag('main')}
          onTouchStart={startDrag('main')}
          style={{
            background: wheelBackground,
            maskImage: `radial-gradient(transparent ${INNER_DIAL_RADIUS}px, black ${INNER_DIAL_RADIUS + 1}px)`,
            WebkitMaskImage: `radial-gradient(transparent ${INNER_DIAL_RADIUS}px, black ${INNER_DIAL_RADIUS + 1}px)`,
          }}
        />

        {paletteGroups.map((group, index) => {
          if (group.base.isBase) return null;
          const h = group.base.coords?.h ?? group.base.hsl.h;
          const s = group.base.coords?.c ?? group.base.hsl.s;
          const pos = getPosition(h, s, maxSat);
          return (
            <span
              className="theme-designer-harmony-dot"
              key={`harmony-${index}`}
              style={{
                backgroundColor: group.base.hex,
                left: pos.x,
                top: pos.y,
              }}
            />
          );
        })}

        <span
          className="theme-designer-handle theme-designer-handle-main"
          onMouseDown={startDrag('main')}
          onTouchStart={startDrag('main')}
          style={{ backgroundColor: toHexForSpace(colorSpace, baseColor.h, baseColor.s, baseColor.l), left: mainPos.x, top: mainPos.y }}
        />

        <div
          aria-hidden="true"
          className="theme-designer-inner-dial"
          onMouseDown={startDrag('inner')}
          onTouchStart={startDrag('inner')}
          style={{
            height: INNER_DIAL_RADIUS * 2,
            width: INNER_DIAL_RADIUS * 2,
          }}
        >
          <canvas
            aria-hidden="true"
            className="theme-designer-inner-canvas"
            ref={innerCanvasRef}
          />
          <div className="theme-designer-inner-clip">
            <span
              className="theme-designer-inner-crosshair theme-designer-inner-crosshair-v"
              style={{ left: innerHandlePos.x - CENTER + INNER_DIAL_RADIUS }}
            />
            <span
              className="theme-designer-inner-crosshair theme-designer-inner-crosshair-h"
              style={{ top: innerHandlePos.y - CENTER + INNER_DIAL_RADIUS }}
            />
          </div>
          <span
            className="theme-designer-handle theme-designer-handle-inner"
            style={{ left: innerHandlePos.x - CENTER + INNER_DIAL_RADIUS, top: innerHandlePos.y - CENTER + INNER_DIAL_RADIUS }}
          />
        </div>
      </div>
      <div className="theme-designer-inner-readout">
        <span>
          {interfaceText("Lightness")} <strong>{Math.round(baseColor.l)}</strong>
        </span>
        <span>
          {interfaceText("Contrast")} <strong>{Math.round(contrast)}</strong>
        </span>
      </div>
      <div className="theme-designer-inner-hint">
        {interfaceText("Drag vertically for lightness, horizontally for contrast.")}
      </div>
    </div>
  );
};

export default ColorWheel;