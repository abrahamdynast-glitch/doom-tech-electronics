// Doom Tech Electronics — Lightweight Storefront Application (COD-Only)
(function () {
  let { brand, categories, products, coupons, sampleOrders } = window.DT_DATA;

  const state = {
    cart: JSON.parse(localStorage.getItem("dt_cart") || "[]"),
    coupon: localStorage.getItem("dt_coupon") || "",
    orders: Object.assign({}, sampleOrders, JSON.parse(localStorage.getItem("dt_orders") || "{}")),
    searchQuery: "",
    filterMin: "",
    filterMax: "",
    sortBy: "featured"
  };

  const fmt = (n) => "৳ " + Number(n).toLocaleString("en-US");
  const root = document.getElementById("appRoot");
  const toastEl = document.getElementById("toast");
  let toastTimer = null;

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2600);
  }

  function saveCart() {
    localStorage.setItem("dt_cart", JSON.stringify(state.cart));
    localStorage.setItem("dt_coupon", state.coupon);
    updateCartBadges();
    renderCartDrawer();
  }

  function getCartTotals(city = "Dhaka") {
    const subtotal = state.cart.reduce((s, item) => s + item.price * item.qty, 0);
    const count = state.cart.reduce((s, item) => s + item.qty, 0);
    let discount = 0;
    const c = coupons[state.coupon];
    if (c && subtotal > 0) {
      discount = c.type === "percent" ? Math.round((subtotal * c.value) / 100) : Math.min(c.value, subtotal);
    }
    const baseShip = city === "Dhaka" ? brand.dhakaShipping : brand.outsideShipping;
    const shipping = subtotal === 0 ? 0 : subtotal >= brand.freeShippingThreshold ? 0 : baseShip;
    const total = Math.max(0, subtotal - discount + shipping);
    return { subtotal, count, discount, shipping, total, couponInfo: c || null };
  }

  function updateCartBadges() {
    const count = state.cart.reduce((s, i) => s + i.qty, 0);
    document.getElementById("headerCartCount").textContent = count;
    document.getElementById("drawerCartCount").textContent = count;
    document.getElementById("mobileCartCount").textContent = count;
  }

  function addToCart(productId, colorName, qty = 1, openDrawer = true) {
    const prod = products.find((p) => p.id === productId);
    if (!prod) return;
    const col = colorName || (prod.colors && prod.colors[0] ? prod.colors[0].name : "Standard");
    const existing = state.cart.find((i) => i.id === prod.id && i.color === col);
    if (existing) {
      existing.qty += qty;
    } else {
      state.cart.push({
        id: prod.id,
        sku: prod.sku || "",
        slug: prod.slug,
        title: prod.title,
        price: prod.price,
        image: prod.image,
        color: col,
        qty
      });
    }
    saveCart();
    showToast(`Added "${prod.title}" to your bag`);
    if (openDrawer) openCartDrawer();
  }

  function updateCartItemQty(index, delta) {
    if (!state.cart[index]) return;
    state.cart[index].qty += delta;
    if (state.cart[index].qty <= 0) state.cart.splice(index, 1);
    saveCart();
    if (location.hash.startsWith("#cart") || location.hash.startsWith("#checkout")) renderRoute();
  }

  function removeCartItem(index) {
    state.cart.splice(index, 1);
    saveCart();
    showToast("Item removed from bag");
    if (location.hash.startsWith("#cart") || location.hash.startsWith("#checkout")) renderRoute();
  }

  // Drawers
  const cartDrawer = document.getElementById("cartDrawer");
  const cartBackdrop = document.getElementById("cartDrawerBackdrop");
  const mobileDrawer = document.getElementById("mobileDrawer");
  const mobileBackdrop = document.getElementById("mobileDrawerBackdrop");

  function openCartDrawer() {
    renderCartDrawer();
    cartDrawer.classList.add("open");
    cartBackdrop.classList.add("open");
  }
  function closeCartDrawer() {
    cartDrawer.classList.remove("open");
    cartBackdrop.classList.remove("open");
  }
  function openMobileDrawer() {
    mobileDrawer.classList.add("open");
    mobileBackdrop.classList.add("open");
  }
  function closeMobileDrawer() {
    mobileDrawer.classList.remove("open");
    mobileBackdrop.classList.remove("open");
  }

  function renderShippingMeter(subtotal) {
    const rem = brand.freeShippingThreshold - subtotal;
    if (subtotal === 0) {
      return `<div class="free-shipping-meter">Free nationwide delivery on orders <strong>${fmt(brand.freeShippingThreshold)}+</strong></div>`;
    }
    if (rem <= 0) {
      return `<div class="free-shipping-meter unlocked">&#10003; You unlocked <strong>Free Nationwide Delivery!</strong></div>`;
    }
    return `<div class="free-shipping-meter">Add <strong>${fmt(rem)}</strong> more to unlock <strong>Free Nationwide Delivery</strong></div>`;
  }

  function renderCartDrawer() {
    const { subtotal } = getCartTotals("Dhaka");
    document.getElementById("drawerShippingMeter").outerHTML = `<div id="drawerShippingMeter">${renderShippingMeter(subtotal)}</div>`;
    const body = document.getElementById("cartDrawerBody");
    const footer = document.getElementById("cartDrawerFooter");

    if (state.cart.length === 0) {
      body.innerHTML = `
        <div style="text-align:center;padding:48px 12px;">
          <p style="color:var(--muted);margin-bottom:18px;">Your shopping bag is currently empty.</p>
          <a href="#shop" class="btn btn-primary btn-sm" id="drawerExploreBtn">Browse Electronics</a>
        </div>`;
      footer.innerHTML = "";
      document.getElementById("drawerExploreBtn")?.addEventListener("click", closeCartDrawer);
      return;
    }

    body.innerHTML = state.cart
      .map(
        (item, idx) => `
      <div class="cart-item-row">
        <img class="cart-item-thumb" src="${item.image}" alt="${item.title}" />
        <div>
          <a href="#product/${item.slug}" style="font-weight:600;font-size:14px;">${item.title}</a>
          <div style="font-size:12px;color:var(--muted);margin:2px 0 8px;">${item.color}</div>
          <div style="display:flex;align-items:center;gap:10px;">
            <div class="qty-control" style="transform:scale(0.88);transform-origin:left;">
              <button type="button" data-d-qty="${idx}:-1" aria-label="Decrease quantity">&minus;</button>
              <span>${item.qty}</span>
              <button type="button" data-d-qty="${idx}:1" aria-label="Increase quantity">+</button>
            </div>
            <button type="button" class="remove-btn" data-d-rem="${idx}">Remove</button>
          </div>
        </div>
        <div style="font-weight:600;font-size:14px;">${fmt(item.price * item.qty)}</div>
      </div>`
      )
      .join("");

    footer.innerHTML = `
      <div class="summary-row"><span>Subtotal</span><strong>${fmt(subtotal)}</strong></div>
      <div style="font-size:12px;color:var(--muted);margin-bottom:12px;">Cash on Delivery only &bull; Shipping calculated at checkout.</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
        <a href="#cart" class="btn btn-outline btn-sm" id="drawerViewCartBtn">View Bag</a>
        <a href="#checkout" class="btn btn-primary btn-sm" id="drawerCheckoutBtn">COD Checkout</a>
      </div>`;

    body.querySelectorAll("[data-d-qty]").forEach((btn) =>
      btn.addEventListener("click", () => {
        const [i, d] = btn.dataset.dQty.split(":").map(Number);
        updateCartItemQty(i, d);
      })
    );
    body.querySelectorAll("[data-d-rem]").forEach((btn) =>
      btn.addEventListener("click", () => removeCartItem(Number(btn.dataset.dRem)))
    );
    document.getElementById("drawerViewCartBtn")?.addEventListener("click", closeCartDrawer);
    document.getElementById("drawerCheckoutBtn")?.addEventListener("click", closeCartDrawer);
  }

  function productCardHTML(p) {
    const swatches = (p.colors || [])
      .slice(0, 4)
      .map((c) => `<span class="swatch-dot" title="${c.name}" style="background:${c.hex};"></span>`)
      .join("");
    const stockBadge =
      p.stock > 0
        ? `<span style="font-size:11px;color:var(--success);font-weight:600;">In Stock (${p.stock})</span>`
        : `<span style="font-size:11px;color:var(--sale);font-weight:600;">Restocking</span>`;
    return `
      <article class="product-card">
        <a href="#product/${p.slug}" class="product-media">
          <img src="${p.image}" alt="${p.title}" loading="lazy" />
          ${p.discountLabel ? `<span class="badge-sale">${p.discountLabel}</span>` : ""}
          ${p.tag ? `<span class="badge-tag">${p.tag}</span>` : ""}
        </a>
        <div class="product-body">
          <span class="product-brand">Doom Tech &bull; ${p.categoryName}</span>
          <a href="#product/${p.slug}"><h3 class="product-title">${p.title}</h3></a>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <div class="swatch-row">${swatches}</div>
            ${stockBadge}
          </div>
          <div class="price-row">
            <span class="price-current">${fmt(p.price)}</span>
            ${p.oldPrice > p.price ? `<span class="price-old">${fmt(p.oldPrice)}</span>` : ""}
          </div>
          <div class="card-actions">
            <button type="button" class="btn btn-outline btn-sm" data-add="${p.id}">Add to Bag</button>
            <button type="button" class="btn btn-primary btn-sm" data-order="${p.id}">Order COD</button>
          </div>
        </div>
      </article>`;
  }

  function bindCardButtons(scope = root) {
    scope.querySelectorAll("[data-add]").forEach((btn) =>
      btn.addEventListener("click", () => addToCart(btn.dataset.add))
    );
    scope.querySelectorAll("[data-order]").forEach((btn) =>
      btn.addEventListener("click", () => {
        addToCart(btn.dataset.order, null, 1, false);
        location.hash = "#checkout";
      })
    );
  }

  // Views
  function renderHome() {
    const bestSellers = products.filter((p) => p.bestSeller).slice(0, 4);
    const aiSeries = products.filter((p) => p.category === "smart-glasses" || p.id === "zt-17").slice(0, 4);

    root.innerHTML = `
      <section class="hero-section">
        <div class="container">
          <div class="hero-banner" style="background:linear-gradient(135deg,#0f172a 0%,#1e293b 55%,#111827 100%);">
            <img class="hero-bg" src="assets/images/products/f8-ai-glass.webp" alt="Doom Tech Electronics Series" style="opacity:0.28;object-fit:contain;object-position:right center;padding:24px;" />
            <div class="hero-scrim" style="background:linear-gradient(90deg,rgba(15,23,42,0.95) 0%,rgba(15,23,42,0.75) 55%,rgba(15,23,42,0.2) 100%);"></div>
            <div class="hero-content">
              <span class="hero-eyebrow">Doom Tech Electronics Series &bull; Bangladesh</span>
              <h1>Smart Tech, Ready to Ship.</h1>
              <p>Explore authentic smartwatches, boAt wireless audio, AI smart glasses, and power gadgets — all with fast nationwide Cash on Delivery.</p>
              <div class="hero-cta-row">
                <a href="#shop" class="btn btn-gold">Shop All Electronics</a>
                <a href="#category/smartwatches" class="btn btn-outline-light">Smartwatches</a>
              </div>
            </div>
          </div>

          <div class="trust-strip">
            <div class="trust-item"><div class="trust-icon">&#10003;</div><div><strong>Cash on Delivery Only</strong><span>Pay safely at your doorstep</span></div></div>
            <div class="trust-item"><div class="trust-icon">&#9733;</div><div><strong>Free Delivery ৳1,500+</strong><span>Automatic at checkout</span></div></div>
            <div class="trust-item"><div class="trust-icon">&#8634;</div><div><strong>7-Day Replacement</strong><span>Hassle-free warranty</span></div></div>
            <div class="trust-item"><div class="trust-icon">&#9889;</div><div><strong>Live Stock Verified</strong><span>Ready for same-day dispatch</span></div></div>
          </div>
        </div>
      </section>

      <section class="section">
        <div class="container">
          <div class="section-header">
            <div><h2>Shop by Category</h2><p>Smartwatches, earbuds, AI glasses, and power gadgets.</p></div>
            <a href="#shop" class="section-link">View All</a>
          </div>
          <div class="category-grid">
            ${categories
              .map(
                (c) => `
              <a href="#category/${c.slug}" class="category-card">
                <div class="category-thumb"><img src="${c.image}" alt="${c.name}" style="object-fit:contain;background:#f8fafc;padding:8px;" /></div>
                <span>${c.name}</span>
                <small>${c.tagline}</small>
              </a>`
              )
              .join("")}
          </div>
        </div>
      </section>

      <section class="section" style="padding-top:12px;">
        <div class="container">
          <div class="section-header">
            <div><h2>Best Sellers</h2><p>Top-rated electronics &amp; audio gear across Bangladesh.</p></div>
            <a href="#shop" class="section-link">Shop All</a>
          </div>
          <div class="product-grid">${bestSellers.map(productCardHTML).join("")}</div>
        </div>
      </section>

      <section class="section">
        <div class="container">
          <div class="atelier-banner">
            <div class="atelier-copy">
              <span class="hero-eyebrow">100% Cash on Delivery</span>
              <h2>Order in Seconds, Pay at Your Door</h2>
              <p>No advance card or wallet payment required. Pick your Doom Tech gadget, enter your name, phone, and address, and pay in cash when it arrives.</p>
              <a href="#shop" class="btn btn-gold">Browse Full Catalog</a>
            </div>
            <div class="atelier-visual">
              <img src="assets/images/products/boat-lunar-seek.webp" alt="boAt Lunar Seek Smartwatch" style="object-fit:contain;background:#fff;padding:16px;" />
            </div>
          </div>
        </div>
      </section>

      <section class="section" style="padding-top:12px;">
        <div class="container">
          <div class="section-header">
            <div><h2>AI Glasses &amp; Smart Companions</h2><p>Next-generation wearable audio and AI tech.</p></div>
            <a href="#category/smart-glasses" class="section-link">Explore AI Series</a>
          </div>
          <div class="product-grid">${aiSeries.map(productCardHTML).join("")}</div>
        </div>
      </section>
    `;
    bindCardButtons();
  }

  function renderCatalog(categorySlug = null) {
    const cat = categories.find((c) => c.slug === categorySlug);
    const title = state.searchQuery
      ? `Search: "${state.searchQuery}"`
      : cat
      ? cat.name
      : "All Electronics";
    const subtitle = cat ? cat.tagline : "Complete Doom Tech Electronics Series — ready for Cash on Delivery.";

    let list = products.slice();
    if (categorySlug === "new-arrivals") {
      list = list.filter((p) => p.newArrival);
    } else if (categorySlug && cat) {
      list = list.filter((p) => p.category === categorySlug);
    }
    if (state.searchQuery) {
      const q = state.searchQuery.toLowerCase();
      list = list.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.categoryName.toLowerCase().includes(q) ||
          (p.sku && p.sku.toLowerCase().includes(q)) ||
          p.description.toLowerCase().includes(q)
      );
    }
    if (state.filterMin) list = list.filter((p) => p.price >= Number(state.filterMin));
    if (state.filterMax) list = list.filter((p) => p.price <= Number(state.filterMax));

    if (state.sortBy === "price-asc") list.sort((a, b) => a.price - b.price);
    if (state.sortBy === "price-desc") list.sort((a, b) => b.price - a.price);
    if (state.sortBy === "name-asc") list.sort((a, b) => a.title.localeCompare(b.title));

    root.innerHTML = `
      <div class="page-head">
        <div class="container">
          <div class="breadcrumb"><a href="#home">Home</a> <span>/</span> <span>${title}</span></div>
          <h1>${title}</h1>
          <p style="margin:0;color:var(--muted);">${subtitle}</p>
        </div>
      </div>
      <section class="section" style="padding-top:16px;">
        <div class="container">
          <div class="catalog-toolbar">
            <div style="font-size:13.5px;color:var(--muted);">Showing <strong>${list.length}</strong> ${list.length === 1 ? "item" : "items"}</div>
            <div class="filter-group">
              <input type="number" id="minPriceInput" placeholder="Min ৳" value="${state.filterMin}" style="width:95px;" />
              <input type="number" id="maxPriceInput" placeholder="Max ৳" value="${state.filterMax}" style="width:95px;" />
              <select id="sortSelect" aria-label="Sort products">
                <option value="featured" ${state.sortBy === "featured" ? "selected" : ""}>Sort: Featured</option>
                <option value="price-asc" ${state.sortBy === "price-asc" ? "selected" : ""}>Price: Low to High</option>
                <option value="price-desc" ${state.sortBy === "price-desc" ? "selected" : ""}>Price: High to Low</option>
                <option value="name-asc" ${state.sortBy === "name-asc" ? "selected" : ""}>Name: A–Z</option>
              </select>
              <button type="button" class="btn btn-outline btn-sm" id="resetFilterBtn">Reset</button>
            </div>
          </div>

          ${
            list.length
              ? `<div class="product-grid">${list.map(productCardHTML).join("")}</div>`
              : `<div class="panel-card" style="text-align:center;padding:48px;">
                  <h3>No products match your current filters</h3>
                  <p style="color:var(--muted);">Try clearing your search or price filters to view all Doom Tech electronics.</p>
                  <button type="button" class="btn btn-primary" id="clearEmptyBtn">Show All Products</button>
                 </div>`
          }
        </div>
      </section>`;

    bindCardButtons();
    const apply = () => {
      state.filterMin = document.getElementById("minPriceInput").value;
      state.filterMax = document.getElementById("maxPriceInput").value;
      state.sortBy = document.getElementById("sortSelect").value;
      renderCatalog(categorySlug);
    };
    document.getElementById("minPriceInput")?.addEventListener("change", apply);
    document.getElementById("maxPriceInput")?.addEventListener("change", apply);
    document.getElementById("sortSelect")?.addEventListener("change", apply);
    const reset = () => {
      state.searchQuery = "";
      state.filterMin = "";
      state.filterMax = "";
      state.sortBy = "featured";
      document.getElementById("headerSearchInput").value = "";
      renderCatalog(categorySlug);
    };
    document.getElementById("resetFilterBtn")?.addEventListener("click", reset);
    document.getElementById("clearEmptyBtn")?.addEventListener("click", reset);
  }

  function renderPDP(slug) {
    const p = products.find((item) => item.slug === slug) || products[0];
    let selectedColor = (p.colors && p.colors[0] ? p.colors[0].name : "Standard");
    let qty = 1;

    root.innerHTML = `
      <div class="container">
        <div class="breadcrumb" style="padding-top:22px;">
          <a href="#home">Home</a> <span>/</span>
          <a href="#category/${p.category}">${p.categoryName}</a> <span>/</span>
          <span>${p.title}</span>
        </div>

        <div class="pdp-grid">
          <div class="pdp-gallery">
            <img src="${p.image}" alt="${p.title}" style="object-fit:contain;background:#fff;padding:16px;" />
          </div>

          <div class="pdp-info">
            <span class="product-brand">Doom Tech &bull; ${p.categoryName} ${p.sku ? `&bull; SKU: ${p.sku}` : ""}</span>
            <h1>${p.title}</h1>
            <div class="pdp-price-wrap">
              <span class="pdp-price">${fmt(p.price)}</span>
              ${p.oldPrice > p.price ? `<span class="pdp-old-price">${fmt(p.oldPrice)}</span>` : ""}
              ${p.discountLabel ? `<span class="pdp-save-pill">${p.discountLabel}</span>` : ""}
            </div>
            <p style="color:var(--muted);">${p.description}</p>

            <div class="option-block">
              <div class="option-label"><span>Variant / Color: <strong id="pdpColorName">${selectedColor}</strong></span></div>
              <div class="pill-options" id="pdpColorOptions">
                ${(p.colors || [{ name: "Standard", hex: "#18181B" }])
                  .map(
                    (c, i) => `
                  <button type="button" class="color-chip ${i === 0 ? "active" : ""}" data-color="${c.name}">
                    <span class="swatch-dot" style="background:${c.hex};"></span> ${c.name}
                  </button>`
                  )
                  .join("")}
              </div>
            </div>

            <div class="option-block">
              <div class="option-label">
                <span>Quantity</span>
                <span style="font-size:12.5px;color:${p.stock > 0 ? "var(--success)" : "var(--sale)"};font-weight:600;">
                  ${p.stock > 0 ? `${p.stock} units in stock` : "Currently restocking"}
                </span>
              </div>
              <div class="qty-control">
                <button type="button" id="pdpQtyMinus" aria-label="Decrease quantity">&minus;</button>
                <span id="pdpQtyVal">1</span>
                <button type="button" id="pdpQtyPlus" aria-label="Increase quantity">+</button>
              </div>
            </div>

            <div class="pdp-actions">
              <button type="button" class="btn btn-outline" id="pdpAddBtn">Add to Bag</button>
              <button type="button" class="btn btn-primary" id="pdpOrderBtn">Order Now (COD)</button>
            </div>

            <div class="pdp-details-box">
              <h3>Specifications &amp; Highlights</h3>
              <ul>${(p.highlights || []).map((h) => `<li>${h}</li>`).join("")}</ul>
            </div>
          </div>
        </div>
      </div>`;

    root.querySelectorAll("[data-color]").forEach((btn) =>
      btn.addEventListener("click", () => {
        root.querySelectorAll("[data-color]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        selectedColor = btn.dataset.color;
        document.getElementById("pdpColorName").textContent = selectedColor;
      })
    );
    document.getElementById("pdpQtyMinus").addEventListener("click", () => {
      qty = Math.max(1, qty - 1);
      document.getElementById("pdpQtyVal").textContent = qty;
    });
    document.getElementById("pdpQtyPlus").addEventListener("click", () => {
      qty += 1;
      document.getElementById("pdpQtyVal").textContent = qty;
    });
    document.getElementById("pdpAddBtn").addEventListener("click", () => addToCart(p.id, selectedColor, qty, true));
    document.getElementById("pdpOrderBtn").addEventListener("click", () => {
      addToCart(p.id, selectedColor, qty, false);
      location.hash = "#checkout";
    });
  }

  function renderCartPage() {
    const { subtotal, discount, shipping, total, couponInfo } = getCartTotals("Dhaka");

    root.innerHTML = `
      <div class="page-head"><div class="container"><div class="breadcrumb"><a href="#home">Home</a> <span>/</span> <span>Shopping Bag</span></div><h1>Your Shopping Bag</h1></div></div>
      <div class="container">
        ${
          state.cart.length === 0
            ? `<div class="panel-card" style="text-align:center;margin:40px 0;padding:56px 24px;">
                <h2 style="font-family:var(--font-display);margin-top:0;">Your bag is empty</h2>
                <p style="color:var(--muted);margin-bottom:24px;">Browse our smartwatches, earbuds, AI glasses, and power gadgets.</p>
                <a href="#shop" class="btn btn-primary">Continue Shopping</a>
               </div>`
            : `<div class="two-col-layout">
                <div class="panel-card">
                  ${renderShippingMeter(subtotal)}
                  ${state.cart
                    .map(
                      (item, idx) => `
                    <div class="cart-item-row">
                      <img class="cart-item-thumb" src="${item.image}" alt="${item.title}" />
                      <div>
                        <a href="#product/${item.slug}" style="font-weight:600;font-size:16px;">${item.title}</a>
                        <div style="font-size:13px;color:var(--muted);margin:3px 0 10px;">${item.color} &bull; ${fmt(item.price)} each</div>
                        <div style="display:flex;align-items:center;gap:14px;">
                          <div class="qty-control">
                            <button type="button" data-c-qty="${idx}:-1">&minus;</button>
                            <span>${item.qty}</span>
                            <button type="button" data-c-qty="${idx}:1">+</button>
                          </div>
                          <button type="button" class="remove-btn" data-c-rem="${idx}">Remove</button>
                        </div>
                      </div>
                      <div style="font-weight:600;font-size:16px;">${fmt(item.price * item.qty)}</div>
                    </div>`
                    )
                    .join("")}
                </div>

                <div class="panel-card">
                  <h3 style="font-family:var(--font-display);font-size:22px;margin:0 0 16px;">Order Summary</h3>
                  <form id="couponForm" style="display:flex;gap:8px;margin-bottom:16px;">
                    <input type="text" id="couponInput" placeholder="Coupon (try DOOM10)" value="${state.coupon}" style="flex:1;padding:10px 12px;border:1px solid var(--border-strong);border-radius:var(--radius-sm);" />
                    <button type="submit" class="btn btn-outline btn-sm">Apply</button>
                  </form>
                  ${couponInfo ? `<div style="font-size:12.5px;color:var(--success);margin-bottom:10px;">Applied: <strong>${state.coupon}</strong> (${couponInfo.label})</div>` : ""}
                  <div class="summary-row"><span>Subtotal</span><span>${fmt(subtotal)}</span></div>
                  <div class="summary-row"><span>Discount</span><span>-${fmt(discount)}</span></div>
                  <div class="summary-row"><span>Estimated Shipping (Dhaka)</span><span>${shipping === 0 ? "FREE" : fmt(shipping)}</span></div>
                  <div class="summary-row total"><span>Total (COD)</span><span>${fmt(total)}</span></div>
                  <a href="#checkout" class="btn btn-primary btn-full" style="margin-top:16px;">Proceed to COD Checkout</a>
                </div>
              </div>`
        }
      </div>`;

    root.querySelectorAll("[data-c-qty]").forEach((btn) =>
      btn.addEventListener("click", () => {
        const [i, d] = btn.dataset.cQty.split(":").map(Number);
        updateCartItemQty(i, d);
      })
    );
    root.querySelectorAll("[data-c-rem]").forEach((btn) =>
      btn.addEventListener("click", () => removeCartItem(Number(btn.dataset.cRem)))
    );
    document.getElementById("couponForm")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const code = document.getElementById("couponInput").value.trim().toUpperCase();
      if (!code) {
        state.coupon = "";
        saveCart();
        renderCartPage();
        return;
      }
      if (coupons[code]) {
        state.coupon = code;
        saveCart();
        showToast(`Coupon ${code} applied!`);
        renderCartPage();
      } else {
        showToast("Invalid coupon code. Try DOOM10");
      }
    });
  }

  function renderCheckout() {
    if (state.cart.length === 0) {
      location.hash = "#cart";
      return;
    }
    let selectedCity = "Dhaka";

    const renderSummary = () => {
      const { subtotal, discount, shipping, total } = getCartTotals(selectedCity);
      document.getElementById("checkoutSummaryBox").innerHTML = `
        <h3 style="font-family:var(--font-display);font-size:22px;margin:0 0 14px;">Order Summary</h3>
        ${state.cart
          .map(
            (i) => `
          <div style="display:flex;justify-content:space-between;gap:10px;font-size:13.5px;padding:8px 0;border-bottom:1px solid var(--border);">
            <span>${i.title} (${i.color}) &times; ${i.qty}</span>
            <strong>${fmt(i.price * i.qty)}</strong>
          </div>`
          )
          .join("")}
        <div class="summary-row" style="margin-top:8px;"><span>Subtotal</span><span>${fmt(subtotal)}</span></div>
        <div class="summary-row"><span>Discount</span><span>-${fmt(discount)}</span></div>
        <div class="summary-row"><span>Delivery (${selectedCity})</span><span>${shipping === 0 ? `<strong style='color:var(--success)'>FREE (${fmt(brand.freeShippingThreshold)}+ Order)</strong>` : fmt(shipping)}</span></div>
        <div class="summary-row total"><span>Payable (Cash on Delivery)</span><span>${fmt(total)}</span></div>
      `;
    };

    root.innerHTML = `
      <div class="page-head"><div class="container"><div class="breadcrumb"><a href="#home">Home</a> <span>/</span> <a href="#cart">Bag</a> <span>/</span> <span>COD Checkout</span></div><h1>Cash on Delivery Checkout</h1></div></div>
      <div class="container">
        <div class="two-col-layout">
          <form class="panel-card form-grid" id="checkoutForm">
            <h3 style="font-family:var(--font-display);font-size:22px;margin:0 0 6px;">Delivery Information</h3>
            <div class="form-row-2">
              <div class="field"><label for="coName">Full Name *</label><input id="coName" required placeholder="e.g. Tanvir Ahmed" /></div>
              <div class="field"><label for="coPhone">Mobile Number *</label><input id="coPhone" required placeholder="017XX-XXXXXX" /></div>
            </div>
            <div class="form-row-2">
              <div class="field">
                <label for="coCity">Delivery Zone *</label>
                <select id="coCity">
                  <option value="Dhaka">Inside Dhaka (1–2 Days)</option>
                  <option value="Outside Dhaka">Outside Dhaka (2–4 Days)</option>
                </select>
              </div>
              <div class="field"><label for="coArea">Area / Thana *</label><input id="coArea" required placeholder="e.g. Banani, Mirpur, Uttara" /></div>
            </div>
            <div class="field"><label for="coAddress">Full Street Address *</label><textarea id="coAddress" rows="2" required placeholder="House, Road, Flat / Landmark"></textarea></div>

            <div class="field">
              <label>Payment Method</label>
              <div style="display:flex;align-items:center;gap:10px;padding:12px 14px;border:1.5px solid var(--ink);border-radius:var(--radius-sm);background:var(--bg);">
                <input type="radio" name="payMethod" value="Cash on Delivery" checked readonly />
                <span><strong>Cash on Delivery (COD Only)</strong> — Pay in cash when your parcel arrives</span>
              </div>
            </div>

            <label style="display:flex;align-items:flex-start;gap:10px;font-size:13px;color:var(--muted);cursor:pointer;">
              <input type="checkbox" id="coTerms" required checked style="margin-top:3px;" />
              <span>I agree to Doom Tech's <a href="#terms" style="text-decoration:underline;color:var(--ink);">Terms &amp; Conditions</a> and 7-day replacement policy.</span>
            </label>

            <button type="submit" class="btn btn-primary btn-full">Confirm COD Order</button>
          </form>

          <div class="panel-card" id="checkoutSummaryBox"></div>
        </div>
      </div>`;

    renderSummary();
    document.getElementById("coCity").addEventListener("change", (e) => {
      selectedCity = e.target.value;
      renderSummary();
    });

    document.getElementById("checkoutForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const customer = document.getElementById("coName").value.trim();
      const phone = document.getElementById("coPhone").value.trim();
      const area = document.getElementById("coArea").value.trim();
      const address = document.getElementById("coAddress").value.trim();

      let newOrder = null;
      try {
        const res = await fetch("/api/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            customer,
            phone,
            zone: selectedCity,
            area,
            address,
            paymentMethod: "Cash on Delivery",
            coupon: state.coupon,
            items: state.cart
          })
        });
        if (res.ok) {
          const data = await res.json();
          newOrder = data.order;
        }
      } catch {}

      if (!newOrder) {
        const { total } = getCartTotals(selectedCity);
        const orderId = "DT-2026-" + Math.floor(1000 + Math.random() * 9000);
        newOrder = {
          id: orderId,
          customer,
          phone,
          paymentMethod: "Cash on Delivery",
          date: new Date().toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" }),
          status: "Order Confirmed",
          total,
          city: `${selectedCity} — ${area}`,
          items: state.cart.map((i) => `${i.title} (${i.color}) × ${i.qty}`)
        };
      }
      const orderId = newOrder.id;
      state.orders[orderId] = newOrder;
      localStorage.setItem("dt_orders", JSON.stringify(state.orders));
      state.cart = [];
      state.coupon = "";
      saveCart();

      root.innerHTML = `
        <div class="container">
          <div class="panel-card" style="max-width:640px;margin:48px auto;text-align:center;padding:44px 28px;">
            <span class="hero-eyebrow" style="color:var(--success);">COD Order Placed Successfully</span>
            <h1 style="font-family:var(--font-display);margin:0 0 10px;">Thank You, ${newOrder.customer}</h1>
            <p style="color:var(--muted);">Your Cash on Delivery order <strong>${orderId}</strong> has been confirmed for ${newOrder.city}.</p>
            <div style="background:var(--bg);border:1px solid var(--border);border-radius:var(--radius-sm);padding:16px;text-align:left;margin:22px 0;">
              <div><strong>Invoice ID:</strong> ${orderId}</div>
              <div><strong>Payment:</strong> Cash on Delivery</div>
              <div><strong>Total Payable:</strong> ${fmt(newOrder.total)}</div>
              <div><strong>Items:</strong> ${newOrder.items.join(", ")}</div>
            </div>
            <div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap;">
              <a href="#track-order" class="btn btn-primary">Track This Order</a>
              <a href="#shop" class="btn btn-outline">Continue Shopping</a>
            </div>
          </div>
        </div>`;
    });
  }

  function renderTrackOrder() {
    root.innerHTML = `
      <div class="container">
        <div class="split-card">
          <div class="split-card-dark">
            <span class="hero-eyebrow">Real-Time Parcel Status</span>
            <h2>Track Your Order</h2>
            <p>Enter your Doom Tech Invoice ID (for example, <strong>DT-2026-1001</strong>) or phone number to view live dispatch progress.</p>
          </div>
          <div class="split-card-body">
            <form id="trackForm" class="form-grid">
              <div class="field">
                <label for="trackQuery">Invoice ID or Phone Number</label>
                <input id="trackQuery" required placeholder="e.g. DT-2026-1001" value="DT-2026-1001" />
              </div>
              <button type="submit" class="btn btn-primary">Track Order</button>
            </form>
            <div id="trackResult" style="margin-top:22px;"></div>
          </div>
        </div>
      </div>`;

    const showResult = async (q) => {
      const key = q.trim().toUpperCase();
      let order = null;
      try {
        const res = await fetch(`/api/orders/track?q=${encodeURIComponent(q.trim())}`);
        if (res.ok) {
          const data = await res.json();
          order = data.order;
        }
      } catch {}
      if (!order) {
        order = state.orders[key] || Object.values(state.orders).find((o) => o.phone === q.trim());
      }
      const box = document.getElementById("trackResult");
      if (!order) {
        box.innerHTML = `<div style="padding:14px;background:#FDF2F2;border:1px solid #F2C9C9;border-radius:var(--radius-sm);color:var(--sale);">No order found for "${q}". Try <strong>DT-2026-1001</strong>.</div>`;
        return;
      }
      box.innerHTML = `
        <div style="padding:18px;background:var(--bg);border:1px solid var(--border);border-radius:var(--radius-sm);">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <strong>${order.id}</strong>
            <span style="background:var(--accent-soft);color:var(--accent);padding:3px 10px;border-radius:999px;font-size:12px;font-weight:600;">${order.status}</span>
          </div>
          <div style="font-size:13.5px;color:var(--muted);">Customer: ${order.customer} &bull; ${order.city}</div>
          <div style="font-size:13.5px;margin-top:6px;">Items: ${order.items.join(", ")}</div>
          <div style="font-size:14px;font-weight:600;margin-top:6px;">Total (COD): ${fmt(order.total)}</div>
        </div>`;
    };
    showResult("DT-2026-1001");
    document.getElementById("trackForm").addEventListener("submit", (e) => {
      e.preventDefault();
      showResult(document.getElementById("trackQuery").value);
    });
  }

  function renderAbout() {
    root.innerHTML = `
      <div class="page-head"><div class="container"><div class="breadcrumb"><a href="#home">Home</a> <span>/</span> <span>About Doom Tech</span></div><h1>About Doom Tech</h1></div></div>
      <div class="container" style="padding:40px 0 60px;">
        <div class="atelier-banner">
          <div class="atelier-copy">
            <span class="hero-eyebrow">Dhaka, Bangladesh</span>
            <h2>Authentic Electronics, Zero Hassle</h2>
            <p>Doom Tech brings Khadin-verified smartwatches, boAt audio gear, AI smart glasses, and everyday tech gadgets straight to your doorstep with 100% Cash on Delivery across Bangladesh.</p>
            <a href="#shop" class="btn btn-gold">Explore Electronics</a>
          </div>
          <div class="atelier-visual"><img src="assets/images/products/f8-ai-glass.webp" alt="Doom Tech AI Smart Glasses" style="object-fit:contain;background:#fff;padding:16px;" /></div>
        </div>
      </div>`;
  }

  function renderContact() {
    root.innerHTML = `
      <div class="container">
        <div class="split-card">
          <div class="split-card-dark">
            <span class="hero-eyebrow">Customer Support</span>
            <h2>Get in Touch</h2>
            <p>Questions about specs, warranty, or an existing COD order? Our Dhaka support team responds quickly.</p>
            <div style="display:grid;gap:8px;font-size:14px;color:#E2C275;">
              <span>Phone / WhatsApp: ${brand.phone}</span>
              <span>Email: ${brand.email}</span>
              <span>Office: ${brand.address}</span>
            </div>
          </div>
          <div class="split-card-body">
            <form id="contactForm" class="form-grid">
              <div class="field"><label>Your Name</label><input required placeholder="Full name" /></div>
              <div class="field"><label>Phone or Email</label><input required placeholder="017XX-XXXXXX or email" /></div>
              <div class="field"><label>Topic</label><select><option>Product Specs &amp; Stock</option><option>Order Support / Replacement</option><option>Feedback</option></select></div>
              <div class="field"><label>Message</label><textarea rows="3" required placeholder="How can we help you?"></textarea></div>
              <button type="submit" class="btn btn-primary">Send Message</button>
            </form>
          </div>
        </div>
      </div>`;
    document.getElementById("contactForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const inputs = e.target.querySelectorAll("input, select, textarea");
      try {
        await fetch("/api/messages", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: inputs[0].value,
            contact: inputs[1].value,
            topic: inputs[2].value,
            message: inputs[3].value
          })
        });
      } catch {}
      e.target.reset();
      showToast("Message received! Our Doom Tech team will reply shortly.");
    });
  }

  function renderLogin() {
    root.innerHTML = `
      <div class="container">
        <div class="split-card">
          <div class="split-card-dark">
            <span class="hero-eyebrow">Doom Tech Members</span>
            <h2>Fast COD Checkout</h2>
            <p>Sign in to view your saved gadgets and track your Cash on Delivery orders across Bangladesh.</p>
          </div>
          <div class="split-card-body">
            <h3 style="font-family:var(--font-display);font-size:26px;margin:0 0 18px;">Welcome Back</h3>
            <form id="loginForm" class="form-grid">
              <div class="field"><label>Phone or Email</label><input required placeholder="017XX-XXXXXX" /></div>
              <div class="field"><label>Password</label><input type="password" required placeholder="••••••••" /></div>
              <button type="submit" class="btn btn-primary">Sign In</button>
            </form>
          </div>
        </div>
      </div>`;
    document.getElementById("loginForm").addEventListener("submit", (e) => {
      e.preventDefault();
      showToast("Signed in to Doom Tech");
      location.hash = "#home";
    });
  }

  function renderPolicy(title, bodyText) {
    root.innerHTML = `
      <div class="page-head"><div class="container"><div class="breadcrumb"><a href="#home">Home</a> <span>/</span> <span>${title}</span></div><h1>${title}</h1></div></div>
      <div class="container" style="padding:36px 0 64px;max-width:820px;">
        <div class="panel-card">${bodyText}</div>
      </div>`;
  }

  function renderRoute() {
    const hash = location.hash || "#home";
    window.scrollTo({ top: 0, behavior: "instant" });

    document.querySelectorAll(".category-nav a").forEach((a) => {
      a.classList.toggle("active", a.getAttribute("href") === hash);
    });

    if (hash === "#home" || hash === "") renderHome();
    else if (hash === "#shop") renderCatalog(null);
    else if (hash.startsWith("#category/")) renderCatalog(hash.replace("#category/", ""));
    else if (hash.startsWith("#product/")) renderPDP(hash.replace("#product/", ""));
    else if (hash === "#cart") renderCartPage();
    else if (hash === "#checkout") renderCheckout();
    else if (hash === "#track-order") renderTrackOrder();
    else if (hash === "#about") renderAbout();
    else if (hash === "#contact") renderContact();
    else if (hash === "#login") renderLogin();
    else if (hash === "#return-policy")
      renderPolicy(
        "7-Day Replacement Policy",
        "<p>Doom Tech offers a transparent 7-day replacement policy for any manufacturing defect with original packaging intact.</p><p>Contact us at <strong>+880 1770-848793</strong> or <strong>support@doomtech.com</strong> with your Invoice ID.</p>"
      );
    else if (hash === "#privacy-policy")
      renderPolicy(
        "Privacy Policy",
        "<p>Doom Tech respects your privacy. Customer delivery details and phone numbers are used solely to fulfill Cash on Delivery orders across Bangladesh.</p>"
      );
    else if (hash === "#terms")
      renderPolicy(
        "Terms & Conditions",
        "<p>All Doom Tech orders are fulfilled via Cash on Delivery across all 64 districts of Bangladesh. Orders over ৳1,500 qualify for Free Nationwide Delivery.</p>"
      );
    else renderHome();
  }

  // Global Listeners
  document.getElementById("headerCartBtn").addEventListener("click", openCartDrawer);
  document.getElementById("mobileBottomCartBtn").addEventListener("click", openCartDrawer);
  document.getElementById("closeCartDrawer").addEventListener("click", closeCartDrawer);
  cartBackdrop.addEventListener("click", closeCartDrawer);

  document.getElementById("mobileMenuBtn").addEventListener("click", openMobileDrawer);
  document.getElementById("closeMobileDrawer").addEventListener("click", closeMobileDrawer);
  mobileBackdrop.addEventListener("click", closeMobileDrawer);
  mobileDrawer.querySelectorAll("a").forEach((a) => a.addEventListener("click", closeMobileDrawer));

  document.getElementById("headerSearchForm").addEventListener("submit", (e) => {
    e.preventDefault();
    state.searchQuery = document.getElementById("headerSearchInput").value.trim();
    location.hash = "#shop";
    renderCatalog(null);
  });

  window.addEventListener("hashchange", renderRoute);
  updateCartBadges();

  fetch("/api/store")
    .then((r) => (r.ok ? r.json() : null))
    .then((live) => {
      if (live && Array.isArray(live.products)) {
        brand = live.brand || brand;
        categories = live.categories || categories;
        products = live.products;
        coupons = live.coupons || coupons;
      }
    })
    .catch(() => {})
    .finally(() => renderRoute());
})();
