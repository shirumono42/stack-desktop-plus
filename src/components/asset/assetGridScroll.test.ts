import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAssetGridScrollTarget,
  shouldRouteWindowArrowToGrid,
  type AssetGridScrollInput,
} from './assetGridScroll.ts';

function stepSelection(
  state: { scrollTop: number },
  params: Omit<AssetGridScrollInput, 'scrollPos'>,
  dpiRoundOffset = 0,
): number {
  const next = computeAssetGridScrollTarget({
    ...params,
    scrollPos: state.scrollTop,
  });
  if (next !== null) {
    state.scrollTop = next + dpiRoundOffset;
  }
  return state.scrollTop;
}

function assertRowVisible(
  scrollTop: number,
  index: number,
  opts: { rowHeight: number; scrollMargin: number; viewHeight: number; stickyInset: number },
) {
  const rowTop = opts.scrollMargin + index * opts.rowHeight;
  const rowBottom = rowTop + opts.rowHeight;
  const viewTop = scrollTop + opts.stickyInset;
  const viewBottom = scrollTop + opts.viewHeight;
  assert.ok(
    rowTop >= viewTop - 0.5,
    `row ${index} top (${rowTop}) clipped behind sticky header/top (${viewTop}) at scrollTop=${scrollTop}`,
  );
  assert.ok(
    rowBottom <= viewBottom + 0.5,
    `row ${index} bottom (${rowBottom}) clipped below viewport bottom (${viewBottom}) at scrollTop=${scrollTop}`,
  );
}

test('ArrowDown across lower edge reveals selection monotonically without viewport jumping up/down', () => {
  const rowHeight = 64;
  const scrollMargin = 172;
  const stickyInset = 140;
  const viewHeight = 600;
  const count = 40;
  const scrollHeight = scrollMargin + count * rowHeight;
  const state = { scrollTop: 0 };

  let prevScrollTop = state.scrollTop;
  for (let idx = 0; idx < 25; idx++) {
    stepSelection(state, {
      selectedIndex: idx,
      rowHeight,
      scrollMargin,
      viewHeight,
      scrollHeight,
      stickyInset,
      fromPointer: false,
      selectionChanged: true,
    });

    assert.ok(
      state.scrollTop >= prevScrollTop,
      `scrollTop jumped UP from ${prevScrollTop} to ${state.scrollTop} while pressing ArrowDown to row ${idx}`,
    );
    assert.ok(
      state.scrollTop - prevScrollTop <= rowHeight * 2,
      `scrollTop jumped by ${state.scrollTop - prevScrollTop}px at row ${idx} instead of smoothly revealing lower edge`,
    );
    assertRowVisible(state.scrollTop, idx, { rowHeight, scrollMargin, viewHeight, stickyInset });
    prevScrollTop = state.scrollTop;
  }
});

test('ArrowDown with fractional DPI scrollTop rounding never ping-pongs up and down', () => {
  const rowHeight = 64;
  const scrollMargin = 172;
  const stickyInset = 140;
  const viewHeight = 600;
  const count = 40;
  const scrollHeight = scrollMargin + count * rowHeight;
  const state = { scrollTop: 0 };

  let prevScrollTop = state.scrollTop;
  for (let idx = 0; idx < 20; idx++) {
    // Simulate Windows 125%/150% DPI subpixel scrollTop rounding (+0.4px)
    stepSelection(
      state,
      {
        selectedIndex: idx,
        rowHeight,
        scrollMargin,
        viewHeight,
        scrollHeight,
        stickyInset,
        fromPointer: false,
        selectionChanged: true,
      },
      0.4,
    );

    assert.ok(
      state.scrollTop >= prevScrollTop,
      `DPI ping-pong: scrollTop jumped UP from ${prevScrollTop} to ${state.scrollTop} on ArrowDown to row ${idx}`,
    );
    assertRowVisible(state.scrollTop, idx, { rowHeight, scrollMargin, viewHeight, stickyInset });
    prevScrollTop = state.scrollTop;
  }
});

