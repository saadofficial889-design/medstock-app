const DB_NAME = "MedStockManualDB";
const STORE_NAME = "medicines";
let db = null;
let medicines = [];
let showBuy = false;
let calcCart = [];

// 1. Open IndexedDB
function initDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = (e) => {
      const database = e.target.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    req.onsuccess = (e) => { db = e.target.result; resolve(); };
    req.onerror = (e) => reject(e);
  });
}

function loadAll() {
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => { medicines = req.result || []; renderAll(); resolve(); };
  });
}

function saveMed(med) {
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(med);
    tx.oncomplete = () => loadAll().then(resolve);
  });
}

// Helper: Normalize total tablets back into (sheets, looseTabs)
function setFromTotalTablets(med, totalTabs) {
  const pack = med.packSize || 10;
  const clamped = Math.max(0, totalTabs);
  med.qty = Math.floor(clamped / pack);
  med.looseTabs = clamped % pack;
}

function getTotalTablets(med) {
  const pack = med.packSize || 10;
  return (med.qty || 0) * pack + (med.looseTabs || 0);
}

// 2. Render Stock & Zero Stock
function renderAll() {
  const q = document.getElementById("searchInput").value.toLowerCase();
  const tf = document.getElementById("typeFilter").value;

  const filtered = medicines.filter((m) => {
    const matchText = `${m.name} ${m.company} ${m.composition} ${m.uses}`.toLowerCase().includes(q);
    const matchType = tf === "ALL" || m.type === tf;
    return matchText && matchType;
  });

  const inStock = filtered.filter((m) => getTotalTablets(m) > 0);
  const zeroStock = medicines.filter((m) => getTotalTablets(m) === 0);

  document.getElementById("zeroCount").textContent = zeroStock.length;
  document.getElementById("stockList").innerHTML = inStock.length
    ? inStock.map(cardHTML).join("")
    : `<p class="hint">No medicines found.</p>`;

  document.getElementById("zeroList").innerHTML = zeroStock.length
    ? zeroStock.map(cardHTML).join("")
    : `<p class="hint">Zero stock list is empty!</p>`;

  const sel = document.getElementById("calcMedSelect");
  sel.innerHTML = medicines
    .map((m) => `<option value="${m.id}">${m.name} (${m.type} · ${m.packSize}/pack)</option>`)
    .join("");
}

function cardHTML(m) {
  const buyBlock = showBuy ? `<span class="price-chip">Buy: ₹${m.buyPrice || 0}</span>` : "";
  const loose = m.looseTabs || 0;
  const pack = m.packSize || 10;
  const tabPriceA = (m.priceA / pack).toFixed(2);
  const showLooseControls = m.type === "Tablet" || m.type === "Capsule";

  return `
    <div class="card">
      <div class="card-top">
        <div>
          <strong>${m.name}</strong>
          <span class="badge">${m.type}</span>
          <span class="badge badge-pack">${pack}/sheet</span>
          <div class="meta">${m.company || ""} ${m.composition ? "· " + m.composition : ""}</div>
          ${m.uses ? `<div class="meta">Uses: ${m.uses}</div>` : ""}
          ${m.expiryDate ? `<div class="meta">Exp: <strong>${m.expiryDate}</strong></div>` : ""}
        </div>
        <button class="btn-outline" onclick="editMed('${m.id}')">Edit</button>
      </div>
      <div class="prices">
        ${buyBlock}
        <span class="price-chip">A: ₹${m.priceA}</span>
        <span class="price-chip">B: ₹${m.priceB || m.priceA}</span>
        <span class="price-chip">C: ₹${m.priceC || m.priceA}</span>
        ${showLooseControls ? `<span class="price-chip">~₹${tabPriceA}/tab</span>` : ""}
      </div>
      <div class="card-actions">
        <span>
          <strong>${m.qty}</strong> sheets
          ${showLooseControls || loose > 0 ? `+ <strong>${loose}</strong> loose` : ""}
        </span>
        <div class="qty-ctrl">
          ${showLooseControls ? `<button class="qty-btn qty-tab" title="Minus 1 Loose Tablet" onclick="changeLoose('${m.id}', -1)">-1T</button>` : ""}
          <button class="qty-btn qty-minus" title="Minus 1 Sheet" onclick="changeQty('${m.id}', -1)">-</button>
          <button class="qty-btn qty-plus" title="Plus 1 Sheet" onclick="changeQty('${m.id}', 1)">+</button>
        </div>
      </div>
    </div>`;
}

