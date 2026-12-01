import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { layoutMantra, typedLines } from '../utils/mantraText';

const FONT_STACK = "Poppins, 'Noto Sans Devanagari', 'Noto Sans Telugu', system-ui, sans-serif";
const MAX_SIZE = 22;
const MIN_SIZE = 12;
const MIN_COMFORT = 15; // in Auto, below this size try 4 lines instead of 2

let canvas: HTMLCanvasElement | null = null;
const textWidth = (text: string, weight: number, size: number) => {
  canvas ||= document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return text.length * size * 0.6;
  ctx.font = `${weight} ${size}px ${FONT_STACK}`;
  return ctx.measureText(text).width;
};

/** Widest line at a 20px reference size */
const widest = (lines: string[]) => Math.max(1, ...lines.map((l) => textWidth(l, 500, 20)));

interface Props {
  text: string;
  /**
   * How many lines the mantra is shown in, set by an admin.
   * undefined = Auto (2, or 4 when long) · 0 = as typed · n = exactly n lines.
   */
  lines?: number;
  className?: string;
  /** Largest font size (px) the text may grow to. Defaults to 22. */
  maxSize?: number;
  /** Fixed font size (px) set by an admin. Lines that don't fit then wrap. */
  fontSize?: number;
  /** Draw a box that hugs the text (its width follows the longest line). */
  boxClassName?: string;
  /** Horizontal space (px) the box adds around the text: padding + border. */
  boxPad?: number;
}

/**
 * Shows a mantra in a fixed number of lines, shrinking the letters so each
 * line fits the width of the screen and never wraps.
 */
const MantraText: React.FC<Props> = ({ text, lines: wanted, className = '', maxSize = MAX_SIZE, fontSize, boxClassName, boxPad = 0 }) => {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [, setFontsReady] = useState(0);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const update = () => setWidth(el.clientWidth);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // measure again once web fonts have loaded
  useEffect(() => {
    (document as any).fonts?.ready?.then(() => setFontsReady((n) => n + 1));
  }, []);

  // font size (px) that makes the widest line fit
  const avail = Math.max(0, width - boxPad);
  const fitSize = (ls: string[]) => (avail > 0 ? Math.min(maxSize, (20 * avail) / widest(ls)) : 16);

  let lines: string[];
  let size: number;

  if (wanted === 0) {
    lines = typedLines(text);
    size = fitSize(lines);
  } else if (wanted && wanted > 0) {
    lines = layoutMantra(text, wanted).split('\n');
    size = fitSize(lines);
  } else {
    const plain = text.replace(/\s+/g, ' ').trim();
    const two = layoutMantra(plain, 2).split('\n');
    lines = two;
    size = fitSize(two);
    if (size < MIN_COMFORT) {
      const four = layoutMantra(plain, 4).split('\n');
      const s4 = fitSize(four);
      if (four.length > two.length && s4 > size) {
        lines = four;
        size = s4;
      }
    }
  }
  // too long to fit even at the smallest readable size: wrap instead of scrolling sideways
  let wrap = size < MIN_SIZE;
  size = Math.max(MIN_SIZE, Math.floor(size * 10) / 10);
  if (fontSize && fontSize > 0) {
    // admin chose a size: keep it, and wrap any line that would not fit
    wrap = avail > 0 && (20 * avail) / widest(lines) < fontSize;
    size = fontSize;
  }

  const rows = lines.map((l, i) => (
    <div key={i} className={wrap ? 'whitespace-normal break-words' : 'whitespace-nowrap'} style={{ fontFamily: FONT_STACK, fontSize: size, lineHeight: l ? 1.55 : 0.7 }}>
      {l || ' '}
    </div>
  ));

  if (boxClassName) {
    return (
      <div ref={box} className={`flex w-full justify-center ${className}`}>
        <div className={`max-w-full text-center ${boxClassName}`}>{rows}</div>
      </div>
    );
  }

  return (
    <div ref={box} className={`w-full overflow-hidden text-center ${className}`}>
      {rows}
    </div>
  );
};

export default MantraText;
