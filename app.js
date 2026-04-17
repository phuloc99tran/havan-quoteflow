const STORAGE_KEYS = {
  draft: "havan-quotation-draft",
  customers: "havan-customer-library",
  staff: "havan-staff-session",
};

const API_BASE = "/api";

const DEFAULT_STATE = {
  customer: {
    name: "",
    email: "",
    phone: "",
    address: "",
  },
  invoice: {
    number: `HAVAN-QT-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}`,
    date: new Date().toISOString().slice(0, 10),
  },
  payment: {
    notes: "Báo giá có hiệu lực trong 07 ngày. Thanh toán 50% khi bắt đầu, 50% còn lại khi bàn giao.",
  },
  summary: {
    subtotal: 0,
    taxRate: 0,
    discount: 0,
  },
  items: [
    {
      description: "Thiết kế concept truyền thông",
      detail: "Key visual, tone & mood, hướng dẫn ứng dụng cơ bản.",
      qty: 1,
      price: 5000000,
    },
  ],
};

const els = {
  staffPhone: document.querySelector("#staffPhone"),
  unlockManualBtn: document.querySelector("#unlockManualBtn"),
  lockManualBtn: document.querySelector("#lockManualBtn"),
  accessStatus: document.querySelector("#accessStatus"),
  n8nPayload: document.querySelector("#n8nPayload"),
  applyPayloadBtn: document.querySelector("#applyPayloadBtn"),
  samplePayloadBtn: document.querySelector("#samplePayloadBtn"),
  customerLibrary: document.querySelector("#customerLibrary"),
  saveCustomerBtn: document.querySelector("#saveCustomerBtn"),
  loadCustomerBtn: document.querySelector("#loadCustomerBtn"),
  generateLinkBtn: document.querySelector("#generateLinkBtn"),
  printPdfBtn: document.querySelector("#printPdfBtn"),
  shareLink: document.querySelector("#shareLink"),
  copyLinkBtn: document.querySelector("#copyLinkBtn"),
  saveStatus: document.querySelector("#saveStatus"),
  customerName: document.querySelector("#customerName"),
  quoteNumber: document.querySelector("#quoteNumber"),
  quoteDate: document.querySelector("#quoteDate"),
  grandTotalText: document.querySelector("#grandTotalText"),
  customerEmail: document.querySelector("#customerEmail"),
  customerPhone: document.querySelector("#customerPhone"),
  customerAddress: document.querySelector("#customerAddress"),
  itemsContainer: document.querySelector("#itemsContainer"),
  addItemBtn: document.querySelector("#addItemBtn"),
  paymentNotes: document.querySelector("#paymentNotes"),
  subTotal: document.querySelector("#subTotal"),
  taxRate: document.querySelector("#taxRate"),
  taxAmountText: document.querySelector("#taxAmountText"),
  discount: document.querySelector("#discount"),
  grandTotalFooter: document.querySelector("#grandTotalFooter"),
  itemRowTemplate: document.querySelector("#itemRowTemplate"),
};

let appState = loadDraft();
let manualAccess = loadStaffSession();
let customerLibrary = loadCustomersFromStorage();
let apiAvailable = false;
let currentQuoteId = null;

function loadDraft() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.draft);
    return raw ? mergeState(DEFAULT_STATE, JSON.parse(raw)) : structuredClone(DEFAULT_STATE);
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

function loadCustomersFromStorage() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.customers) || "[]");
  } catch {
    return [];
  }
}

function persistCustomersToStorage(customers) {
  customerLibrary = customers;
  localStorage.setItem(STORAGE_KEYS.customers, JSON.stringify(customers));
}

function loadStaffSession() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.staff) || "null");
  } catch {
    return null;
  }
}

function mergeState(base, incoming) {
  return {
    ...base,
    ...incoming,
    customer: { ...base.customer, ...(incoming.customer || {}) },
    invoice: { ...base.invoice, ...(incoming.invoice || {}) },
    payment: { ...base.payment, ...(incoming.payment || {}) },
    summary: { ...base.summary, ...(incoming.summary || {}) },
    items: Array.isArray(incoming.items) && incoming.items.length ? incoming.items : base.items,
  };
}

function formatCurrency(value) {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}

function normalizePhone(phone) {
  return String(phone || "").replace(/\D/g, "");
}

