// Doom Tech Electronics — Netlify Serverless API backed by Supabase Postgres & Storage
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const AUTH_SECRET = process.env.AUTH_SECRET || "doomtech-secret-key-2026";
const SUPABASE_URL = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const STORAGE_BUCKET = "product-images";

const FALLBACK_SEED = {
  brand: {
    name: "Doom Tech",
    bnName: "ডুম টেক",
    phone: "+880 1770-848793",
    email: "support@doomtech.com",
    address: "House 24, Road 11, Banani, Dhaka 1213, Bangladesh",
    freeShippingThreshold: 1500,
    dhakaShipping: 70,
    outsideShipping: 120
  },
  categories: [],
  products: [],
  coupons: {
    DOOM10: { type: "percent", value: 10, label: "10% Off Doom Tech Launch" },
    TECH150: { type: "flat", value: 150, label: "৳150 Off Electronics Order" }
  },
  orders: [],
  messages: []
};

function loadSeedData() {
  try {
    const candidates = [
      path.join(process.cwd(), "db.json"),
      path.join(__dirname, "..", "..", "db.json")
    ];
    for (const file of candidates) {
      if (fs.existsSync(file)) {
        return JSON.parse(fs.readFileSync(file, "utf8"));
      }
    }
  } catch {}
  return FALLBACK_SEED;
}

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(String(password), salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(":")) return false;
  const [salt, hash] = stored.split(":");
  const derived = crypto.scryptSync(String(password), salt, 64).toString("hex");
  return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(derived, "hex"));
}

function signToken(email) {
  const exp = Date.now() + 1000 * 60 * 60 * 24 * 7;
  const payload = Buffer.from(JSON.stringify({ email, exp })).toString("base64url");
  const sig = crypto.createHmac("sha256", AUTH_SECRET).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

function verifyToken(headers) {
  const auth = headers.authorization || headers.Authorization || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token || !token.includes(".")) return null;
  const [payload, sig] = token.split(".");
  const expected = crypto.createHmac("sha256", AUTH_SECRET).update(payload).digest("base64url");
  if (sig !== expected) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return data.exp > Date.now() ? data : null;
  } catch {
    return null;
  }
}

function jsonResponse(statusCode, data) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    },
    body: JSON.stringify(data)
  };
}

function assertSupabaseConfigured() {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error(
      "Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables in Netlify."
    );
  }
}

async function sbRequest(restPath, options = {}) {
  assertSupabaseConfigured();
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${restPath}`, {
    ...options,
    headers: {
      apikey: SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Supabase error (${res.status}): ${text}`);
  }
  return text ? JSON.parse(text) : null;
}

async function setKey(key, value) {
  await sbRequest("doomtech_store?on_conflict=key", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify([{ key, value, updated_at: new Date().toISOString() }])
  });
}

async function readDB() {
  const rows = await sbRequest("doomtech_store?select=key,value");
  const db = {};
  for (const row of rows || []) {
    db[row.key] = row.value;
  }

  // First-time seed from db.json if store is empty
  if (!db.brand || !Array.isArray(db.products)) {
    const seed = loadSeedData();
    const keys = ["brand", "categories", "products", "coupons", "orders", "messages"];
    const payload = [];
    for (const k of keys) {
      if (db[k] === undefined) {
        db[k] = seed[k] ?? FALLBACK_SEED[k];
        payload.push({ key: k, value: db[k], updated_at: new Date().toISOString() });
      }
    }
    if (payload.length) {
      await sbRequest("doomtech_store?on_conflict=key", {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify(payload)
      });
    }
  }

  // Auto-configure admin credentials (env vars or pre-configured default)
  const adminEmail = (process.env.ADMIN_EMAIL || "abrahamdynast@gmail.com").trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || "12@34#siam";
  if ((!db.admin || !db.admin.email) && adminEmail && adminPassword) {
    db.admin = {
      email: adminEmail,
      passwordHash: hashPassword(adminPassword)
    };
    await setKey("admin", db.admin);
  }

  db.categories = db.categories || [];
  db.products = db.products || [];
  db.coupons = db.coupons || {};
  db.orders = db.orders || [];
  db.messages = db.messages || [];
  return db;
}

