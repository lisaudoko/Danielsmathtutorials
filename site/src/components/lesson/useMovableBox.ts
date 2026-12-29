import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';

/** The smallest and largest the box can be, in pixels. A small screen lowers both. */
export const limits = { width: [288, 560], height: [352, 720] };
const edge = 8;
const step = 24;

export interface Box { x: number; y: number; width: number; height: number }

const between = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);

/** Keeps a box inside the size limits and entirely on the screen. */
export function fit({ x, y, width, height }: Box, screenWidth: number, screenHeight: number): Box {
  const size = (value: number, [low, high]: number[], screen: number) => between(value, Math.min(low, screen - 2 * edge), Math.min(high, screen - 2 * edge));
  width = size(width, limits.width, screenWidth);
  height = size(height, limits.height, screenHeight);
  return { x: between(x, edge, screenWidth - edge - width), y: between(y, edge, screenHeight - edge - height), width, height };
}

/** The edges and corners that can be dragged, named as on a compass. */
export const sides = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'] as const;
export type Side = (typeof sides)[number];

/** The box after one edge or corner is dragged. The opposite side stays put. */
export function resized(box: Box, side: Side, dx: number, dy: number, screenWidth: number, screenHeight: number): Box {
  // One direction at a time: where the box starts and how long it is.
  const stretch = (start: number, length: number, by: number, atStart: boolean, atEnd: boolean, [low, high]: number[], screen: number) => {
    if (!atStart && !atEnd) return [start, length];
    const end = start + length;
    // It stops at the screen's edge, so the side staying put is never pushed.
    const room = atStart ? end - edge : screen - edge - start;
    const size = between(atStart ? length - by : length + by, Math.min(low, room), Math.min(high, room));
    return [atStart ? end - size : start, size];
  };
  const [x, width] = stretch(box.x, box.width, dx, side.includes('w'), side.includes('e'), limits.width, screenWidth);
  const [y, height] = stretch(box.y, box.height, dy, side.includes('n'), side.includes('s'), limits.height, screenHeight);
  return { x, y, width, height };
}

const screen = () => [document.documentElement.clientWidth, window.innerHeight] as const;

/**
 * Lets a floating box be dragged and resized, by pointer or with the arrow keys.
 * Until it is, the stylesheet places it.
 */
export function useMovableBox() {
  const ref = useRef<HTMLElement>(null);
  const [box, setBox] = useState<Box | null>(null);
  const drag = useRef<{ box: Box; x: number; y: number; side?: Side } | null>(null);

  useEffect(() => {
    const refit = () => setBox((now) => now && fit(now, ...screen()));
    window.addEventListener('resize', refit);
    return () => window.removeEventListener('resize', refit);
  }, []);

  const measure = (): Box => {
    const { left, top, width, height } = ref.current!.getBoundingClientRect();
    return { x: left, y: top, width, height };
  };
  const change = (from: Box, dx: number, dy: number, side?: Side) =>
    setBox(side ? resized(from, side, dx, dy, ...screen()) : fit({ ...from, x: from.x + dx, y: from.y + dy }, ...screen()));

  /** Pointer events for the title bar (no side) or for an edge. */
  const handle = (side?: Side) => ({
    onPointerDown(event: PointerEvent<HTMLElement>) {
      if (event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { box: measure(), x: event.clientX, y: event.clientY, side };
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      const from = drag.current;
      if (from) change(from.box, event.clientX - from.x, event.clientY - from.y, from.side);
    },
    onPointerUp() { drag.current = null; },
    onPointerCancel() { drag.current = null; },
  });

  // Arrows move the box. With Shift they make it wider or taller.
  const onKeyDown = (event: KeyboardEvent) => {
    const arrow = ({ ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] } as Record<string, number[]>)[event.key];
    if (!arrow) return;
    event.preventDefault();
    change(measure(), arrow[0], arrow[1], event.shiftKey ? 'ne' : undefined);
  };

  const style = box ? { left: box.x, top: box.y, bottom: 'auto', width: box.width, height: box.height } : undefined;

  return {
    ref,
    style,
    /** For the title bar, which can be dragged anywhere that is not a button. */
    bar: handle(),
    move: { onKeyDown },
    edge: handle,
  };
}
