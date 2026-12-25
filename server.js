// Doom Tech Electronics — Lightweight Zero-Dependency Node.js Backend & Admin API
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = Number(process.env.PORT) || 4173;
const ROOT = __dirname;
const DB_PATH = path.join(ROOT, "db.json");
const AUTH_SECRET = process.env.AUTH_SECRET || "doomtech-secret-key-2026";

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

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml"
};

const SEED_DB = {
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

function readDB() {
  if (!fs.existsSync(DB_PATH)) {
    fs.writeFileSync(DB_PATH, JSON.stringify(SEED_DB, null, 2), "utf8");
  }
  const db = JSON.parse(fs.readFileSync(DB_PATH, "utf8"));
  const adminEmail = (process.env.ADMIN_EMAIL || "abrahamdynast@gmail.com").trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || "12@34#siam";
  if ((!db.admin || !db.admin.email) && adminEmail && adminPassword) {
    db.admin = {
      email: adminEmail,
      passwordHash: hashPassword(adminPassword)
    };
    writeDB(db);
  }
  return db;
}

function writeDB(db) {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), "utf8");
}

function sendJSON(res, status, data) {
  const payload = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(payload)
  });
  res.end(payload);
}

function readBody(req, maxBytes = 1e6) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > maxBytes) reject(new Error("Payload too large"));
    });
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });
  });
}

