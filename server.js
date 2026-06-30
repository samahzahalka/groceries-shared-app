import { createServer } from "node:http";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import crypto from "node:crypto";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(__dirname, "public");
const dataDir = path.join(__dirname, "data");
const dataFile = path.join(dataDir, "shopping-list.json");

const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || "127.0.0.1";
const ACCESS_CODE = process.env.ACCESS_CODE || "1234";
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const clients = new Set();

let items = [];
const useSupabase = Boolean(SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY);

async function loadItems() {
  if (useSupabase) return;
  await fs.mkdir(dataDir, { recursive: true });
  try {
    const raw = await fs.readFile(dataFile, "utf8");
    items = JSON.parse(raw);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    await saveItems();
  }
}

async function saveItems() {
  if (useSupabase) return;
  await fs.mkdir(dataDir, { recursive: true });
  await fs.writeFile(dataFile, JSON.stringify(items, null, 2));
}

async function supabaseRequest(pathname, options = {}) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${pathname}`, {
    ...options,
    headers: {
      apikey: SUPABASE_SERVICE_ROLE_KEY,
      authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      "content-type": "application/json",
      prefer: "return=representation",
      ...(options.headers || {})
    }
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(`Supabase error: ${message}`);
  }

  if (response.status === 204) return null;
  return response.json();
}

async function listItems() {
  if (!useSupabase) return items;
  return supabaseRequest("shopping_items?select=*&order=createdAt.desc");
}

async function addItem(item) {
  if (!useSupabase) {
    items.unshift(item);
    await saveItems();
    return item;
  }

  const [created] = await supabaseRequest("shopping_items", {
    method: "POST",
    body: JSON.stringify(item)
  });
  return created;
}

async function removeItem(id) {
  if (!useSupabase) {
    const before = items.length;
    items = items.filter((item) => item.id !== id);
    await saveItems();
    return items.length !== before;
  }

  const deleted = await supabaseRequest(`shopping_items?id=eq.${encodeURIComponent(id)}`, {
    method: "DELETE"
  });
  return Array.isArray(deleted) && deleted.length > 0;
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store"
  });
  res.end(body);
}

function broadcast() {
  listItems()
    .then((latestItems) => {
      const event = `data: ${JSON.stringify({ items: latestItems })}\n\n`;
      for (const client of clients) client.write(event);
    })
    .catch(console.error);
}

function isAuthorized(req) {
  const code = new URL(req.url, `http://${req.headers.host}`).searchParams.get("code");
  return code === ACCESS_CODE;
}

async function readBody(req) {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 100_000) throw new Error("Request body is too large");
  }
  return JSON.parse(body || "{}");
}

async function serveStatic(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
  const filePath = path.normalize(path.join(publicDir, pathname));

  if (!filePath.startsWith(publicDir)) {
    sendJson(res, 403, { error: "Forbidden" });
    return;
  }

  try {
    const data = await fs.readFile(filePath);
    const ext = path.extname(filePath);
    const contentTypes = {
      ".html": "text/html; charset=utf-8",
      ".css": "text/css; charset=utf-8",
      ".js": "text/javascript; charset=utf-8",
      ".svg": "image/svg+xml"
    };
    res.writeHead(200, { "content-type": contentTypes[ext] || "application/octet-stream" });
    res.end(data);
  } catch (error) {
    if (error.code === "ENOENT") {
      sendJson(res, 404, { error: "Not found" });
      return;
    }
    throw error;
  }
}

function clean(value) {
  return String(value || "").trim().slice(0, 80);
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);

    if (url.pathname.startsWith("/api/") && !isAuthorized(req)) {
      sendJson(res, 401, { error: "Wrong access code" });
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/items") {
      sendJson(res, 200, { items: await listItems() });
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/events") {
      res.writeHead(200, {
        "content-type": "text/event-stream; charset=utf-8",
        "cache-control": "no-cache, no-transform",
        connection: "keep-alive"
      });
      res.write(`data: ${JSON.stringify({ items: await listItems() })}\n\n`);
      clients.add(res);
      req.on("close", () => clients.delete(res));
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/items") {
      const body = await readBody(req);
      const name = clean(body.name);
      if (!name) {
        sendJson(res, 400, { error: "Missing item name" });
        return;
      }

      const item = {
        id: crypto.randomUUID(),
        name,
        store: clean(body.store) || "Any store",
        quantity: clean(body.quantity) || "1",
        addedBy: clean(body.addedBy) || "Family",
        createdAt: new Date().toISOString()
      };

      const created = await addItem(item);
      broadcast();
      sendJson(res, 201, { item: created });
      return;
    }

    if (req.method === "DELETE" && url.pathname.startsWith("/api/items/")) {
      const id = url.pathname.split("/").pop();
      const removed = await removeItem(id);
      if (!removed) {
        sendJson(res, 404, { error: "Item not found" });
        return;
      }
      broadcast();
      sendJson(res, 200, { ok: true });
      return;
    }

    if (req.method === "GET") {
      await serveStatic(req, res);
      return;
    }

    sendJson(res, 405, { error: "Method not allowed" });
  } catch (error) {
    console.error(error);
    sendJson(res, 500, { error: "Something went wrong on the server" });
  }
});

await loadItems();
server.listen(PORT, HOST, () => {
  console.log(`Shopping list is running on http://${HOST}:${PORT}`);
  console.log(`Access code: ${ACCESS_CODE}`);
});