function setSaveStatus(message, tone = "default") {
  els.saveStatus.textContent = message;
  els.saveStatus.style.background =
    tone === "ok" ? "rgba(34, 122, 89, 0.1)" : "rgba(0, 78, 122, 0.12)";
  els.saveStatus.style.color = tone === "ok" ? "#227a59" : "#004e7a";
}

function updateManualMode() {
  document.body.classList.toggle("manual-locked", !manualAccess?.allowed);
  if (manualAccess?.allowed) {
    const label = manualAccess.name ? `${manualAccess.name} (${manualAccess.phone})` : manualAccess.phone;
    els.accessStatus.textContent = `Đã mở quyền nhập cho ${label}.`;
    els.accessStatus.style.color = "#a9ffd9";
  } else {
    els.accessStatus.textContent = "Chưa xác thực. Form đang ở chế độ chỉ xem.";
    els.accessStatus.style.color = "#ffd9d1";
  }
}

function persistDraft(statusMessage = "Đã lưu bản nháp cục bộ") {
  localStorage.setItem(STORAGE_KEYS.draft, JSON.stringify(appState));
  setSaveStatus(statusMessage, "ok");
}

function computeTotals() {
  const calculatedSubtotal = appState.items.reduce(
    (sum, item) => sum + (Number(item.qty) || 0) * (Number(item.price) || 0),
    0,
  );

  appState.summary.subtotal = calculatedSubtotal;
  const taxAmount = calculatedSubtotal * ((Number(appState.summary.taxRate) || 0) / 100);
  const total = calculatedSubtotal + taxAmount - (Number(appState.summary.discount) || 0);

  els.subTotal.value = String(calculatedSubtotal);
  els.taxAmountText.textContent = formatCurrency(taxAmount);
  els.grandTotalText.textContent = formatCurrency(total);
  els.grandTotalFooter.textContent = formatCurrency(total);
}

function bindHeaderFields() {
  els.customerName.value = appState.customer.name;
  els.customerEmail.value = appState.customer.email;
  els.customerPhone.value = appState.customer.phone;
  els.customerAddress.value = appState.customer.address;
  els.quoteNumber.value = appState.invoice.number;
  els.quoteDate.value = appState.invoice.date;
  els.paymentNotes.value = appState.payment.notes;
  els.taxRate.value = appState.summary.taxRate;
  els.discount.value = appState.summary.discount;
}

function createItemRow(item, index) {
  const fragment = els.itemRowTemplate.content.cloneNode(true);
  const title = fragment.querySelector(".item-title");
  const detail = fragment.querySelector(".item-detail");
  const qty = fragment.querySelector(".item-qty");
  const price = fragment.querySelector(".item-price");
  const amount = fragment.querySelector(".item-amount");
  const deleteBtn = fragment.querySelector(".delete-item-btn");
  fragment.querySelector(".item-index").textContent = String(index + 1);

  title.value = item.description || "";
  detail.value = item.detail || "";
  qty.value = item.qty ?? 1;
  price.value = item.price ?? 0;
  amount.textContent = formatCurrency((item.qty || 0) * (item.price || 0));

  title.addEventListener("input", (event) => {
    appState.items[index].description = event.target.value;
    persistDraft();
  });

  detail.addEventListener("input", (event) => {
    appState.items[index].detail = event.target.value;
    persistDraft();
  });

  qty.addEventListener("input", (event) => {
    appState.items[index].qty = Number(event.target.value) || 0;
    renderItems();
    persistDraft();
  });

  price.addEventListener("input", (event) => {
    appState.items[index].price = Number(event.target.value) || 0;
    renderItems();
    persistDraft();
  });

  deleteBtn.addEventListener("click", () => {
    appState.items.splice(index, 1);
    if (!appState.items.length) {
      appState.items.push({ description: "", detail: "", qty: 1, price: 0 });
    }
    renderItems();
    persistDraft();
  });

  return fragment;
}

function renderItems() {
  els.itemsContainer.innerHTML = "";
  appState.items.forEach((item, index) => {
    els.itemsContainer.appendChild(createItemRow(item, index));
  });
  computeTotals();
}

function populateCustomerLibrary() {
  els.customerLibrary.innerHTML = "";

  const defaultOption = document.createElement("option");
  defaultOption.value = "";
  defaultOption.textContent = customerLibrary.length
    ? "Chọn khách hàng đã lưu"
    : "Chưa có dữ liệu lưu";
  els.customerLibrary.appendChild(defaultOption);

  customerLibrary.forEach((customer, index) => {
    const option = document.createElement("option");
    option.value = String(index);
    option.textContent = `${customer.name || "Khách chưa đặt tên"} · ${customer.phone || "Không có SĐT"}`;
    els.customerLibrary.appendChild(option);
  });
}

