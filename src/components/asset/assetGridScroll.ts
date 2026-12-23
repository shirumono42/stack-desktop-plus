/**
 * Scroll-into-view geometry and keyboard-routing helpers for AssetGrid.
 */

export interface AssetGridScrollInput {
  selectedIndex: number;
  rowHeight: number;
  scrollMargin: number;
  scrollPos: number;
  viewHeight: number;
  scrollHeight: number;
  stickyInset: number;
  fromPointer: boolean;
  selectionChanged: boolean;
}

/**
 * Compute the target scrollTop to keep `selectedIndex` visible in the scroll
 * container, or `null` when no scroll is needed.
 *
 * Uses minimal-reveal with a bounded edge guard instead of full-page jumps:
 * - `guard` is capped so `rowHeight + 2 * guard <= visibleHeight`, making it
 *   impossible for a reveal at one edge to land inside the opposite edge's
 *   guard band (which previously caused up/down viewport ping-pong on
 *   fractional DPI scrollTop, effect re-runs, and alternating Down/Up).
 * - When the visible area is shorter than a single row, aligns the row top
 *   just below the sticky overlay without oscillating.
 */
export function computeAssetGridScrollTarget(input: AssetGridScrollInput): number | null {
  const {
    selectedIndex,
    rowHeight,
    scrollMargin,
    scrollPos,
    viewHeight,
    scrollHeight,
    stickyInset,
  } = input;

  if (viewHeight <= 0 || rowHeight <= 0) return null;

  const rowTop = scrollMargin + selectedIndex * rowHeight;
  const rowBottom = rowTop + rowHeight;
  const visibleHeight = Math.max(0, viewHeight - stickyInset);
  const viewTop = scrollPos + stickyInset;
  const viewBottom = scrollPos + viewHeight;

  let rawTo: number | null = null;

  if (visibleHeight <= rowHeight) {
    if (Math.abs(rowTop - viewTop) >= 1) {
      rawTo = rowTop - stickyInset;
    }
  } else {
    const guard = Math.min(rowHeight, Math.max(0, Math.floor((visibleHeight - rowHeight) / 2)));

    if (rowBottom + guard > viewBottom) {
      rawTo = rowBottom + guard - viewHeight;
    } else if (rowTop - guard < viewTop) {
      rawTo = rowTop - guard - stickyInset;
    }
  }

  if (rawTo === null) return null;

  const max = Math.max(0, scrollHeight - viewHeight);
  const to = Math.min(Math.max(0, rawTo), max);
  if (Math.abs(to - scrollPos) < 1) return null;
  return to;
}

export interface KeyboardTargetLike {
  tagName?: string;
  isContentEditable?: boolean;
  closest?: (selector: string) => unknown;
}

export interface AssetGridKeyEventLike {
  key: string;
  defaultPrevented: boolean;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  target: EventTarget | KeyboardTargetLike | null;
}

const ARROW_BLOCKING_SELECTORS =
  '[role="slider"], [role="menu"], [role="menuitem"], [role="listbox"], [role="combobox"], [role="tree"], [role="dialog"], [aria-modal="true"]';

/**
 * Whether a window-level ArrowDown/ArrowUp keydown should be routed to the
 * active AssetGrid when focus is outside the grid.
 */
export function shouldRouteWindowArrowToGrid(
  e: AssetGridKeyEventLike,
  targetInsideGrid: boolean,
): boolean {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return false;
  if (e.defaultPrevented) return false;
  if (e.metaKey || e.ctrlKey || e.altKey) return false;
  if (targetInsideGrid) return false;

  const target = e.target as KeyboardTargetLike | null;
  if (target) {
    const tag = target.tagName?.toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) {
      return false;
    }
    if (typeof target.closest === 'function' && target.closest(ARROW_BLOCKING_SELECTORS) !== null) {
      return false;
    }
  }

  return true;
}