// 3. Actions
window.changeQty = async (id, delta) => {
  const m = medicines.find((x) => x.id === id);
  if (!m) return;
  m.qty = Math.max(0, (m.qty || 0) + delta);
  await saveMed(m);
};

// Smart borrow: subtracting 1 loose tab when looseTabs is 0 opens 1 sheet automatically
window.changeLoose = async (id, delta) => {
  const m = medicines.find((x) => x.id === id);
  if (!m) return;
  const total = getTotalTablets(m) + delta;
  setFromTotalTablets(m, total);
  await saveMed(m);
};

window.editMed = (id) => {
  const m = medicines.find((x) => x.id === id);
  if (!m) return;
  document.getElementById("editId").value = m.id;
  document.getElementById("medName").value = m.name;
  document.getElementById("medType").value = m.type;
  document.getElementById("packSize").value = m.packSize;
  document.getElementById("companyName").value = m.company || "";
  document.getElementById("composition").value = m.composition || "";
  document.getElementById("uses").value = m.uses || "";
  document.getElementById("buyPrice").value = m.buyPrice || "";
  document.getElementById("qty").value = m.qty;
  document.getElementById("looseTabs").value = m.looseTabs || 0;
  document.getElementById("priceA").value = m.priceA;
  document.getElementById("priceB").value = m.priceB || "";
  document.getElementById("priceC").value = m.priceC || "";
  document.getElementById("purchaseDate").value = m.purchaseDate || "";
  document.getElementById("expiryDate").value = m.expiryDate || "";
  document.getElementById("formTitle").textContent = "Edit Medicine";
  document.getElementById("cancelEditBtn").classList.remove("hidden");
  switchTab("tab-add");
};

function switchTab(id) {
  document.querySelectorAll(".tab-section").forEach((s) => s.classList.remove("active"));
  document.querySelectorAll(".nav-btn").forEach((b) => b.classList.remove("active"));
  document.getElementById(id).classList.add("active");
  document.querySelector(`[data-tab="${id}"]`).classList.add("active");
}

// 4. Event Listeners
document.querySelectorAll(".nav-btn").forEach((b) => b.addEventListener("click", () => switchTab(b.dataset.tab)));
document.getElementById("searchInput").addEventListener("input", renderAll);
document.getElementById("typeFilter").addEventListener("change", renderAll);

document.getElementById("togglePrivacyBtn").addEventListener("click", (e) => {
  showBuy = !showBuy;
  e.target.textContent = showBuy ? "Hide Buy ₹" : "Show Buy ₹";
  document.querySelectorAll(".owner-only").forEach((el) => el.classList.toggle("hidden", !showBuy));
  renderAll();
});

document.getElementById("medForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = document.getElementById("editId").value || "med_" + Date.now();
  const packSize = parseInt(document.getElementById("packSize").value, 10) || 10;
  const rawQty = parseInt(document.getElementById("qty").value, 10) || 0;
  const rawLoose = parseInt(document.getElementById("looseTabs").value, 10) || 0;

  const med = {
    id,
    name: document.getElementById("medName").value.trim(),
    type: document.getElementById("medType").value,
    packSize,
    company: document.getElementById("companyName").value.trim(),
    composition: document.getElementById("composition").value.trim(),
    uses: document.getElementById("uses").value.trim(),
    buyPrice: parseFloat(document.getElementById("buyPrice").value) || 0,
    qty: rawQty + Math.floor(rawLoose / packSize),
    looseTabs: rawLoose % packSize,
    priceA: parseFloat(document.getElementById("priceA").value) || 0,
    priceB: parseFloat(document.getElementById("priceB").value) || 0,
    priceC: parseFloat(document.getElementById("priceC").value) || 0,
    purchaseDate: document.getElementById("purchaseDate").value,
    expiryDate: document.getElementById("expiryDate").value,
  };
  await saveMed(med);
  e.target.reset();
  document.getElementById("editId").value = "";
  document.getElementById("formTitle").textContent = "Add New Medicine";
  document.getElementById("cancelEditBtn").classList.add("hidden");
  switchTab("tab-stock");
});