function signToken(email) {
  const exp = Date.now() + 1000 * 60 * 60 * 24 * 7;
  const payload = Buffer.from(JSON.stringify({ email, exp })).toString("base64url");
  const sig = crypto.createHmac("sha256", AUTH_SECRET).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

function verifyToken(req) {
  const auth = req.headers.authorization || "";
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

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = url.pathname;

  // API Routes
  if (pathname.startsWith("/api/")) {
    try {
      // Public Storefront Data
      if (req.method === "GET" && pathname === "/api/store") {
        const db = readDB();
        return sendJSON(res, 200, {
          brand: db.brand,
          categories: db.categories,
          products: db.products,
          coupons: db.coupons
        });
      }

      // Public Order Creation
      if (req.method === "POST" && pathname === "/api/orders") {
        const body = await readBody(req);
        const db = readDB();
        const items = Array.isArray(body.items) ? body.items : [];
        if (!body.customer || !body.phone || !items.length) {
          return sendJSON(res, 400, { error: "Customer, phone, and cart items are required." });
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
        writeDB(db);
        return sendJSON(res, 201, { order });
      }

      // Public Order Tracking
      if (req.method === "GET" && pathname === "/api/orders/track") {
        const q = (url.searchParams.get("q") || "").trim();
        const db = readDB();
        const order = db.orders.find(
          (o) => o.id.toUpperCase() === q.toUpperCase() || o.phone === q
        );
        if (!order) return sendJSON(res, 404, { error: "Order not found" });
        return sendJSON(res, 200, { order });
      }

      // Public Contact / Complaint Submission
      if (req.method === "POST" && pathname === "/api/messages") {
        const body = await readBody(req);
        const db = readDB();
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
        writeDB(db);
        return sendJSON(res, 201, { ok: true });
      }

      // Admin Setup Status
      if (req.method === "GET" && pathname === "/api/admin/status") {
        const db = readDB();
        const configured = Boolean(db.admin && db.admin.email && db.admin.passwordHash);
        return sendJSON(res, 200, { configured });
      }

      // First-Time Admin Setup
      if (req.method === "POST" && pathname === "/api/admin/setup") {
        const body = await readBody(req);
        const db = readDB();
        if (db.admin && db.admin.email && db.admin.passwordHash) {
          return sendJSON(res, 403, { error: "Admin account is already configured." });
        }
        const email = String(body.email || "").trim().toLowerCase();
        const password = String(body.password || "");
        if (!email || !email.includes("@") || password.length < 6) {
          return sendJSON(res, 400, { error: "Valid email and password (min 6 characters) required." });
        }
        db.admin = { email, passwordHash: hashPassword(password) };
        writeDB(db);
        return sendJSON(res, 201, { token: signToken(email), email });
      }

      // Admin Login
      if (req.method === "POST" && pathname === "/api/admin/login") {
        const body = await readBody(req);
        const db = readDB();
        if (!db.admin || !db.admin.email || !db.admin.passwordHash) {
          return sendJSON(res, 400, { error: "Admin account not set up yet." });
        }
        const email = String(body.email || "").trim().toLowerCase();
        if (email === db.admin.email && verifyPassword(body.password || "", db.admin.passwordHash)) {
          return sendJSON(res, 200, { token: signToken(email), email });
        }
        return sendJSON(res, 401, { error: "Invalid admin email or password" });
      }

      // Protected Admin Routes
      const admin = verifyToken(req);
      if (!admin) return sendJSON(res, 401, { error: "Unauthorized" });

      if (req.method === "GET" && pathname === "/api/admin/dashboard") {
        const db = readDB();
        const revenue = db.orders
          .filter((o) => o.status !== "Cancelled")
          .reduce((s, o) => s + Number(o.total || 0), 0);
        return sendJSON(res, 200, {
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

      // Device Image Upload (Protected)
      if (req.method === "POST" && pathname === "/api/admin/upload") {
        const body = await readBody(req, 10e6);
        const dataUrl = String(body.dataUrl || "");
        const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=]+)$/i);
        if (!match) {
          return sendJSON(res, 400, { error: "Invalid image format. Use PNG, JPG, WEBP, or GIF." });
        }
        const ext = match[1].toLowerCase() === "jpeg" ? "jpg" : match[1].toLowerCase();
        const buffer = Buffer.from(match[2], "base64");
        if (buffer.length > 5 * 1024 * 1024) {
          return sendJSON(res, 400, { error: "Image must be under 5MB." });
        }
        const uploadDir = path.join(ROOT, "assets", "images", "uploads");
        if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
        const baseName = String(body.filename || "product")
          .replace(/\.[^.]+$/, "")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .slice(0, 40) || "product";
        const fileName = `${Date.now()}-${baseName}.${ext}`;
        fs.writeFileSync(path.join(uploadDir, fileName), buffer);
        return sendJSON(res, 201, { url: `assets/images/uploads/${fileName}` });
      }

      if (req.method === "POST" && pathname === "/api/admin/products") {
        const body = await readBody(req);
        const db = readDB();
        const cat = db.categories.find((c) => c.slug === body.category) || db.categories[0];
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
          newArrival: true,
          image: body.image || "assets/images/products/boat-lunar-seek.webp",
          colors: [{ name: "Black", hex: "#18181B" }],
          sizes: ["Standard"],
          description: String(body.description || "Authentic Doom Tech electronics with Cash on Delivery."),
          highlights: ["Cash on Delivery across Bangladesh", "Khadin-verified stock"]
        };
        db.products.unshift(prod);
        writeDB(db);
        return sendJSON(res, 201, { product: prod });
      }

      if (req.method === "PUT" && pathname.startsWith("/api/admin/products/")) {
        const id = pathname.split("/").pop();
        const body = await readBody(req);
        const db = readDB();
        const idx = db.products.findIndex((p) => p.id === id);
        if (idx === -1) return sendJSON(res, 404, { error: "Product not found" });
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
        writeDB(db);
        return sendJSON(res, 200, { product: db.products[idx] });
      }

      if (req.method === "DELETE" && pathname.startsWith("/api/admin/products/")) {
        const id = pathname.split("/").pop();
        const db = readDB();
        db.products = db.products.filter((p) => p.id !== id);
        writeDB(db);
        return sendJSON(res, 200, { ok: true });
      }

      if (req.method === "PATCH" && pathname.startsWith("/api/admin/orders/")) {
        const id = pathname.split("/").pop();
        const body = await readBody(req);
        const db = readDB();
        const order = db.orders.find((o) => o.id === id);
        if (!order) return sendJSON(res, 404, { error: "Order not found" });
        order.status = body.status || order.status;
        writeDB(db);
        return sendJSON(res, 200, { order });
      }

      if (req.method === "DELETE" && pathname.startsWith("/api/admin/orders/")) {
        const id = pathname.split("/").pop();
        const db = readDB();
        db.orders = db.orders.filter((o) => o.id !== id);
        writeDB(db);
        return sendJSON(res, 200, { ok: true });
      }

      if (req.method === "PUT" && pathname === "/api/admin/account") {
        const body = await readBody(req);
        const db = readDB();
        const email = String(body.email || db.admin?.email || "").trim().toLowerCase();
        if (!email || !email.includes("@")) {
          return sendJSON(res, 400, { error: "Valid email is required." });
        }
        const nextAdmin = {
          email,
          passwordHash: body.password
            ? (String(body.password).length >= 6
                ? hashPassword(body.password)
                : (() => { throw new Error("Password must be at least 6 characters."); })())
            : db.admin.passwordHash
        };
        db.admin = nextAdmin;
        writeDB(db);
        return sendJSON(res, 200, { token: signToken(email), email });
      }

      if (req.method === "POST" && pathname === "/api/admin/coupons") {
        const body = await readBody(req);
        const db = readDB();
        const code = String(body.code || "").trim().toUpperCase();
        if (!code) return sendJSON(res, 400, { error: "Coupon code required" });
        db.coupons[code] = {
          type: body.type === "flat" ? "flat" : "percent",
          value: Number(body.value) || 10,
          label: body.label || "Atelier Promo"
        };
        writeDB(db);
        return sendJSON(res, 201, { coupons: db.coupons });
      }

      if (req.method === "DELETE" && pathname.startsWith("/api/admin/coupons/")) {
        const code = decodeURIComponent(pathname.split("/").pop());
        const db = readDB();
        delete db.coupons[code];
        writeDB(db);
        return sendJSON(res, 200, { coupons: db.coupons });
      }

      if (req.method === "PATCH" && pathname.startsWith("/api/admin/messages/")) {
        const id = pathname.split("/").pop();
        const db = readDB();
        const msg = db.messages.find((m) => m.id === id);
        if (msg) msg.status = "Resolved";
        writeDB(db);
        return sendJSON(res, 200, { ok: true });
      }

      if (req.method === "PUT" && pathname === "/api/admin/settings") {
        const body = await readBody(req);
        const db = readDB();
        db.brand = {
          ...db.brand,
          phone: body.phone ?? db.brand.phone,
          email: body.email ?? db.brand.email,
          address: body.address ?? db.brand.address,
          freeShippingThreshold: Number(body.freeShippingThreshold ?? db.brand.freeShippingThreshold),
          dhakaShipping: Number(body.dhakaShipping ?? db.brand.dhakaShipping),
          outsideShipping: Number(body.outsideShipping ?? db.brand.outsideShipping)
        };
        writeDB(db);
        return sendJSON(res, 200, { brand: db.brand });
      }

      return sendJSON(res, 404, { error: "API route not found" });
    } catch (err) {
      return sendJSON(res, 500, { error: err.message });
    }
  }

  // Static Files
  let reqPath = pathname === "/" ? "/index.html" : pathname === "/admin" ? "/admin.html" : pathname;
  const safePath = path.normalize(reqPath).replace(/^(\.\.[/\\])+/, "");
  const filePath = path.join(ROOT, safePath);

  if (filePath.startsWith(ROOT) && fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
    fs.createReadStream(filePath).pipe(res);
  } else {
    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("Not Found");
  }
});

server.listen(PORT, () => {
  console.log(`Doom Tech Electronics running at http://localhost:${PORT}`);
  console.log(`Admin Panel available at http://localhost:${PORT}/admin`);
});