function syncInputHandlers() {
  const bindings = [
    ["customerName", ["customer", "name"]],
    ["customerEmail", ["customer", "email"]],
    ["customerPhone", ["customer", "phone"]],
    ["customerAddress", ["customer", "address"]],
    ["quoteNumber", ["invoice", "number"]],
    ["quoteDate", ["invoice", "date"]],
    ["paymentNotes", ["payment", "notes"]],
    ["taxRate", ["summary", "taxRate"]],
    ["discount", ["summary", "discount"]],
  ];

  bindings.forEach(([key, path]) => {
    els[key].addEventListener("input", (event) => {
      appState[path[0]][path[1]] =
        key === "taxRate" || key === "discount"
          ? Number(event.target.value) || 0
          : event.target.value;
      computeTotals();
      persistDraft();
    });
  });
}

async function apiRequest(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(manualAccess?.token ? { "X-Staff-Token": manualAccess.token } : {}),
      ...(options.headers || {}),
    },
    ...options,
  });

  if (!response.ok) {
    let errorMessage = `API error ${response.status}`;
    try {
      const payload = await response.json();
      errorMessage = payload.error || errorMessage;
    } catch {
      // Ignore JSON parse errors on failed responses.
    }
    throw new Error(errorMessage);
  }

  if (response.status === 204) {
    return null;
  }

  return response.json();
}

async function detectApi() {
  if (window.location.protocol === "file:") {
    return false;
  }

  try {
    await apiRequest("/health");
    return true;
  } catch {
    return false;
  }
}

async function hydrateCustomers() {
  if (!apiAvailable) {
    populateCustomerLibrary();
    return;
  }

  try {
    const payload = await apiRequest("/customers");
    persistCustomersToStorage(payload.customers || []);
    populateCustomerLibrary();
    setSaveStatus("Đã đồng bộ khách hàng từ backend", "ok");
  } catch {
    populateCustomerLibrary();
    setSaveStatus("Không đọc được khách hàng từ backend, đang dùng dữ liệu cục bộ", "warn");
  }
}

async function saveCustomer() {
  const customer = { ...appState.customer };
  if (!customer.name) {
    setSaveStatus("Cần nhập tên khách hàng trước khi lưu", "warn");
    return;
  }

  try {
    if (apiAvailable) {
      const payload = await apiRequest("/customers", {
        method: "POST",
        body: JSON.stringify(customer),
      });
      persistCustomersToStorage(payload.customers || []);
    } else {
      const customers = loadCustomersFromStorage();
      const existingIndex = customers.findIndex(
        (entry) =>
          normalizePhone(entry.phone) &&
          normalizePhone(entry.phone) === normalizePhone(customer.phone),
      );

      if (existingIndex >= 0) {
        customers[existingIndex] = customer;
      } else {
        customers.push(customer);
      }
      persistCustomersToStorage(customers);
    }

    populateCustomerLibrary();
    setSaveStatus(
      apiAvailable ? "Đã lưu hồ sơ khách hàng vào backend" : "Đã lưu hồ sơ khách hàng cục bộ",
      "ok",
    );
  } catch (error) {
    setSaveStatus(error.message || "Không lưu được khách hàng", "warn");
  }
}

function loadCustomerFromLibrary() {
  const index = Number(els.customerLibrary.value);
  if (Number.isNaN(index)) return;
  const selected = customerLibrary[index];
  if (!selected) return;
  appState.customer = { ...appState.customer, ...selected };
  bindHeaderFields();
  persistDraft();
}

async function validateStaffPhone() {
  const phone = normalizePhone(els.staffPhone.value);
  if (!phone) {
    setSaveStatus("Hãy nhập số điện thoại nhân sự", "warn");
    return;
  }

  if (!apiAvailable) {
    setSaveStatus("Cần chạy backend để xác thực số điện thoại", "warn");
    return;
  }

  try {
    const payload = await apiRequest("/auth/verify-phone", {
      method: "POST",
      body: JSON.stringify({ phone }),
      headers: {},
    });

    manualAccess = {
      ...payload.session,
      verifiedAt: new Date().toISOString(),
    };
    localStorage.setItem(STORAGE_KEYS.staff, JSON.stringify(manualAccess));
    updateManualMode();
    setSaveStatus("Đã xác thực số điện thoại nội bộ", "ok");
  } catch (error) {
    manualAccess = null;
    localStorage.removeItem(STORAGE_KEYS.staff);
    updateManualMode();
    setSaveStatus(error.message || "Số điện thoại này không có quyền nhập tay", "warn");
  }
}

