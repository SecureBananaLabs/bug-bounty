import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { endpoints } from "./manifest.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const appSource = await readFile(resolve(root, "apps/api/src/app.js"), "utf8");
const routeImports = new Map([...appSource.matchAll(/import\s*\{\s*(\w+)\s*\}\s*from\s*["']\.\/routes\/(\w+)\.js["']/g)]
  .map(([, routeName, fileName]) => [routeName, `${fileName}.js`]));
const mountedRoutes = [...appSource.matchAll(/app\.use\(["'](\/api\/[^"']+)["']\s*,\s*(\w+)\s*\)/g)]
  .map(([, prefix, routeName]) => ({ prefix: prefix.replace(/\/$/, ""), routeName }));

function normalize(path) {
  return path.split("?")[0].replace(/\/+$/, "") || "/";
}

function matchesRoute(routePath, candidatePath) {
  const pattern = normalize(routePath)
    .split("/")
    .map((part) => part.startsWith(":") ? "[^/]+" : part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("/");
  return new RegExp(`^${pattern}/?$`).test(normalize(candidatePath));
}

const registered = [];
for (const { prefix, routeName } of mountedRoutes) {
  const fileName = routeImports.get(routeName);
  if (!fileName) throw new Error(`No route import found for mounted router ${routeName}`);
  const source = await readFile(resolve(root, "apps/api/src/routes", fileName), "utf8");
  const routePattern = new RegExp(`\\b${routeName}\\.(get|post|put|patch|delete)\\(["']([^"']+)["']`, "g");
  for (const [, method, path] of source.matchAll(routePattern)) {
    registered.push({ method: method.toUpperCase(), path: `${prefix}${path}` });
  }
}

const manifestKeys = new Set();
const duplicateEntries = [];
for (const endpoint of endpoints) {
  const key = `${endpoint.method.toUpperCase()} ${normalize(new URL(endpoint.path, "http://benchmark.local").pathname)}`;
  if (manifestKeys.has(key)) duplicateEntries.push(key);
  manifestKeys.add(key);
}

const missing = registered.filter((route) => !endpoints.some((endpoint) => endpoint.method.toUpperCase() === route.method
  && matchesRoute(route.path, new URL(endpoint.path, "http://benchmark.local").pathname)));
const stale = endpoints.filter((endpoint) => !registered.some((route) => route.method === endpoint.method.toUpperCase()
  && matchesRoute(route.path, new URL(endpoint.path, "http://benchmark.local").pathname)));

if (duplicateEntries.length || missing.length || stale.length) {
  throw new Error([
    duplicateEntries.length ? `Duplicate benchmark entries: ${duplicateEntries.join(", ")}` : "",
    missing.length ? `Unbenchmarked API routes: ${missing.map(({ method, path }) => `${method} ${path}`).join(", ")}` : "",
    stale.length ? `Manifest entries without a registered route: ${stale.map(({ method, path }) => `${method} ${path}`).join(", ")}` : ""
  ].filter(Boolean).join("\n"));
}

console.log(`Benchmark manifest covers all ${registered.length} registered API routes.`);
