// 极简 Dijkstra（CommonJS 格式，匹配 segments.js 的 require 调用）
// 只需处理 qrcode 的图结构：{ [nodeId]: { [neighborId]: weight } }
function find_path(graph, start, end) {
  if (!graph || typeof graph !== 'object') return [];
  const keys = Object.keys(graph);
  const dist = Object.create(null);
  const prev = Object.create(null);
  const visited = Object.create(null);
  for (const k of keys) dist[k] = Infinity;
  dist[start] = 0;

  while (true) {
    let u = null;
    let best = Infinity;
    for (const k of keys) {
      if (!visited[k] && dist[k] < best) { best = dist[k]; u = k; }
    }
    if (u === null) break;
    if (u === end) break;
    visited[u] = true;
    const edges = graph[u] || {};
    for (const v of Object.keys(edges)) {
      const w = edges[v];
      if (typeof w !== 'number') continue;
      if (!(v in dist)) dist[v] = Infinity;
      const nd = dist[u] + w;
      if (nd < dist[v]) { dist[v] = nd; prev[v] = u; }
    }
  }

  const path = [];
  let cur = end;
  let guard = 0;
  while (cur !== undefined && guard++ < 100000) {
    path.unshift(cur);
    if (cur === start) break;
    cur = prev[cur];
  }
  return path;
}

module.exports = { find_path };