function mapPayloadToState(payload) {
  const nextState = structuredClone(appState);

  if (payload.customer) {
    nextState.customer = {
      ...nextState.customer,
      name: payload.customer.name || payload.customer.companyName || nextState.customer.name,
      email: payload.customer.email || nextState.customer.email,
      phone: payload.customer.phone || payload.customer.mobile || nextState.customer.phone,
      address: payload.customer.address || nextState.customer.address,
    };
  }

  if (payload.invoice) {
    nextState.invoice = {
      ...nextState.invoice,
      number: payload.invoice.number || payload.invoice.quoteNumber || nextState.invoice.number,
      date: payload.invoice.date || nextState.invoice.date,
    };
  }

  if (payload.payment) {
    nextState.payment = {
      ...nextState.payment,
      notes: payload.payment.notes || nextState.payment.notes,
    };
  }

  if (payload.summary) {
    nextState.summary = {
      ...nextState.summary,
      taxRate: Number(payload.summary.taxRate ?? nextState.summary.taxRate) || 0,
      discount: Number(payload.summary.discount ?? nextState.summary.discount) || 0,
    };
  }

  if (Array.isArray(payload.items) && payload.items.length) {
    nextState.items = payload.items.map((item) => ({
      description: item.description || item.name || "",
      detail: item.detail || item.note || "",
      qty: Number(item.qty || item.quantity || 0),
      price: Number(item.price || item.unitPrice || 0),
    }));
  }

  return nextState;
}

function applyPayload(rawPayload) {
  try {
    const payload = JSON.parse(rawPayload);
    appState = mapPayloadToState(payload);
    bindHeaderFields();
    renderItems();
    persistDraft();
    setSaveStatus("Đã nạp payload từ n8n", "ok");
  } catch {
    setSaveStatus("Payload JSON không hợp lệ", "warn");
  }
}

async function saveQuoteToBackend() {
  const payload = await apiRequest("/quotes", {
    method: "POST",
    body: JSON.stringify({
      id: currentQuoteId,
      quote: appState,
    }),
  });

  currentQuoteId = payload.quote.id;
  return payload.quote;
}

async function generateShareLink() {
  try {
    if (!apiAvailable) {
      setSaveStatus("Hãy chạy app qua backend server để tạo link lưu trữ ổn định", "warn");
      const fallbackUrl = new URL(window.location.href);
      fallbackUrl.searchParams.set("quote", encodeURIComponent(btoa(JSON.stringify(appState))));
      els.shareLink.value = fallbackUrl.toString();
      return;
    }

    const savedQuote = await saveQuoteToBackend();
    const url = new URL(window.location.href);
    url.searchParams.delete("quote");
    url.searchParams.set("quoteId", savedQuote.id);
    els.shareLink.value = url.toString();
    persistDraft("Đã lưu báo giá vào backend");
  } catch (error) {
    setSaveStatus(error.message || "Không tạo được link chia sẻ", "warn");
  }
}

function decodeLegacyShareParam(value) {
  try {
    return JSON.parse(atob(decodeURIComponent(value)));
  } catch {
    return null;
  }
}

async function loadFromShareLink() {
  const params = new URLSearchParams(window.location.search);
  const quoteId = params.get("quoteId");
  const legacyQuote = params.get("quote");

  if (quoteId && apiAvailable) {
    try {
      const payload = await apiRequest(`/quotes/${quoteId}`);
      currentQuoteId = payload.quote.id;
      appState = mergeState(DEFAULT_STATE, payload.quote.data || {});
      bindHeaderFields();
      renderItems();
      persistDraft("Đã tải báo giá từ backend");
      return;
    } catch (error) {
      setSaveStatus(error.message || "Không đọc được báo giá từ backend", "warn");
    }
  }

  if (!legacyQuote) return;
  const parsed = decodeLegacyShareParam(legacyQuote);
  if (!parsed) {
    setSaveStatus("Không đọc được dữ liệu từ link chia sẻ", "warn");
    return;
  }

  appState = mergeState(DEFAULT_STATE, parsed);
  bindHeaderFields();
  renderItems();
  persistDraft("Đã khôi phục báo giá từ link chia sẻ cũ");
}

