import { GRID_COLS, GRID_ROWS, MAP_LAYOUTS } from './constants';
import type { Coord, GridCell, MapLayoutId } from './types';

export interface PathResult {
  valid: boolean;
  path: Coord[];
  length: number;
  blockedSegment?: string;
}

export function isCellWalkable(cell: GridCell): boolean {
  return (
    cell.kind === 'OPEN' ||
    cell.kind === 'START' ||
    cell.kind === 'CP1' ||
    cell.kind === 'CP2' ||
    cell.kind === 'CP3' ||
    cell.kind === 'EXIT'
  );
}

export function isBrickCell(cell: GridCell): boolean {
  return (
    cell.kind === 'GRAY_WALL' ||
    cell.kind === 'ACTIVE_BRICK' ||
    cell.kind === 'MASTER_BRICK'
  );
}

export function createInitialGrid(layoutId: MapLayoutId): GridCell[][] {
  const layout = MAP_LAYOUTS[layoutId];
  const grid: GridCell[][] = [];

  for (let y = 0; y < GRID_ROWS; y++) {
    const row: GridCell[] = [];
    for (let x = 0; x < GRID_COLS; x++) {
      row.push({ x, y, kind: 'OPEN' });
    }
    grid.push(row);
  }

  grid[layout.start.y][layout.start.x].kind = 'START';
  grid[layout.cp1.y][layout.cp1.x].kind = 'CP1';
  grid[layout.cp2.y][layout.cp2.x].kind = 'CP2';
  grid[layout.cp3.y][layout.cp3.x].kind = 'CP3';
  grid[layout.exit.y][layout.exit.x].kind = 'EXIT';

  for (const wall of layout.presetWalls) {
    if (grid[wall.y]?.[wall.x]?.kind === 'OPEN') {
      grid[wall.y][wall.x].kind = 'GRAY_WALL';
    }
  }

  return grid;
}

const DIRS: Coord[] = [
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
  { x: 0, y: -1 },
];

function bfsSegment(
  grid: GridCell[][],
  from: Coord,
  to: Coord,
  blockedCoord?: Coord
): Coord[] | null {
  const visited = new Uint8Array(GRID_COLS * GRID_ROWS);
  const parent = new Int16Array(GRID_COLS * GRID_ROWS).fill(-1);
  const queue = new Int16Array(GRID_COLS * GRID_ROWS);

  const startIdx = from.y * GRID_COLS + from.x;
  const targetIdx = to.y * GRID_COLS + to.x;

  let head = 0;
  let tail = 0;
  queue[tail++] = startIdx;
  visited[startIdx] = 1;

  while (head < tail) {
    const curr = queue[head++];
    if (curr === targetIdx) {
      const path: Coord[] = [];
      let p = curr;
      while (p !== -1) {
        const px = p % GRID_COLS;
        const py = Math.floor(p / GRID_COLS);
        path.push({ x: px, y: py });
        p = parent[p];
      }
      path.reverse();
      return path;
    }

    const cx = curr % GRID_COLS;
    const cy = Math.floor(curr / GRID_COLS);

    for (let i = 0; i < 4; i++) {
      const nx = cx + DIRS[i].x;
      const ny = cy + DIRS[i].y;
      if (nx < 0 || nx >= GRID_COLS || ny < 0 || ny >= GRID_ROWS) continue;
      if (blockedCoord && nx === blockedCoord.x && ny === blockedCoord.y) continue;

      const nIdx = ny * GRID_COLS + nx;
      if (visited[nIdx]) continue;
      if (!isCellWalkable(grid[ny][nx])) continue;

      visited[nIdx] = 1;
      parent[nIdx] = curr;
      queue[tail++] = nIdx;
    }
  }

  return null;
}

export function computeMazePath(
  grid: GridCell[][],
  layoutId: MapLayoutId,
  blockedCoord?: Coord
): PathResult {
  const layout = MAP_LAYOUTS[layoutId];
  const waypoints: { label: string; coord: Coord }[] = [
    { label: 'Start', coord: layout.start },
    { label: 'CP 1', coord: layout.cp1 },
    { label: 'CP 2', coord: layout.cp2 },
    { label: 'CP 3', coord: layout.cp3 },
    { label: 'Exit', coord: layout.exit },
  ];

  const fullPath: Coord[] = [];

  for (let i = 0; i < waypoints.length - 1; i++) {
    const seg = bfsSegment(grid, waypoints[i].coord, waypoints[i + 1].coord, blockedCoord);
    if (!seg) {
      return {
        valid: false,
        path: [],
        length: 0,
        blockedSegment: `${waypoints[i].label} → ${waypoints[i + 1].label}`,
      };
    }
    if (i === 0) {
      fullPath.push(...seg);
    } else {
      fullPath.push(...seg.slice(1));
    }
  }

  return {
    valid: true,
    path: fullPath,
    length: Math.max(0, fullPath.length - 1),
  };
}