async function uploadToSupabaseStorage(fileName, buffer, contentType) {
  assertSupabaseConfigured();
  const uploadUrl = `${SUPABASE_URL}/storage/v1/object/${STORAGE_BUCKET}/${fileName}`;
  const res = await fetch(uploadUrl, {
    method: "POST",
    headers: {
      apikey: SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      "Content-Type": contentType,
      "x-upsert": "true"
    },
    body: buffer
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Storage upload failed (${res.status}): ${errText}`);
  }
  return `${SUPABASE_URL}/storage/v1/object/public/${STORAGE_BUCKET}/${fileName}`;
}

function parseBody(event) {
  if (!event.body) return {};
  const raw = event.isBase64Encoded
    ? Buffer.from(event.body, "base64").toString("utf8")
    : event.body;
  return raw ? JSON.parse(raw) : {};
}

exports.handler = async (event) => {
  const method = event.httpMethod || "GET";
  if (method === "OPTIONS") {
    return { statusCode: 204, body: "" };
  }

  let pathname = event.path || "/";
  pathname = pathname.replace(/^\/\.netlify\/functions\/api/, "");
  if (!pathname.startsWith("/api/")) {
    pathname = "/api" + (pathname.startsWith("/") ? pathname : "/" + pathname);
  }

  try {
    // Public Storefront Data
    if (method === "GET" && pathname === "/api/store") {
      const db = await readDB();
      return jsonResponse(200, {
        brand: db.brand,
        categories: db.categories,
        products: db.products,
        coupons: db.coupons
      });
    }

    // Public Order Creation
    if (method === "POST" && pathname === "/api/orders") {
      const body = parseBody(event);
      const db = await readDB();
      const items = Array.isArray(body.items) ? body.items : [];
      if (!body.customer || !body.phone || !items.length) {
        return jsonResponse(400, { error: "Customer, phone, and cart items are required." });
      }
      const subtotal = items.reduce((sum, i) => sum + Number(i.price) * Number(i.qty), 0);
      const coupon = db.coupons[String(body.coupon || "").toUpperCase()];
      const discount = coupon
        ? coupon.type === "percent"
          ? Math.round((subtotal * coupon.value) / 100)
          : Math.min(coupon.value, subtotal)
        : 0;
      const baseShip = body.zone === "Outside Dhaka" ? db.brand.outsideShipping : db.brand.dhakaShipping;
      const shipping = subtotal >= db.brand.freeShippingThreshold ? 0 : baseShip;
      const total = Math.max(0, subtotal - discount + shipping);

      const order = {
        id: "DT-2026-" + Math.floor(1000 + Math.random() * 9000),
        customer: String(body.customer).trim(),
        phone: String(body.phone).trim(),
        city: `${body.zone || "Dhaka"} — ${String(body.area || "").trim()}`,
        address: String(body.address || "").trim(),
        paymentMethod: "Cash on Delivery",
        date: new Date().toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" }),
        status: "Order Confirmed",
        total,
        items: items.map((i) => `${i.title}${i.color ? ` (${i.color})` : ""} × ${i.qty}`)
      };
      db.orders.unshift(order);
      await setKey("orders", db.orders);
      return jsonResponse(201, { order });
    }

    // Public Order Tracking
    if (method === "GET" && pathname === "/api/orders/track") {
      const q = ((event.queryStringParameters && event.queryStringParameters.q) || "").trim();
      const db = await readDB();
      const order = db.orders.find(
        (o) => o.id.toUpperCase() === q.toUpperCase() || o.phone === q
      );
      if (!order) return jsonResponse(404, { error: "Order not found" });
      return jsonResponse(200, { order });
    }

    // Public Contact / Complaint Submission
    if (method === "POST" && pathname === "/api/messages") {
      const body = parseBody(event);
      const db = await readDB();
      const msg = {
        id: "MSG-" + Date.now(),
        name: String(body.name || "").trim(),
        contact: String(body.contact || "").trim(),
        topic: String(body.topic || "General Inquiry"),
        message: String(body.message || "").trim(),
        date: new Date().toISOString().slice(0, 10),
        status: "Open"
      };
      db.messages.unshift(msg);
      await setKey("messages", db.messages);
      return jsonResponse(201, { ok: true });
    }

    // Admin Setup Status
    if (method === "GET" && pathname === "/api/admin/status") {
      const db = await readDB();
      const configured = Boolean(db.admin && db.admin.email && db.admin.passwordHash);
      return jsonResponse(200, { configured });
    }

    // First-Time Admin Setup
    if (method === "POST" && pathname === "/api/admin/setup") {
      const body = parseBody(event);
      const db = await readDB();
      if (db.admin && db.admin.email && db.admin.passwordHash) {
        return jsonResponse(403, { error: "Admin account is already configured." });
      }
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      if (!email || !email.includes("@") || password.length < 6) {
        return jsonResponse(400, { error: "Valid email and password (min 6 characters) required." });
      }
      db.admin = { email, passwordHash: hashPassword(password) };
      await setKey("admin", db.admin);
      return jsonResponse(201, { token: signToken(email), email });
    }

    // Admin Login
    if (method === "POST" && pathname === "/api/admin/login") {
      const body = parseBody(event);
      const db = await readDB();
      if (!db.admin || !db.admin.email || !db.admin.passwordHash) {
        return jsonResponse(400, { error: "Admin account not set up yet." });
      }
      const email = String(body.email || "").trim().toLowerCase();
      if (email === db.admin.email && verifyPassword(body.password || "", db.admin.passwordHash)) {
        return jsonResponse(200, { token: signToken(email), email });
      }
      return jsonResponse(401, { error: "Invalid admin email or password" });
    }

    // Protected Admin Routes
    const admin = verifyToken(event.headers || {});
    if (!admin) return jsonResponse(401, { error: "Unauthorized" });

    if (method === "GET" && pathname === "/api/admin/dashboard") {
      const db = await readDB();
      const revenue = db.orders
        .filter((o) => o.status !== "Cancelled")
        .reduce((s, o) => s + Number(o.total || 0), 0);
      return jsonResponse(200, {
        stats: {
          revenue,
          ordersCount: db.orders.length,
          pendingOrders: db.orders.filter((o) => o.status !== "Delivered" && o.status !== "Cancelled").length,
          productsCount: db.products.length,
          openMessages: db.messages.filter((m) => m.status === "Open").length
        },
        db
      });
    }

    if (method === "POST" && pathname === "/api/admin/upload") {
      const body = parseBody(event);
      const dataUrl = String(body.dataUrl || "");
      const match = dataUrl.match(/^data:(image\/(png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=]+)$/i);
      if (!match) {
        return jsonResponse(400, { error: "Invalid image format. Use PNG, JPG, WEBP, or GIF." });
      }
      const contentType = match[1].toLowerCase();
      const ext = match[2].toLowerCase() === "jpeg" ? "jpg" : match[2].toLowerCase();
      const buffer = Buffer.from(match[3], "base64");
      if (buffer.length > 4.5 * 1024 * 1024) {
        return jsonResponse(400, { error: "Image must be under 4.5MB for serverless upload." });
      }
      const baseName =
        String(body.filename || "product")
          .replace(/\.[^.]+$/, "")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .slice(0, 40) || "product";
      const fileName = `${Date.now()}-${baseName}.${ext}`;
      const url = await uploadToSupabaseStorage(fileName, buffer, contentType);
      return jsonResponse(201, { url });
    }

    if (method === "POST" && pathname === "/api/admin/products") {
      const body = parseBody(event);
      const db = await readDB();
      const cat = db.categories.find((c) => c.slug === body.category) || db.categories[0] || { slug: "smartwatches", name: "Smartwatches" };
      const price = Number(body.price) || 1500;
      const oldPrice = Number(body.oldPrice) || Math.round(price * 1.2);
      const pct = oldPrice > price ? Math.round(((oldPrice - price) / oldPrice) * 100) : 0;
      const prod = {
        id: "dt-" + Date.now(),
        sku: String(body.sku || "DT-" + Math.floor(100 + Math.random() * 900)).trim(),
        stock: Number(body.stock ?? 10),
        slug: String(body.title || "gadget").toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        title: String(body.title || "New Doom Tech Product").trim(),
        category: cat.slug,
        categoryName: cat.name,
        price,
        oldPrice,
        discountLabel: pct > 0 ? `${pct}% OFF` : "",
        tag: body.tag || "New Arrival",
        bestSeller: Boolean(body.bestSeller),
        exclusive: true,
        newArrival: body.newArrival !== undefined ? Boolean(body.newArrival) : true,
        image: body.image || "assets/images/products/boat-lunar-seek.webp",
        colors: [{ name: "Black", hex: "#18181B" }],
        sizes: ["Standard"],
        description: String(body.description || "Authentic Doom Tech electronics with Cash on Delivery."),
        highlights: ["Cash on Delivery across Bangladesh", "Khadin-verified stock"]
      };
      db.products.unshift(prod);
      await setKey("products", db.products);
      return jsonResponse(201, { product: prod });
    }

    if (method === "PUT" && pathname.startsWith("/api/admin/products/")) {
      const id = pathname.split("/").pop();
      const body = parseBody(event);
      const db = await readDB();
      const idx = db.products.findIndex((p) => p.id === id);
      if (idx === -1) return jsonResponse(404, { error: "Product not found" });
      const cat = db.categories.find((c) => c.slug === body.category);
      const price = Number(body.price ?? db.products[idx].price);
      const oldPrice = Number(body.oldPrice ?? db.products[idx].oldPrice);
      const pct = oldPrice > price ? Math.round(((oldPrice - price) / oldPrice) * 100) : 0;
      db.products[idx] = {
        ...db.products[idx],
        title: body.title ?? db.products[idx].title,
        sku: body.sku ?? db.products[idx].sku,
        stock: body.stock !== undefined ? Number(body.stock) : db.products[idx].stock,
        category: cat ? cat.slug : db.products[idx].category,
        categoryName: cat ? cat.name : db.products[idx].categoryName,
        price,
        oldPrice,
        discountLabel: pct > 0 ? `${pct}% OFF` : "",
        tag: body.tag ?? db.products[idx].tag,
        bestSeller: body.bestSeller !== undefined ? Boolean(body.bestSeller) : db.products[idx].bestSeller,
        newArrival: body.newArrival !== undefined ? Boolean(body.newArrival) : db.products[idx].newArrival,
        image: body.image ?? db.products[idx].image,
        description: body.description ?? db.products[idx].description
      };
      await setKey("products", db.products);
      return jsonResponse(200, { product: db.products[idx] });
    }

    if (method === "DELETE" && pathname.startsWith("/api/admin/products/")) {
      const id = pathname.split("/").pop();
      const db = await readDB();
      db.products = db.products.filter((p) => p.id !== id);
      await setKey("products", db.products);
      return jsonResponse(200, { ok: true });
    }

    if (method === "PATCH" && pathname.startsWith("/api/admin/orders/")) {
      const id = pathname.split("/").pop();
      const body = parseBody(event);
      const db = await readDB();
      const order = db.orders.find((o) => o.id === id);
      if (!order) return jsonResponse(404, { error: "Order not found" });
      order.status = body.status || order.status;
      await setKey("orders", db.orders);
      return jsonResponse(200, { order });
    }

    if (method === "DELETE" && pathname.startsWith("/api/admin/orders/")) {
      const id = pathname.split("/").pop();
      const db = await readDB();
      db.orders = db.orders.filter((o) => o.id !== id);
      await setKey("orders", db.orders);
      return jsonResponse(200, { ok: true });
    }

    if (method === "POST" && pathname === "/api/admin/coupons") {
      const body = parseBody(event);
      const db = await readDB();
      const code = String(body.code || "").trim().toUpperCase();
      if (!code) return jsonResponse(400, { error: "Coupon code required" });
      db.coupons[code] = {
        type: body.type === "flat" ? "flat" : "percent",
        value: Number(body.value) || 10,
        label: body.label || "Atelier Promo"
      };
      await setKey("coupons", db.coupons);
      return jsonResponse(201, { coupons: db.coupons });
    }

    if (method === "DELETE" && pathname.startsWith("/api/admin/coupons/")) {
      const code = decodeURIComponent(pathname.split("/").pop());
      const db = await readDB();
      delete db.coupons[code];
      await setKey("coupons", db.coupons);
      return jsonResponse(200, { coupons: db.coupons });
    }

    if (method === "PATCH" && pathname.startsWith("/api/admin/messages/")) {
      const id = pathname.split("/").pop();
      const db = await readDB();
      const msg = db.messages.find((m) => m.id === id);
      if (msg) msg.status = "Resolved";
      await setKey("messages", db.messages);
      return jsonResponse(200, { ok: true });
    }

    if (method === "PUT" && pathname === "/api/admin/settings") {
      const body = parseBody(event);
      const db = await readDB();
      db.brand = {
        ...db.brand,
        phone: body.phone ?? db.brand.phone,
        email: body.email ?? db.brand.email,
        address: body.address ?? db.brand.address,
        freeShippingThreshold: Number(body.freeShippingThreshold ?? db.brand.freeShippingThreshold),
        dhakaShipping: Number(body.dhakaShipping ?? db.brand.dhakaShipping),
        outsideShipping: Number(body.outsideShipping ?? db.brand.outsideShipping)
      };
      await setKey("brand", db.brand);
      return jsonResponse(200, { brand: db.brand });
    }

    if (method === "PUT" && pathname === "/api/admin/account") {
      const body = parseBody(event);
      const db = await readDB();
      const email = String(body.email || db.admin?.email || "").trim().toLowerCase();
      if (!email || !email.includes("@")) {
        return jsonResponse(400, { error: "Valid email is required." });
      }
      if (body.password && String(body.password).length < 6) {
        return jsonResponse(400, { error: "Password must be at least 6 characters." });
      }
      db.admin = {
        email,
        passwordHash: body.password ? hashPassword(body.password) : db.admin.passwordHash
      };
      await setKey("admin", db.admin);
      return jsonResponse(200, { token: signToken(email), email });
    }

    return jsonResponse(404, { error: "API route not found" });
  } catch (err) {
    return jsonResponse(500, { error: err.message || "Internal server error" });
  }
};