function seedSamplePayload() {
  const sample = {
    customer: {
      name: "Công ty Cổ phần Minh Anh",
      email: "marketing@minhanh.vn",
      phone: "0911222333",
      address: "Quận 1, TP. Hồ Chí Minh",
    },
    invoice: {
      quoteNumber: "HAVAN-QT-DEMO-01",
      date: new Date().toISOString().slice(0, 10),
    },
    items: [
      {
        description: "Thiết kế bộ nhận diện chiến dịch",
        detail: "KV chính, 3 adaptation social post, guideline triển khai.",
        quantity: 1,
        unitPrice: 12000000,
      },
      {
        description: "Sản xuất landing page giới thiệu",
        detail: "Responsive desktop/mobile, form lead capture, tracking cơ bản.",
        quantity: 1,
        unitPrice: 18000000,
      },
    ],
    summary: {
      taxRate: 8,
      discount: 1000000,
    },
    payment: {
      notes: "Thanh toán 60% trước khi triển khai, 40% còn lại khi nghiệm thu.",
    },
  };

  els.n8nPayload.value = JSON.stringify(sample, null, 2);
}

function copyShareLink() {
  if (!els.shareLink.value) return;
  navigator.clipboard.writeText(els.shareLink.value).then(() => {
    setSaveStatus("Đã copy link chia sẻ", "ok");
  });
}

async function restoreStaffSession() {
  if (!apiAvailable || !manualAccess?.token) {
    manualAccess = null;
    localStorage.removeItem(STORAGE_KEYS.staff);
    updateManualMode();
    return;
  }

  try {
    const payload = await apiRequest("/auth/session", {
      method: "GET",
    });

    if (!payload.session) {
      manualAccess = null;
      localStorage.removeItem(STORAGE_KEYS.staff);
      updateManualMode();
      return;
    }

    manualAccess = {
      ...payload.session,
      verifiedAt: manualAccess.verifiedAt || new Date().toISOString(),
    };
    localStorage.setItem(STORAGE_KEYS.staff, JSON.stringify(manualAccess));
    updateManualMode();
  } catch {
    manualAccess = null;
    localStorage.removeItem(STORAGE_KEYS.staff);
    updateManualMode();
  }
}

async function clearStaffSession() {
  try {
    if (apiAvailable && manualAccess?.token) {
      await apiRequest("/auth/logout", {
        method: "POST",
      });
    }
  } catch {
    // Ignore logout cleanup failures.
  } finally {
    manualAccess = null;
    localStorage.removeItem(STORAGE_KEYS.staff);
    updateManualMode();
  }
}

async function init() {
  bindHeaderFields();
  renderItems();
  populateCustomerLibrary();
  updateManualMode();
  syncInputHandlers();

  apiAvailable = await detectApi();
  await restoreStaffSession();
  await hydrateCustomers();
  await loadFromShareLink();

  els.unlockManualBtn.addEventListener("click", () => {
    void validateStaffPhone();
  });
  els.lockManualBtn.addEventListener("click", () => {
    void clearStaffSession().then(() => {
      setSaveStatus("Đã khoá quyền nhập tay", "ok");
    });
  });

  els.applyPayloadBtn.addEventListener("click", () => applyPayload(els.n8nPayload.value));
  els.samplePayloadBtn.addEventListener("click", seedSamplePayload);
  els.saveCustomerBtn.addEventListener("click", () => {
    void saveCustomer();
  });
  els.loadCustomerBtn.addEventListener("click", loadCustomerFromLibrary);
  els.generateLinkBtn.addEventListener("click", () => {
    void generateShareLink();
  });
  els.printPdfBtn.addEventListener("click", () => window.print());
  els.copyLinkBtn.addEventListener("click", copyShareLink);
  els.addItemBtn.addEventListener("click", () => {
    appState.items.push({ description: "", detail: "", qty: 1, price: 0 });
    renderItems();
    persistDraft();
  });

  if (apiAvailable) {
    setSaveStatus("Backend đã sẵn sàng, dữ liệu sẽ lưu qua API", "ok");
  }
}

void init();