test('Alternating Down/Up at lower edge does not bounce viewport up and down', () => {
  const rowHeight = 64;
  const scrollMargin = 172;
  const stickyInset = 140;
  const viewHeight = 600;
  const count = 40;
  const scrollHeight = scrollMargin + count * rowHeight;
  const state = { scrollTop: 0 };

  // Walk down until the viewport first scrolls at the lower edge
  let edgeIdx = 0;
  for (let idx = 0; idx < 15; idx++) {
    const before = state.scrollTop;
    stepSelection(state, {
      selectedIndex: idx,
      rowHeight,
      scrollMargin,
      viewHeight,
      scrollHeight,
      stickyInset,
      fromPointer: false,
      selectionChanged: true,
    });
    if (state.scrollTop > before) {
      edgeIdx = idx;
      break;
    }
  }
  assert.ok(edgeIdx > 0, 'expected viewport to scroll when reaching lower edge');

  const settledScrollTop = state.scrollTop;
  // Pressing Up to the previous row and back Down to edgeIdx must not bounce
  for (let cycle = 0; cycle < 3; cycle++) {
    stepSelection(state, {
      selectedIndex: edgeIdx - 1,
      rowHeight,
      scrollMargin,
      viewHeight,
      scrollHeight,
      stickyInset,
      fromPointer: false,
      selectionChanged: true,
    });
    assert.equal(
      state.scrollTop,
      settledScrollTop,
      `viewport bounced to ${state.scrollTop} (expected ${settledScrollTop}) on ArrowUp back from lower edge`,
    );

    stepSelection(state, {
      selectedIndex: edgeIdx,
      rowHeight,
      scrollMargin,
      viewHeight,
      scrollHeight,
      stickyInset,
      fromPointer: false,
      selectionChanged: true,
    });
    assert.equal(
      state.scrollTop,
      settledScrollTop,
      `viewport bounced to ${state.scrollTop} (expected ${settledScrollTop}) on ArrowDown back to lower edge`,
    );
  }
});

test('Re-running effect with unchanged selection after lower-edge scroll does not jump back up', () => {
  const rowHeight = 64;
  const scrollMargin = 172;
  const stickyInset = 140;
  const viewHeight = 600;
  const count = 40;
  const scrollHeight = scrollMargin + count * rowHeight;
  const state = { scrollTop: 0 };

  // Advance to row 5 (triggers lower-edge scroll)
  stepSelection(state, {
    selectedIndex: 5,
    rowHeight,
    scrollMargin,
    viewHeight,
    scrollHeight,
    stickyInset,
    fromPointer: false,
    selectionChanged: true,
  });
  const afterDown = state.scrollTop;
  assert.ok(afterDown > 0);

  // Re-run effect with same selection (e.g. ResizeObserver / assets.length update)
  const rerun = computeAssetGridScrollTarget({
    selectedIndex: 5,
    rowHeight,
    scrollMargin,
    scrollPos: afterDown,
    viewHeight,
    scrollHeight,
    stickyInset,
    fromPointer: false,
    selectionChanged: false,
  });
  assert.equal(rerun, null, `expected no scroll on effect re-run, got ${rerun} from ${afterDown}`);
});

test('ArrowUp across upper edge reveals selection monotonically below sticky header', () => {
  const rowHeight = 64;
  const scrollMargin = 172;
  const stickyInset = 140;
  const viewHeight = 600;
  const count = 40;
  const scrollHeight = scrollMargin + count * rowHeight;
  const state = { scrollTop: 1200 };

  let prevScrollTop = state.scrollTop;
  for (let idx = 22; idx >= 0; idx--) {
    stepSelection(state, {
      selectedIndex: idx,
      rowHeight,
      scrollMargin,
      viewHeight,
      scrollHeight,
      stickyInset,
      fromPointer: false,
      selectionChanged: true,
    });
    assert.ok(
      state.scrollTop <= prevScrollTop,
      `scrollTop jumped DOWN from ${prevScrollTop} to ${state.scrollTop} while pressing ArrowUp to row ${idx}`,
    );
    assertRowVisible(state.scrollTop, idx, { rowHeight, scrollMargin, viewHeight, stickyInset });
    prevScrollTop = state.scrollTop;
  }
});

