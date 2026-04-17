const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");

const HOST = process.env.HOST || "0.0.0.0";
const PORT = Number(process.env.PORT || 3000);
const ROOT_DIR = __dirname;
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT_DIR, "data");
const DB_FILE = path.join(DATA_DIR, "db.json");
const STAFF_SESSION_TTL_MS = 1000 * 60 * 60 * 12;
const DEFAULT_ALLOWED_STAFF = [
  { phone: "0902519826", name: "Havan Admin" },
  { phone: "0988888888", name: "Havan Sales 1" },
  { phone: "0912345678", name: "Havan Sales 2" },
];

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".md": "text/markdown; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};

async function ensureDatabase() {
  await fs.mkdir(DATA_DIR, { recursive: true });

  try {
    await fs.access(DB_FILE);
  } catch {
    const initialDb = {
      customers: [],
      quotes: [],
      staff: DEFAULT_ALLOWED_STAFF,
      sessions: [],
      meta: {
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    };
    await fs.writeFile(DB_FILE, JSON.stringify(initialDb, null, 2));
  }
}

async function readDb() {
  await ensureDatabase();
  const raw = await fs.readFile(DB_FILE, "utf8");
  return JSON.parse(raw);
}

async function writeDb(db) {
  db.staff = Array.isArray(db.staff) && db.staff.length ? db.staff : DEFAULT_ALLOWED_STAFF;
  db.sessions = Array.isArray(db.sessions) ? db.sessions : [];
  db.meta = { ...(db.meta || {}), updatedAt: new Date().toISOString() };
  await fs.writeFile(DB_FILE, JSON.stringify(db, null, 2));
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Staff-Token",
  });
  res.end(JSON.stringify(payload));
}

function sendText(res, statusCode, message) {
  res.writeHead(statusCode, { "Content-Type": "text/plain; charset=utf-8" });
  res.end(message);
}

async function parseRequestBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }

  if (!chunks.length) {
    return {};
  }

  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function getQuoteTotal(quoteData) {
  const subtotal = Number(quoteData?.summary?.subtotal) || 0;
  const taxRate = Number(quoteData?.summary?.taxRate) || 0;
  const discount = Number(quoteData?.summary?.discount) || 0;
  return subtotal + subtotal * (taxRate / 100) - discount;
}

function sanitizeCustomer(customer) {
  return {
    name: String(customer.name || "").trim(),
    email: String(customer.email || "").trim(),
    phone: String(customer.phone || "").trim(),
    address: String(customer.address || "").trim(),
    updatedAt: new Date().toISOString(),
  };
}

function normalizePhone(phone) {
  return String(phone || "").replace(/\D/g, "");
}

function getStaffToken(req) {
  return String(req.headers["x-staff-token"] || "").trim();
}

function pruneExpiredSessions(db) {
  const now = Date.now();
  db.sessions = (db.sessions || []).filter((session) => {
    return new Date(session.expiresAt).getTime() > now;
  });
}

function createSession(staff) {
  const now = new Date();
  return {
    token: crypto.randomUUID(),
    phone: staff.phone,
    name: staff.name,
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + STAFF_SESSION_TTL_MS).toISOString(),
  };
}

async function requireStaffSession(req, res) {
  const token = getStaffToken(req);
  if (!token) {
    sendJson(res, 401, { error: "Staff session is required." });
    return null;
  }

  const db = await readDb();
  pruneExpiredSessions(db);
  const session = (db.sessions || []).find((entry) => entry.token === token);
  if (!session) {
    await writeDb(db);
    sendJson(res, 401, { error: "Staff session is invalid or expired." });
    return null;
  }

  await writeDb(db);
  return { db, session };
}