// --- Walking route -----------------------------------------------------------
//
// computeMazePath gives the tile-by-tile path (every step a right angle): it decides
// whether the maze is open and how long it is in tiles. Creeps do not march along it:
// they walk the shortest way round the bricks in straight lines at any angle, from corner
// to corner. In a one-tile corridor the two are the same; across open floor a creep heads
// straight for the next corner. The checkpoints stay fixed stops, and a wall always turns
// a creep, so mazing works as before.

/** Clear space a creep needs between its line and any brick, in tiles. */
const ROUTE_CLEARANCE = 0.32;

/** Tiles of path looked ahead for a straight line (longer than any line across the board). */
const ROUTE_LOOKAHEAD = 48;

/** Tiles in a row without a clear line before the look-ahead gives up. */
const ROUTE_MISSES = 6;

/** Whether the straight line between two tile centres stays clear of every brick. */
function hasClearLine(grid: GridCell[][], a: Coord, b: Coord, blockedCoord?: Coord): boolean {
  const reach = 0.5 + ROUTE_CLEARANCE;
  const x0 = Math.max(0, Math.floor(Math.min(a.x, b.x) - ROUTE_CLEARANCE));
  const x1 = Math.min(GRID_COLS - 1, Math.ceil(Math.max(a.x, b.x) + ROUTE_CLEARANCE));
  const y0 = Math.max(0, Math.floor(Math.min(a.y, b.y) - ROUTE_CLEARANCE));
  const y1 = Math.min(GRID_ROWS - 1, Math.ceil(Math.max(a.y, b.y) + ROUTE_CLEARANCE));
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const blocked = (blockedCoord && blockedCoord.x === x && blockedCoord.y === y) || !isCellWalkable(grid[y]![x]!);
      if (!blocked) continue;
      // Does the segment a->b cross this brick grown by the clearance? (slab test)
      let tMin = 0;
      let tMax = 1;
      let hit = true;
      for (const [origin, delta, centre] of [
        [a.x, dx, x],
        [a.y, dy, y],
      ] as const) {
        const lo = centre - reach;
        const hi = centre + reach;
        if (delta === 0) {
          if (origin <= lo || origin >= hi) hit = false;
        } else {
          const t1 = (lo - origin) / delta;
          const t2 = (hi - origin) / delta;
          tMin = Math.max(tMin, Math.min(t1, t2));
          tMax = Math.min(tMax, Math.max(t1, t2));
          if (tMin >= tMax) hit = false;
        }
        if (!hit) break;
      }
      if (hit) return false;
    }
  }
  return true;
}

/** The eight steps of the any-angle search; a diagonal needs both tiles beside it open. */
const STEPS: readonly (readonly [number, number, number])[] = [
  [1, 0, 1],
  [0, 1, 1],
  [-1, 0, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
  [1, -1, Math.SQRT2],
];

/**
 * Shortest way between two tiles when diagonal steps are allowed (A* with a small heap).
 * Pulled tight afterwards, it is very close to the true shortest any-angle route.
 */
function diagonalPath(grid: GridCell[][], from: Coord, to: Coord, blockedCoord?: Coord): Coord[] | null {
  const n = GRID_COLS * GRID_ROWS;
  const cost = new Float32Array(n).fill(Infinity);
  const parent = new Int16Array(n).fill(-1);
  const done = new Uint8Array(n);
  const open = (x: number, y: number) =>
    x >= 0 &&
    y >= 0 &&
    x < GRID_COLS &&
    y < GRID_ROWS &&
    !(blockedCoord && blockedCoord.x === x && blockedCoord.y === y) &&
    isCellWalkable(grid[y]![x]!);
  const guess = (x: number, y: number) => {
    const dx = Math.abs(to.x - x);
    const dy = Math.abs(to.y - y);
    return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
  };

  // Binary heap of [priority, tile index]; stale entries are skipped when popped.
  const heapKey: number[] = [];
  const heapIdx: number[] = [];
  const push = (key: number, idx: number) => {
    let i = heapKey.length;
    heapKey.push(key);
    heapIdx.push(idx);
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (heapKey[up]! <= key) break;
      heapKey[i] = heapKey[up]!;
      heapIdx[i] = heapIdx[up]!;
      i = up;
    }
    heapKey[i] = key;
    heapIdx[i] = idx;
  };
  const pop = (): number => {
    const top = heapIdx[0]!;
    const key = heapKey.pop()!;
    const idx = heapIdx.pop()!;
    const size = heapKey.length;
    if (size > 0) {
      let i = 0;
      for (;;) {
        let child = i * 2 + 1;
        if (child >= size) break;
        if (child + 1 < size && heapKey[child + 1]! < heapKey[child]!) child++;
        if (heapKey[child]! >= key) break;
        heapKey[i] = heapKey[child]!;
        heapIdx[i] = heapIdx[child]!;
        i = child;
      }
      heapKey[i] = key;
      heapIdx[i] = idx;
    }
    return top;
  };

  const target = to.y * GRID_COLS + to.x;
  const start = from.y * GRID_COLS + from.x;
  cost[start] = 0;
  push(guess(from.x, from.y), start);
  while (heapKey.length > 0) {
    const curr = pop();
    if (done[curr]) continue;
    done[curr] = 1;
    if (curr === target) {
      const out: Coord[] = [];
      for (let p = curr; p !== -1; p = parent[p]!) out.push({ x: p % GRID_COLS, y: Math.floor(p / GRID_COLS) });
      return out.reverse();
    }
    const cx = curr % GRID_COLS;
    const cy = Math.floor(curr / GRID_COLS);
    for (const [sx, sy, len] of STEPS) {
      const nx = cx + sx;
      const ny = cy + sy;
      if (!open(nx, ny)) continue;
      if (sx !== 0 && sy !== 0 && (!open(cx + sx, cy) || !open(cx, cy + sy))) continue;
      const next = ny * GRID_COLS + nx;
      const through = cost[curr]! + len;
      if (done[next] || through >= cost[next]! - 1e-6) continue;
      cost[next] = through;
      parent[next] = curr;
      push(through + guess(nx, ny), next);
    }
  }
  return null;
}

