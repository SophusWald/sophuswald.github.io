// Distances are symmetric. Return a closed tour starting at vertex 0.
function travellingSalesman(dist) {
  const n = dist.length;
  const vertices = dist.map((_, i) => i);
  let length = Infinity, route;

  // Try nearest neighbour from several starts, then remove improving pairs of edges.
  for (let start = 0; start < n; start += Math.ceil(n / 32)) {
    const remaining = new Set(vertices);
    const order = [start];
    remaining.delete(start);
    while (remaining.size) {
      const row = dist[order[order.length - 1]];
      let next;
      for (const i of remaining) {
        if (next === undefined || row[i] < row[next]) next = i;
      }
      order.push(next);
      remaining.delete(next);
    }
    order.push(start);
    improve(order);
  }

  // Double-bridge moves break four edges at once to escape 2-opt local minima.
  // Keep the starting city fixed and use a repeatable sequence of cuts.
  let seed = 42;
  function cut() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return 1 + Math.floor(seed / 4294967296 * n);
  }
  for (let trial = 0; n >= 8 && trial < 128; trial++) {
    const cuts = new Set();
    while (cuts.size < 4) cuts.add(cut());
    const [a, b, c, d] = Array.from(cuts).sort((x, y) => x - y);
    improve(route.slice(0, a).concat(route.slice(c, d), route.slice(b, c),
      route.slice(a, b), route.slice(d)));
  }

  function improve(order) {
    let changed;
    do {
      changed = false;
      for (let i = 1; i < n - 1; i++) {
        for (let j = i + 1; j < n; j++) {
          const a = order[i - 1], b = order[i], c = order[j], d = order[j + 1];
          if (dist[a][c] + dist[b][d] < dist[a][b] + dist[c][d] - 1e-8) {
            for (let l = i, r = j; l < r; l++, r--) {
              [order[l], order[r]] = [order[r], order[l]];
            }
            changed = true;
          }
        }
      }
      // Try moving one stop to a different leg, keeping the rest in order.
      for (let i = 1; i < n; i++) {
        const a = order[i - 1], b = order[i], c = order[i + 1];
        const saving = dist[a][b] + dist[b][c] - dist[a][c];
        for (let j = 0; j < n; j++) {
          if (j === i || j === i - 1) continue;
          const u = order[j], v = order[j + 1];
          if (dist[u][b] + dist[b][v] - dist[u][v] < saving - 1e-8) {
            order.splice(i, 1);
            order.splice(j < i ? j + 1 : j, 0, b);
            changed = true;
            break;
          }
        }
      }
    } while (changed);
    const cost = vertices.reduce((sum, i) => sum + dist[order[i]][order[i + 1]], 0);
    if (cost < length) {
      length = cost;
      const zero = order.indexOf(0);
      route = order.slice(zero, n).concat(order.slice(0, zero + 1));
    }
  }

  // Held–Karp lower bound. Every tour is a 1-tree with degree two everywhere.
  // Add a penalty per incident edge, then subtract two penalties per vertex.
  const penalty = new Float64Array(n);
  let lower = 0;
  for (let step = 0; step < 1200; step++) {
    const degree = new Int32Array(n);
    let bound = -2 * penalty.reduce((a, b) => a + b);
    function add(i, j) {
      degree[i]++;
      degree[j]++;
      bound += dist[i][j] + penalty[i] + penalty[j];
    }

    // Prim's algorithm on vertices 1 through n-1.
    const key = new Float64Array(n).fill(Infinity);
    const parent = new Int32Array(n);
    key[1] = 0;
    for (let count = 1; count < n; count++) {
      let v = 0;
      for (let i = 1; i < n; i++) {
        if (key[i] !== -Infinity && key[i] < key[v]) v = i;
      }
      if (count > 1) add(v, parent[v]);
      key[v] = -Infinity;
      for (let i = 1; i < n; i++) {
        const cost = dist[v][i] + penalty[v] + penalty[i];
        if (cost < key[i]) {
          key[i] = cost;
          parent[i] = v;
        }
      }
    }
    const neighbours = vertices.slice(1).sort((a, b) =>
      (dist[0][a] + penalty[a]) - (dist[0][b] + penalty[b]));
    add(0, neighbours[0]);
    add(0, neighbours[1] ?? neighbours[0]);
    lower = Math.max(lower, bound);
    const norm = degree.reduce((sum, d) => sum + (d - 2) ** 2, 0);
    if (!norm || lower >= length) break;
    const scale = 1.5 * (1 - step / 1200) * (length - bound) / norm;
    for (let i = 1; i < n; i++) penalty[i] += scale * (degree[i] - 2);
  }
  return { route, length, lower: Math.min(length, lower) };
}