async function handleApi(req, res, pathname) {
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, X-Staff-Token",
    });
    res.end();
    return true;
  }

  if (pathname === "/api/health" && req.method === "GET") {
    sendJson(res, 200, {
      ok: true,
      now: new Date().toISOString(),
    });
    return true;
  }

  if (pathname === "/api/auth/verify-phone" && req.method === "POST") {
    const payload = await parseRequestBody(req);
    const phone = normalizePhone(payload.phone);
    const db = await readDb();
    db.staff = Array.isArray(db.staff) && db.staff.length ? db.staff : DEFAULT_ALLOWED_STAFF;
    pruneExpiredSessions(db);

    const staff = db.staff.find((entry) => normalizePhone(entry.phone) === phone);
    if (!staff) {
      await writeDb(db);
      sendJson(res, 403, { error: "Phone number is not allowed for manual entry." });
      return true;
    }

    db.sessions = (db.sessions || []).filter((entry) => normalizePhone(entry.phone) !== phone);
    const session = createSession(staff);
    db.sessions.push(session);
    await writeDb(db);

    sendJson(res, 200, {
      session: {
        token: session.token,
        phone: session.phone,
        name: session.name,
        expiresAt: session.expiresAt,
        allowed: true,
      },
    });
    return true;
  }

  if (pathname === "/api/auth/session" && req.method === "GET") {
    const token = getStaffToken(req);
    if (!token) {
      sendJson(res, 200, { session: null });
      return true;
    }

    const db = await readDb();
    pruneExpiredSessions(db);
    const session = (db.sessions || []).find((entry) => entry.token === token);
    await writeDb(db);
    sendJson(res, 200, {
      session: session
        ? {
            token: session.token,
            phone: session.phone,
            name: session.name,
            expiresAt: session.expiresAt,
            allowed: true,
          }
        : null,
    });
    return true;
  }

  if (pathname === "/api/auth/logout" && req.method === "POST") {
    const token = getStaffToken(req);
    const db = await readDb();
    db.sessions = (db.sessions || []).filter((entry) => entry.token !== token);
    await writeDb(db);
    sendJson(res, 204, {});
    return true;
  }

  if (pathname === "/api/customers" && req.method === "GET") {
    const db = await readDb();
    sendJson(res, 200, { customers: db.customers || [] });
    return true;
  }

  if (pathname === "/api/customers" && req.method === "POST") {
    const authContext = await requireStaffSession(req, res);
    if (!authContext) {
      return true;
    }

    const payload = sanitizeCustomer(await parseRequestBody(req));
    if (!payload.name) {
      sendJson(res, 400, { error: "Customer name is required." });
      return true;
    }

    const db = authContext.db;
    const existingIndex = (db.customers || []).findIndex((entry) => {
      return payload.phone && entry.phone && normalizePhone(payload.phone) === normalizePhone(entry.phone);
    });

    if (existingIndex >= 0) {
      db.customers[existingIndex] = {
        ...db.customers[existingIndex],
        ...payload,
      };
    } else {
      db.customers.push({
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
        ...payload,
      });
    }

    await writeDb(db);
    sendJson(res, 200, { customers: db.customers });
    return true;
  }

  if (pathname === "/api/quotes" && req.method === "POST") {
    const authContext = await requireStaffSession(req, res);
    if (!authContext) {
      return true;
    }

    const payload = await parseRequestBody(req);
    if (!payload.quote) {
      sendJson(res, 400, { error: "Quote payload is required." });
      return true;
    }

    const db = authContext.db;
    const quoteId = payload.id || crypto.randomUUID();
    const now = new Date().toISOString();
    const normalizedQuote = {
      id: quoteId,
      number: payload.quote?.invoice?.number || "",
      customerName: payload.quote?.customer?.name || "",
      customerPhone: payload.quote?.customer?.phone || "",
      total: getQuoteTotal(payload.quote),
      data: payload.quote,
      updatedBy: authContext.session.phone,
      updatedAt: now,
    };

    const existingIndex = (db.quotes || []).findIndex((entry) => entry.id === quoteId);
    if (existingIndex >= 0) {
      db.quotes[existingIndex] = {
        ...db.quotes[existingIndex],
        ...normalizedQuote,
      };
    } else {
      db.quotes.push({
        createdAt: now,
        ...normalizedQuote,
      });
    }

    await writeDb(db);
    sendJson(res, 200, { quote: normalizedQuote });
    return true;
  }

  if (pathname.startsWith("/api/quotes/") && req.method === "GET") {
    const quoteId = pathname.split("/").pop();
    const db = await readDb();
    const quote = (db.quotes || []).find((entry) => entry.id === quoteId);
    if (!quote) {
      sendJson(res, 404, { error: "Quote not found." });
      return true;
    }

    sendJson(res, 200, { quote });
    return true;
  }

  return false;
}

async function serveStatic(res, pathname) {
  const requested = pathname === "/" ? "/index.html" : pathname;
  const safePath = path.normalize(requested).replace(/^(\.\.[/\\])+/, "");
  const filePath = path.join(ROOT_DIR, safePath);

  if (!filePath.startsWith(ROOT_DIR)) {
    sendText(res, 403, "Forbidden");
    return;
  }

  try {
    const contents = await fs.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
    });
    res.end(contents);
  } catch {
    try {
      const indexFile = await fs.readFile(path.join(ROOT_DIR, "index.html"));
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
      });
      res.end(indexFile);
    } catch {
      sendText(res, 404, "Not found");
    }
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  try {
    const handled = await handleApi(req, res, url.pathname);
    if (handled) {
      return;
    }

    await serveStatic(res, url.pathname);
  } catch (error) {
    sendJson(res, 500, {
      error: "Internal server error.",
      detail: error.message,
    });
  }
});

ensureDatabase()
  .then(() => {
    server.listen(PORT, HOST, () => {
      console.log(`Havan QuoteFlow server running at http://${HOST}:${PORT}`);
    });
  })
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