const walkRouteCache = new WeakMap<Coord[], Coord[]>();

/**
 * The route creeps actually walk for a tile path from computeMazePath: from Start through
 * the checkpoints in order to the Exit, each leg the shortest way round the bricks in
 * straight lines at any angle. Cached per path array (a new path is a new array); pass
 * `blockedCoord` for a path computed around a brick that is not on the grid yet (the
 * placement preview).
 */
export function walkRouteFor(grid: GridCell[][], path: Coord[], blockedCoord?: Coord): Coord[] {
  const cached = blockedCoord ? undefined : walkRouteCache.get(path);
  if (cached) return cached;
  let route: Coord[] = [];
  if (path.length > 1) {
    // The legs end where the tile path first reaches CP1, then CP2, then CP3. (A checkpoint
    // tile that merely lies on the way to another one is walked over like open floor.)
    const ends: number[] = [];
    const order = ['CP1', 'CP2', 'CP3'];
    for (let i = 1; i < path.length - 1 && ends.length < order.length; i++) {
      if (grid[path[i]!.y]?.[path[i]!.x]?.kind === order[ends.length]) ends.push(i);
    }
    ends.push(path.length - 1);

    // Each leg: the shortest diagonal-step path, then pulled into straight lines.
    const dense: Coord[] = [path[0]!];
    const stops = new Set<number>();
    let from = 0;
    for (const end of ends) {
      const leg = diagonalPath(grid, path[from]!, path[end]!, blockedCoord) ?? path.slice(from, end + 1);
      for (let i = 1; i < leg.length; i++) dense.push(leg[i]!);
      stops.add(dense.length - 1);
      from = end;
    }

    let anchor = 0;
    route.push(dense[0]!);
    const keep: boolean[] = [true];
    while (anchor < dense.length - 1) {
      // The furthest tile ahead that can be reached in a straight line, not past a stop.
      let next = anchor + 1;
      const furthest = Math.min(dense.length, anchor + ROUTE_LOOKAHEAD);
      let misses = 0;
      for (let i = anchor + 2; i < furthest; i++) {
        if (stops.has(i - 1)) break;
        if (hasClearLine(grid, dense[anchor]!, dense[i]!, blockedCoord)) {
          next = i;
          misses = 0;
        } else if (++misses >= ROUTE_MISSES) {
          // Out of sight for a while: the path has gone round a corner.
          break;
        }
      }
      route.push(dense[next]!);
      keep.push(stops.has(next));
      anchor = next;
    }

    // Second pass: drop any corner the first pass left that its neighbours can see past.
    for (let changed = true; changed; ) {
      changed = false;
      for (let i = 1; i < route.length - 1; i++) {
        if (keep[i] || !hasClearLine(grid, route[i - 1]!, route[i + 1]!, blockedCoord)) continue;
        route.splice(i, 1);
        keep.splice(i, 1);
        changed = true;
        i--;
      }
    }
  } else {
    route = path.slice();
  }
  if (!blockedCoord) walkRouteCache.set(path, route);
  return route;
}

/** Length of a walked route in tiles (straight-line distance between its stops). */
export function routeLength(route: Coord[]): number {
  let total = 0;
  for (let i = 1; i < route.length; i++) {
    total += Math.hypot(route[i]!.x - route[i - 1]!.x, route[i]!.y - route[i - 1]!.y);
  }
  return total;
}
