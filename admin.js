// Doom Tech Admin Console
(function () {
  let token = localStorage.getItem("dt_admin_token") || "";
  let currentTab = "overview";
  let dashboardData = null;
  let orderSearch = "";
  let orderStatusFilter = "ALL";
  let productSearch = "";
  let productCategoryFilter = "ALL";

  const loginView = document.getElementById("adminLoginView");
  const appView = document.getElementById("adminAppView");
  const tabContent = document.getElementById("tabContent");
  const tabTitle = document.getElementById("tabTitle");
  const toastEl = document.getElementById("adminToast");

  const fmt = (n) => "৳ " + Number(n || 0).toLocaleString("en-US");
  const esc = (s) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    setTimeout(() => toastEl.classList.remove("show"), 2500);
  }

  async function api(url, opts = {}) {
    const res = await fetch(url, {
      ...opts,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(opts.headers || {})
      }
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) {
      logout();
      throw new Error("Session expired");
    }
    if (!res.ok) throw new Error(data.error || "Request failed");
    return data;
  }

  function logout() {
    token = "";
    localStorage.removeItem("dt_admin_token");
    loginView.hidden = false;
    appView.hidden = true;
  }

  async function loadDashboard() {
    dashboardData = await api("/api/admin/dashboard");
    const { stats } = dashboardData;
    document.getElementById("navOrdersCount").textContent = stats.ordersCount;
    document.getElementById("navProductsCount").textContent = stats.productsCount;
    document.getElementById("navMsgCount").textContent = stats.openMessages;
    renderTab();
  }

  function renderTab() {
    if (!dashboardData) return;
    const { stats, db } = dashboardData;
    const titles = {
      overview: "Doom Tech Overview",
      orders: "COD Orders Management",
      products: "Electronics Catalog",
      coupons: "Promo Coupons",
      messages: "Customer Inquiries",
      settings: "Store & Shipping Settings"
    };
    tabTitle.textContent = titles[currentTab] || "Overview";

    if (currentTab === "overview") {
      const deliveredRev = db.orders
        .filter((o) => o.status === "Delivered")
        .reduce((s, o) => s + Number(o.total || 0), 0);
      const lowStock = db.products.filter((p) => Number(p.stock ?? 0) <= 3);

      tabContent.innerHTML = `
        <div class="kpi-grid">
          <div class="kpi-card"><div class="kpi-label">Total Revenue</div><div class="kpi-val">${fmt(stats.revenue)}</div></div>
          <div class="kpi-card"><div class="kpi-label">Delivered Revenue</div><div class="kpi-val">${fmt(deliveredRev)}</div></div>
          <div class="kpi-card"><div class="kpi-label">Total / Pending Orders</div><div class="kpi-val">${stats.ordersCount} / ${stats.pendingOrders}</div></div>
          <div class="kpi-card"><div class="kpi-label">Low Stock Alerts</div><div class="kpi-val">${lowStock.length}</div></div>
        </div>
        <div class="panel" style="margin-bottom:20px;">
          <h3 style="margin-bottom:14px;">Recent Orders</h3>
          ${db.orders.length ? ordersTableHTML(db.orders.slice(0, 6)) : `<p style="color:var(--muted);">No orders received yet. When a customer places a COD order on the storefront, it will appear here.</p>`}
        </div>
        ${
          lowStock.length
            ? `<div class="panel">
                <h3 style="margin-bottom:12px;">Low / Out of Stock Products</h3>
                <div style="display:flex;flex-wrap:wrap;gap:8px;">
                  ${lowStock
                    .map(
                      (p) => `<span class="badge ${Number(p.stock) <= 0 ? "badge-out" : "badge-low"}">${esc(p.title)} (${p.stock} left)</span>`
                    )
                    .join("")}
                </div>
              </div>`
            : ""
        }`;
      bindOrderActions();
    } else if (currentTab === "orders") {
      const q = orderSearch.trim().toLowerCase();
      const filteredOrders = db.orders.filter((o) => {
        const matchesStatus = orderStatusFilter === "ALL" || o.status === orderStatusFilter;
        const matchesQuery =
          !q ||
          o.id.toLowerCase().includes(q) ||
          o.customer.toLowerCase().includes(q) ||
          o.phone.toLowerCase().includes(q);
        return matchesStatus && matchesQuery;
      });
      const statuses = ["Order Confirmed", "Processing", "Out for Delivery", "Delivered", "Cancelled"];

      tabContent.innerHTML = `
        <div class="panel">
          <div class="toolbar">
            <div class="toolbar-group">
              <input id="orderSearchInput" class="search-input" placeholder="Search Order ID, name, or phone..." value="${esc(orderSearch)}" />
              <select id="orderStatusSelect" class="filter-select">
                <option value="ALL">All Statuses</option>
                ${statuses.map((s) => `<option value="${s}" ${orderStatusFilter === s ? "selected" : ""}>${s}</option>`).join("")}
              </select>
            </div>
            <span style="color:var(--muted);font-size:13px;">Showing ${filteredOrders.length} of ${db.orders.length} orders</span>
          </div>
          ${filteredOrders.length ? ordersTableHTML(filteredOrders) : `<p style="color:var(--muted);">No matching orders found.</p>`}
        </div>`;

      document.getElementById("orderSearchInput").addEventListener("input", (e) => {
        orderSearch = e.target.value;
        renderTab();
        const el = document.getElementById("orderSearchInput");
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      });
      document.getElementById("orderStatusSelect").addEventListener("change", (e) => {
        orderStatusFilter = e.target.value;
        renderTab();
      });
      bindOrderActions();
    } else if (currentTab === "products") {
      const pq = productSearch.trim().toLowerCase();
      const filteredProducts = db.products.filter((p) => {
        const matchesCat = productCategoryFilter === "ALL" || p.category === productCategoryFilter;
        const matchesQ = !pq || p.title.toLowerCase().includes(pq) || (p.sku || "").toLowerCase().includes(pq);
        return matchesCat && matchesQ;
      });

      tabContent.innerHTML = `
        <div class="panel">
          <div class="toolbar">
            <div class="toolbar-group">
              <input id="productSearchInput" class="search-input" placeholder="Search product title or SKU..." value="${esc(productSearch)}" />
              <select id="productCategorySelect" class="filter-select">
                <option value="ALL">All Categories</option>
                ${db.categories
                  .filter((c) => c.slug !== "new-arrivals")
                  .map((c) => `<option value="${c.slug}" ${productCategoryFilter === c.slug ? "selected" : ""}>${esc(c.name)}</option>`)
                  .join("")}
              </select>
            </div>
            <span style="color:var(--muted);font-size:13px;">${filteredProducts.length} products</span>
          </div>
          <table>
            <thead><tr><th>Image</th><th>Product &amp; SKU</th><th>Category</th><th>Stock</th><th>Price</th><th>Actions</th></tr></thead>
            <tbody>
              ${filteredProducts
                .map((p) => {
                  const stockNum = Number(p.stock ?? 0);
                  const stockBadge =
                    stockNum <= 0
                      ? `<span class="badge badge-out">Out of Stock</span>`
                      : stockNum <= 3
                        ? `<span class="badge badge-low">${stockNum} Low</span>`
                        : `<span class="badge badge-ok">${stockNum} In Stock</span>`;
                  return `
                <tr>
                  <td><img class="thumb" src="${esc(p.image)}" alt="${esc(p.title)}" /></td>
                  <td><strong>${esc(p.title)}</strong><br><small style="color:var(--muted);">${esc(p.sku || "-")}</small></td>
                  <td>${esc(p.categoryName)}</td>
                  <td>${stockBadge}</td>
                  <td>${fmt(p.price)} <small style="color:var(--muted);text-decoration:line-through;">${fmt(p.oldPrice)}</small></td>
                  <td>
                    <button class="btn btn-outline btn-sm" data-edit-prod="${p.id}">Edit</button>
                    <button class="btn btn-danger btn-sm" data-del-prod="${p.id}">Delete</button>
                  </td>
                </tr>`;
                })
                .join("")}
            </tbody>
          </table>
        </div>`;

      document.getElementById("productSearchInput").addEventListener("input", (e) => {
        productSearch = e.target.value;
        renderTab();
        const el = document.getElementById("productSearchInput");
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      });
      document.getElementById("productCategorySelect").addEventListener("change", (e) => {
        productCategoryFilter = e.target.value;
        renderTab();
      });

      tabContent.querySelectorAll("[data-edit-prod]").forEach((btn) =>
        btn.addEventListener("click", () => openProductModal(db.products.find((p) => p.id === btn.dataset.editProd)))
      );
      tabContent.querySelectorAll("[data-del-prod]").forEach((btn) =>
        btn.addEventListener("click", async () => {
          if (!confirm("Delete this product?")) return;
          await api(`/api/admin/products/${btn.dataset.delProd}`, { method: "DELETE" });
          showToast("Product deleted");
          loadDashboard();
        })
      );
    } else if (currentTab === "coupons") {
      tabContent.innerHTML = `
        <div class="panel" style="margin-bottom:20px;">
          <h3 style="margin-bottom:12px;">Create Promo Code</h3>
          <form id="couponCreateForm" class="form-row-2" style="grid-template-columns:1fr 1fr 1fr 1fr auto;align-items:end;">
            <div class="field"><label>Code</label><input id="cCode" required placeholder="EID20" /></div>
            <div class="field"><label>Type</label><select id="cType"><option value="percent">Percent (%)</option><option value="flat">Flat (৳)</option></select></div>
            <div class="field"><label>Value</label><input id="cValue" type="number" required value="15" /></div>
            <div class="field"><label>Label</label><input id="cLabel" value="Seasonal Offer" /></div>
            <button type="submit" class="btn btn-primary">Add</button>
          </form>
        </div>
        <div class="panel">
          <table>
            <thead><tr><th>Code</th><th>Type</th><th>Value</th><th>Label</th><th>Action</th></tr></thead>
            <tbody>
              ${Object.entries(db.coupons)
                .map(
                  ([code, c]) => `
                <tr>
                  <td><strong>${code}</strong></td>
                  <td>${c.type}</td>
                  <td>${c.type === "percent" ? c.value + "%" : fmt(c.value)}</td>
                  <td>${c.label}</td>
                  <td><button class="btn btn-danger btn-sm" data-del-coupon="${code}">Delete</button></td>
                </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>`;
      document.getElementById("couponCreateForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        await api("/api/admin/coupons", {
          method: "POST",
          body: JSON.stringify({
            code: document.getElementById("cCode").value,
            type: document.getElementById("cType").value,
            value: document.getElementById("cValue").value,
            label: document.getElementById("cLabel").value
          })
        });
        showToast("Coupon saved");
        loadDashboard();
      });
      tabContent.querySelectorAll("[data-del-coupon]").forEach((b) =>
        b.addEventListener("click", async () => {
          await api(`/api/admin/coupons/${encodeURIComponent(b.dataset.delCoupon)}`, { method: "DELETE" });
          showToast("Coupon removed");
          loadDashboard();
        })
      );
    } else if (currentTab === "messages") {
      tabContent.innerHTML = `
        <div class="panel">
          ${
            db.messages.length === 0
              ? `<p style="color:var(--muted);">No customer inquiries yet.</p>`
              : `<table>
                  <thead><tr><th>Date</th><th>Name</th><th>Contact</th><th>Topic</th><th>Message</th><th>Status</th></tr></thead>
                  <tbody>
                    ${db.messages
                      .map(
                        (m) => `
                      <tr>
                        <td>${m.date}</td>
                        <td><strong>${m.name}</strong></td>
                        <td>${m.contact}</td>
                        <td>${m.topic}</td>
                        <td>${m.message}</td>
                        <td>${m.status === "Open" ? `<button class="btn btn-outline btn-sm" data-resolve="${m.id}">Mark Resolved</button>` : "Resolved"}</td>
                      </tr>`
                      )
                      .join("")}
                  </tbody>
                </table>`
          }
        </div>`;
      tabContent.querySelectorAll("[data-resolve]").forEach((b) =>
        b.addEventListener("click", async () => {
          await api(`/api/admin/messages/${b.dataset.resolve}`, { method: "PATCH" });
          showToast("Marked resolved");
          loadDashboard();
        })
      );
    } else if (currentTab === "settings") {
      const b = db.brand;
      const adminEmail = db.admin?.email || "";
      tabContent.innerHTML = `
        <div class="settings-grid">
          <div class="panel">
            <h3 style="margin-bottom:14px;">Store &amp; Shipping Settings</h3>
            <form id="settingsForm" class="form-stack">
              <div class="form-row-2">
                <div class="field"><label>Support Phone</label><input id="sPhone" value="${esc(b.phone)}" /></div>
                <div class="field"><label>Support Email</label><input id="sEmail" value="${esc(b.email)}" /></div>
              </div>
              <div class="field"><label>Studio Address</label><input id="sAddress" value="${esc(b.address)}" /></div>
              <div class="form-row-2">
                <div class="field"><label>Free Shipping Threshold (৳)</label><input id="sThreshold" type="number" value="${b.freeShippingThreshold}" /></div>
                <div class="field"><label>Inside Dhaka Fee (৳)</label><input id="sDhaka" type="number" value="${b.dhakaShipping}" /></div>
              </div>
              <div class="field"><label>Outside Dhaka Fee (৳)</label><input id="sOutside" type="number" value="${b.outsideShipping}" /></div>
              <button type="submit" class="btn btn-primary">Save Store Settings</button>
            </form>
          </div>
          <div class="panel">
            <h3 style="margin-bottom:14px;">Admin Login Credentials</h3>
            <form id="accountForm" class="form-stack">
              <div class="field"><label>Admin Email</label><input id="accEmail" type="email" required value="${esc(adminEmail)}" /></div>
              <div class="field"><label>New Password (leave blank to keep current)</label><input id="accPassword" type="password" placeholder="Min 6 characters" autocomplete="new-password" /></div>
              <button type="submit" class="btn btn-primary">Update Admin Credentials</button>
            </form>
          </div>
        </div>`;
      document.getElementById("settingsForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        await api("/api/admin/settings", {
          method: "PUT",
          body: JSON.stringify({
            phone: document.getElementById("sPhone").value,
            email: document.getElementById("sEmail").value,
            address: document.getElementById("sAddress").value,
            freeShippingThreshold: document.getElementById("sThreshold").value,
            dhakaShipping: document.getElementById("sDhaka").value,
            outsideShipping: document.getElementById("sOutside").value
          })
        });
        showToast("Store settings updated");
        loadDashboard();
      });
      document.getElementById("accountForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
          const res = await api("/api/admin/account", {
            method: "PUT",
            body: JSON.stringify({
              email: document.getElementById("accEmail").value.trim(),
              password: document.getElementById("accPassword").value
            })
          });
          if (res.token) {
            token = res.token;
            localStorage.setItem("dt_admin_token", token);
          }
          document.getElementById("accPassword").value = "";
          showToast("Admin credentials updated");
          loadDashboard();
        } catch (err) {
          showToast(err.message);
        }
      });
    }
  }

  function ordersTableHTML(orders) {
    const statuses = ["Order Confirmed", "Processing", "Out for Delivery", "Delivered", "Cancelled"];
    return `
      <table>
        <thead><tr><th>Invoice</th><th>Customer &amp; Phone</th><th>Delivery Address</th><th>Items</th><th>Total (COD)</th><th>Status &amp; Actions</th></tr></thead>
        <tbody>
          ${orders
            .map(
              (o) => `
            <tr>
              <td><strong>${esc(o.id)}</strong><br><small style="color:var(--muted);">${esc(o.date)}</small></td>
              <td><strong>${esc(o.customer)}</strong><br><small style="color:var(--muted);">${esc(o.phone)}</small></td>
              <td>${esc(o.city)}${o.address ? `<br><small style="color:var(--muted);">${esc(o.address)}</small>` : ""}</td>
              <td>${(o.items || []).map(esc).join("<br>")}</td>
              <td><strong>${fmt(o.total)}</strong><br><small style="color:var(--muted);">${esc(o.paymentMethod || "Cash on Delivery")}</small></td>
              <td>
                <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
                  <select class="status-select" data-order-status="${esc(o.id)}">
                    ${statuses.map((s) => `<option ${o.status === s ? "selected" : ""}>${s}</option>`).join("")}
                  </select>
                  <button class="btn btn-outline btn-sm" data-view-order="${esc(o.id)}">Invoice</button>
                  <button class="btn btn-danger btn-sm" data-del-order="${esc(o.id)}">Del</button>
                </div>
              </td>
            </tr>`
            )
            .join("")}
        </tbody>
      </table>`;
  }

  const orderModal = document.getElementById("orderModal");
  document.getElementById("closeOrderModal").addEventListener("click", () => (orderModal.hidden = true));

  function openOrderInvoice(order) {
    if (!order) return;
    document.getElementById("orderModalTitle").textContent = `Invoice ${order.id}`;
    document.getElementById("orderModalBody").innerHTML = `
      <div class="invoice-box">
        <div class="invoice-row"><strong>Order ID:</strong><span>${esc(order.id)}</span></div>
        <div class="invoice-row"><strong>Date:</strong><span>${esc(order.date)}</span></div>
        <div class="invoice-row"><strong>Status:</strong><span>${esc(order.status)}</span></div>
        <div class="invoice-row"><strong>Customer:</strong><span>${esc(order.customer)}</span></div>
        <div class="invoice-row"><strong>Phone:</strong><span>${esc(order.phone)}</span></div>
        <div class="invoice-row"><strong>Location:</strong><span>${esc(order.city)}</span></div>
        <div class="invoice-row"><strong>Address:</strong><span>${esc(order.address || "-")}</span></div>
        <hr style="border:none;border-top:1px solid var(--border);margin:4px 0;">
        <div><strong>Items:</strong><ul style="margin:6px 0 0 18px;padding:0;">${(order.items || []).map((i) => `<li>${esc(i)}</li>`).join("")}</ul></div>
        <hr style="border:none;border-top:1px solid var(--border);margin:4px 0;">
        <div class="invoice-row" style="font-size:16px;"><strong>COD Total:</strong><strong>${fmt(order.total)}</strong></div>
      </div>
      <button type="button" class="btn btn-primary btn-full" onclick="window.print()">Print Invoice</button>`;
    orderModal.hidden = false;
  }

  function bindOrderActions() {
    tabContent.querySelectorAll("[data-order-status]").forEach((sel) =>
      sel.addEventListener("change", async () => {
        await api(`/api/admin/orders/${sel.dataset.orderStatus}`, {
          method: "PATCH",
          body: JSON.stringify({ status: sel.value })
        });
        showToast(`Order ${sel.dataset.orderStatus} updated to ${sel.value}`);
        loadDashboard();
      })
    );
    tabContent.querySelectorAll("[data-view-order]").forEach((btn) =>
      btn.addEventListener("click", () => {
        const order = dashboardData.db.orders.find((o) => o.id === btn.dataset.viewOrder);
        openOrderInvoice(order);
      })
    );
    tabContent.querySelectorAll("[data-del-order]").forEach((btn) =>
      btn.addEventListener("click", async () => {
        if (!confirm(`Delete order ${btn.dataset.delOrder}?`)) return;
        await api(`/api/admin/orders/${btn.dataset.delOrder}`, { method: "DELETE" });
        showToast("Order deleted");
        loadDashboard();
      })
    );
  }

  // Product Modal & Device Image Upload
  const productModal = document.getElementById("productModal");
  const prodImageSelect = document.getElementById("prodImage");
  const prodImageUrl = document.getElementById("prodImageUrl");
  const prodImagePreview = document.getElementById("prodImagePreview");
  const prodImageFile = document.getElementById("prodImageFile");
  const prodUploadStatus = document.getElementById("prodUploadStatus");

  function setProductImage(src) {
    const val = src || "assets/images/products/boat-lunar-seek.webp";
    prodImageUrl.value = val;
    prodImagePreview.src = val;
    const hasOption = Array.from(prodImageSelect.options).some((o) => o.value === val);
    prodImageSelect.value = hasOption ? val : "";
  }

  prodImageSelect.addEventListener("change", () => {
    if (prodImageSelect.value) setProductImage(prodImageSelect.value);
  });
  prodImageUrl.addEventListener("input", () => {
    if (prodImageUrl.value.trim()) prodImagePreview.src = prodImageUrl.value.trim();
  });

  prodImageFile.addEventListener("change", async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      prodUploadStatus.textContent = "File too large (max 5MB)";
      return;
    }
    prodUploadStatus.textContent = "Uploading image...";
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await api("/api/admin/upload", {
          method: "POST",
          body: JSON.stringify({ filename: file.name, dataUrl: reader.result })
        });
        setProductImage(res.url);
        prodUploadStatus.textContent = `Uploaded: ${file.name}`;
        showToast("Image uploaded from device");
      } catch (err) {
        prodUploadStatus.textContent = err.message || "Upload failed";
      }
    };
    reader.readAsDataURL(file);
  });

  function openProductModal(prod = null) {
    document.getElementById("productModalTitle").textContent = prod ? "Edit Product" : "Add New Product";
    document.getElementById("prodId").value = prod ? prod.id : "";
    document.getElementById("prodTitle").value = prod ? prod.title : "";
    document.getElementById("prodSku").value = prod ? prod.sku || "" : "";
    document.getElementById("prodStock").value = prod ? prod.stock ?? 10 : 10;
    document.getElementById("prodCategory").value = prod ? prod.category : "smartwatches";
    document.getElementById("prodTag").value = prod ? prod.tag || "" : "New Arrival";
    document.getElementById("prodPrice").value = prod ? prod.price : 1799;
    document.getElementById("prodOldPrice").value = prod ? prod.oldPrice : 2499;
    document.getElementById("prodBestSeller").checked = prod ? Boolean(prod.bestSeller) : false;
    document.getElementById("prodNewArrival").checked = prod ? Boolean(prod.newArrival) : true;
    document.getElementById("prodDesc").value = prod ? prod.description : "";
    prodImageFile.value = "";
    prodUploadStatus.textContent = "PNG, JPG, WEBP up to 5MB";
    setProductImage(prod ? prod.image : "assets/images/products/boat-lunar-seek.webp");
    productModal.hidden = false;
  }

  document.getElementById("openAddProductBtn").addEventListener("click", () => openProductModal(null));
  document.getElementById("closeProductModal").addEventListener("click", () => (productModal.hidden = true));
  document.getElementById("productForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = document.getElementById("prodId").value;
    const payload = {
      title: document.getElementById("prodTitle").value,
      sku: document.getElementById("prodSku").value,
      stock: Number(document.getElementById("prodStock").value),
      category: document.getElementById("prodCategory").value,
      tag: document.getElementById("prodTag").value,
      price: Number(document.getElementById("prodPrice").value),
      oldPrice: Number(document.getElementById("prodOldPrice").value),
      bestSeller: document.getElementById("prodBestSeller").checked,
      newArrival: document.getElementById("prodNewArrival").checked,
      image: prodImageUrl.value.trim() || "assets/images/products/boat-lunar-seek.webp",
      description: document.getElementById("prodDesc").value
    };
    if (id) {
      await api(`/api/admin/products/${id}`, { method: "PUT", body: JSON.stringify(payload) });
      showToast("Product updated");
    } else {
      await api("/api/admin/products", { method: "POST", body: JSON.stringify(payload) });
      showToast("Product created");
    }
    productModal.hidden = true;
    loadDashboard();
  });

  // Navigation & Auth
  document.querySelectorAll(".nav-item").forEach((btn) =>
    btn.addEventListener("click", () => {
      document.querySelectorAll(".nav-item").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      currentTab = btn.dataset.tab;
      renderTab();
    })
  );

  let isSetupMode = false;

  async function checkAdminStatus() {
    try {
      const res = await fetch("/api/admin/status");
      const data = await res.json();
      isSetupMode = !data.configured;
    } catch {
      isSetupMode = false;
    }
    const eyebrow = document.getElementById("authEyebrow");
    const subtitle = document.getElementById("authSubtitle");
    const confirmField = document.getElementById("confirmPasswordField");
    const confirmInput = document.getElementById("loginConfirmPassword");
    const submitBtn = document.getElementById("authSubmitBtn");

    if (isSetupMode) {
      eyebrow.textContent = "First-Time Admin Setup";
      subtitle.textContent = "Set your new admin email and password. Once saved, you will use these credentials to sign in.";
      confirmField.hidden = false;
      confirmInput.required = true;
      submitBtn.textContent = "Save Admin Credentials & Sign In";
    } else {
      eyebrow.textContent = "Electronics Backoffice";
      subtitle.textContent = "Sign in with your saved admin email and password.";
      confirmField.hidden = true;
      confirmInput.required = false;
      submitBtn.textContent = "Sign In to Admin";
    }
  }

  document.getElementById("adminLoginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const errEl = document.getElementById("loginError");
    errEl.hidden = true;
    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;

    try {
      if (isSetupMode) {
        const confirmPw = document.getElementById("loginConfirmPassword").value;
        if (password.length < 6) throw new Error("Password must be at least 6 characters.");
        if (password !== confirmPw) throw new Error("Passwords do not match.");
      }

      const endpoint = isSetupMode ? "/api/admin/setup" : "/api/admin/login";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Authentication failed");
      token = data.token;
      localStorage.setItem("dt_admin_token", token);
      isSetupMode = false;
      document.getElementById("adminLoginForm").reset();
      loginView.hidden = true;
      appView.hidden = false;
      loadDashboard();
    } catch (err) {
      errEl.textContent = err.message;
      errEl.hidden = false;
    }
  });

  document.getElementById("adminLogoutBtn").addEventListener("click", () => {
    logout();
    checkAdminStatus();
  });

  if (token) {
    loginView.hidden = true;
    appView.hidden = false;
    loadDashboard().catch(() => {
      logout();
      checkAdminStatus();
    });
  } else {
    checkAdminStatus();
  }
})();