document.getElementById("cancelEditBtn").addEventListener("click", () => {
  document.getElementById("medForm").reset();
  document.getElementById("editId").value = "";
  document.getElementById("formTitle").textContent = "Add New Medicine";
  document.getElementById("cancelEditBtn").classList.add("hidden");
});

// Estimator (Safe Mode - supports Sheet or Loose Tablet)
document.getElementById("addToCalcBtn").addEventListener("click", () => {
  const id = document.getElementById("calcMedSelect").value;
  const tier = document.getElementById("calcPriceTier").value;
  const unit = document.getElementById("calcUnit").value; // "sheet" | "tablet"
  const qty = parseInt(document.getElementById("calcQty").value, 10) || 1;
  const m = medicines.find((x) => x.id === id);
  if (!m) return;

  const pack = m.packSize || 10;
  const sheetRate = tier === "A" ? m.priceA : tier === "B" ? (m.priceB || m.priceA) : (m.priceC || m.priceA);
  const sheetBuy = m.buyPrice || 0;

  const rate = unit === "tablet" ? sheetRate / pack : sheetRate;
  const buy = unit === "tablet" ? sheetBuy / pack : sheetBuy;

  calcCart.push({ id: m.id, name: m.name, type: m.type, tier, unit, qty, rate, buy, pack });
  renderCalc();
});

function renderCalc() {
  let total = 0, profit = 0;
  document.getElementById("calcItems").innerHTML = calcCart.map((c) => {
    total += c.rate * c.qty;
    profit += (c.rate - c.buy) * c.qty;
    const unitLabel = c.unit === "tablet" ? "tab" : "sheet";
    return `<div class="calc-item"><span>${c.name} (Price ${c.tier}) · ${c.qty} ${unitLabel}</span><strong>₹${(c.rate * c.qty).toFixed(2)}</strong></div>`;
  }).join("");
  document.getElementById("calcTotal").textContent = `₹${total.toFixed(2)}`;
  document.getElementById("calcProfit").textContent = `₹${profit.toFixed(2)}`;
}

document.getElementById("clearCalcBtn").addEventListener("click", () => { calcCart = []; renderCalc(); });
document.getElementById("manualDeductBtn").addEventListener("click", async () => {
  if (!calcCart.length) return;
  for (const item of calcCart) {
    const m = medicines.find((x) => x.id === item.id);
    if (!m) continue;
    const tabsToDeduct = item.unit === "tablet" ? item.qty : item.qty * (m.packSize || 10);
    setFromTotalTablets(m, getTotalTablets(m) - tabsToDeduct);
    await saveMed(m);
  }
  calcCart = [];
  renderCalc();
  alert("Stock manually updated!");
});

// WhatsApp Zero Stock Order
document.getElementById("whatsappOrderBtn").addEventListener("click", () => {
  const zero = medicines.filter((m) => getTotalTablets(m) === 0);
  if (!zero.length) return alert("Zero stock list is empty!");
  const text = "Order List:\n" + zero.map((m, i) => `${i + 1}. ${m.name} (${m.type}, ${m.packSize}/pack)`).join("\n");
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
});

// Export / Import JSON Backup
document.getElementById("exportJsonBtn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(medicines, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `medstock_backup_${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
});

document.getElementById("importJsonInput").addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async () => {
    const data = JSON.parse(reader.result);
    for (const m of data) await saveMed(m);
    alert("Backup restored!");
  };
  reader.readAsText(file);
});

initDB().then(loadAll);