test('Short viewport (e.g. editor open) scrolls monotonically without oscillation', () => {
  const rowHeight = 64;
  const scrollMargin = 172;
  const stickyInset = 140;
  // Only 150px visible height (< 3 * 64 = 192px)
  const viewHeight = 290;
  const count = 30;
  const scrollHeight = scrollMargin + count * rowHeight;
  const state = { scrollTop: 0 };

  let prevScrollTop = state.scrollTop;
  for (let idx = 0; idx < 15; idx++) {
    stepSelection(state, {
      selectedIndex: idx,
      rowHeight,
      scrollMargin,
      viewHeight,
      scrollHeight,
      stickyInset,
      fromPointer: false,
      selectionChanged: true,
    });
    assert.ok(
      state.scrollTop >= prevScrollTop,
      `short viewport oscillated UP from ${prevScrollTop} to ${state.scrollTop} at row ${idx}`,
    );
    assertRowVisible(state.scrollTop, idx, { rowHeight, scrollMargin, viewHeight, stickyInset });
    prevScrollTop = state.scrollTop;
  }
});

test('Ultra-short viewport (< 1 row visible) aligns row top below sticky header without oscillating', () => {
  const rowHeight = 64;
  const scrollMargin = 172;
  const stickyInset = 140;
  const viewHeight = 180; // only 40px visible (< 64px rowHeight)
  const count = 20;
  const scrollHeight = scrollMargin + count * rowHeight;
  const state = { scrollTop: 0 };

  let prevScrollTop = state.scrollTop;
  for (let idx = 0; idx < 10; idx++) {
    stepSelection(state, {
      selectedIndex: idx,
      rowHeight,
      scrollMargin,
      viewHeight,
      scrollHeight,
      stickyInset,
      fromPointer: false,
      selectionChanged: true,
    });
    assert.ok(state.scrollTop >= prevScrollTop);
    const rowTop = scrollMargin + idx * rowHeight;
    assert.equal(state.scrollTop + stickyInset, rowTop);
    // Re-running with same selection produces no oscillation
    const rerun = computeAssetGridScrollTarget({
      selectedIndex: idx,
      rowHeight,
      scrollMargin,
      scrollPos: state.scrollTop,
      viewHeight,
      scrollHeight,
      stickyInset,
      fromPointer: false,
      selectionChanged: false,
    });
    assert.equal(rerun, null);
    prevScrollTop = state.scrollTop;
  }
});

test('Window arrow routing respects inputs, sliders, dialogs, modifiers, and grid ownership', () => {
  const base = {
    key: 'ArrowDown',
    defaultPrevented: false,
    metaKey: false,
    ctrlKey: false,
    altKey: false,
    target: { tagName: 'BODY', isContentEditable: false, closest: () => null },
  };

  assert.equal(shouldRouteWindowArrowToGrid(base, false), true);
  assert.equal(shouldRouteWindowArrowToGrid({ ...base, key: 'ArrowUp' }, false), true);
  assert.equal(shouldRouteWindowArrowToGrid({ ...base, key: 'ArrowLeft' }, false), false);
  assert.equal(shouldRouteWindowArrowToGrid(base, true), false);
  assert.equal(shouldRouteWindowArrowToGrid({ ...base, defaultPrevented: true }, false), false);
  assert.equal(shouldRouteWindowArrowToGrid({ ...base, ctrlKey: true }, false), false);
  assert.equal(
    shouldRouteWindowArrowToGrid({ ...base, target: { tagName: 'INPUT', closest: () => null } }, false),
    false,
  );
  assert.equal(
    shouldRouteWindowArrowToGrid({ ...base, target: { tagName: 'DIV', isContentEditable: true, closest: () => null } }, false),
    false,
  );
  assert.equal(
    shouldRouteWindowArrowToGrid(
      { ...base, target: { tagName: 'BUTTON', closest: (sel) => (sel.includes('dialog') ? {} : null) } },
      false,
    ),
    false,
  );
});
