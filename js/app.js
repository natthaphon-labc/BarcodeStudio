/**
 * Main UI Controller, Event Listeners, Modals & Toast Notifications
 */

function switchTab(tabName) {
  const tabs = ["generator", "print", "dashboard"];
  tabs.forEach((t) => {
    const sec = document.getElementById(`tab-${t}`);
    const btn = document.getElementById(`tab-btn-${t}`);
    if (t === tabName) {
      sec.classList.remove("hidden");
      btn.classList.add("active");
    } else {
      sec.classList.add("hidden");
      btn.classList.remove("active");
    }
  });

  if (tabName === "print") {
    renderPrintPreview();
  } else if (tabName === "dashboard") {
    renderDashboard();
  }
}

function openAddProductModal() {
  document.getElementById("modal-add-product").classList.remove("hidden");
  document.getElementById("add-sku").focus();
}

function openBatchRunningModal() {
  document.getElementById("modal-batch-running").classList.remove("hidden");
}

function openSalesGSheetModal() {
  document.getElementById("modal-sales-gsheet").classList.remove("hidden");
}

function closeModal(modalId) {
  document.getElementById(modalId).classList.add("hidden");
}

function submitAddProduct(e) {
  e.preventDefault();
  const sku = document.getElementById("add-sku").value.trim();
  const name = document.getElementById("add-name").value.trim();
  const category = document.getElementById("add-cat").value.trim() || "ทั่วไป";
  const price = parseFloat(document.getElementById("add-price").value) || 0;
  const copies = Math.max(1, parseInt(document.getElementById("add-copies").value, 10) || 1);

  productsState.unshift({
    id: `man_${Date.now()}`,
    selected: true,
    sku,
    name,
    category,
    price,
    copies,
  });

  saveProductsToStorage(productsState);
  renderProductTable();
  closeModal("modal-add-product");
  e.target.reset();
  showToast(`เพิ่มสินค้า ${sku} เรียบร้อยแล้ว`, "success");
}

function submitBatchRunning(e) {
  e.preventDefault();
  const prefix = document.getElementById("batch-prefix").value;
  const digits = Math.max(1, parseInt(document.getElementById("batch-digits").value, 10) || 4);
  const start = Math.max(0, parseInt(document.getElementById("batch-start").value, 10) || 1);
  const count = Math.min(500, Math.max(1, parseInt(document.getElementById("batch-count").value, 10) || 10));
  const namePrefix = document.getElementById("batch-name-prefix").value || "สินค้า #";
  const copies = Math.max(1, parseInt(document.getElementById("batch-copies").value, 10) || 1);

  const created = [];
  for (let i = 0; i < count; i++) {
    const num = start + i;
    const padded = String(num).padStart(digits, "0");
    const sku = `${prefix}${padded}`;
    created.push({
      id: `batch_${Date.now()}_${i}`,
      selected: true,
      sku,
      name: `${namePrefix}${padded}`,
      category: "ทั่วไป",
      price: 0,
      copies,
    });
  }

  productsState = [...created, ...productsState];
  saveProductsToStorage(productsState);
  renderProductTable();
  closeModal("modal-batch-running");
  showToast(`สร้างรหัสบาร์โค้ดรันเลข ${count} รายการสำเร็จ`, "success");
}

async function handleProductExcelFile(file) {
  if (!file) return;
  try {
    const buffer = await file.arrayBuffer();
    const rawRows = parseWorkbookBuffer(buffer);
    const numericSkuWarnings = countUnformattedNumericSkuRows(rawRows);
    const imported = mapRowsToProducts(rawRows);
    if (imported.length === 0) {
      showToast("ไม่พบข้อมูลสินค้าในไฟล์ Excel ที่อัปโหลด", "error");
      return;
    }
    clearSkuTransformUndo();
    productsState = imported;
    saveProductsToStorage(productsState);
    renderProductTable();
    showToast(`นำเข้าสินค้าจากไฟล์ ${file.name} สำเร็จ (${imported.length} รายการ)`, "success");
    if (numericSkuWarnings > 0) {
      showToast(`พบ SKU ที่ Excel อ่านเป็นตัวเลข ${numericSkuWarnings} แถว หากมี 0 นำหน้า ให้กำหนดคอลัมน์ SKU เป็น Text ก่อนนำเข้า`, "info");
    }
  } catch (err) {
    console.error(err);
    showToast("เกิดข้อผิดพลาดในการอ่านไฟล์ Excel: " + err.message, "error");
  }
}

async function importProductsFromGoogleSheet() {
  const url = document.getElementById("gsheet-product-url").value;
  const btn = document.getElementById("btn-fetch-gsheet");
  const originalHtml = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = `<span>กำลังดึงข้อมูล...</span>`;

  try {
    const rawRows = await fetchGoogleSheetRows(url);
    const numericSkuWarnings = countUnformattedNumericSkuRows(rawRows);
    const imported = mapRowsToProducts(rawRows);
    if (imported.length === 0) {
      showToast("ไม่พบข้อมูลสินค้าใน Google Sheets", "error");
      return;
    }
    clearSkuTransformUndo();
    productsState = imported;
    saveProductsToStorage(productsState);
    renderProductTable();
    showToast(`ดึงข้อมูลสินค้าจาก Google Sheets สำเร็จ (${imported.length} รายการ)`, "success");
    if (numericSkuWarnings > 0) {
      showToast(`พบ SKU ที่ Google Sheets ส่งมาเป็นตัวเลข ${numericSkuWarnings} แถว หากมี 0 นำหน้า ให้กำหนดคอลัมน์ SKU เป็นข้อความก่อนดึงข้อมูล`, "info");
    }
  } catch (err) {
    showToast(err.message, "error");
  } finally {
    btn.disabled = false;
    btn.innerHTML = originalHtml;
    if (window.lucide) lucide.createIcons();
  }
}

async function handleSalesExcelFile(file) {
  if (!file) return;
  try {
    const buffer = await file.arrayBuffer();
    const rawRows = parseWorkbookBuffer(buffer);
    const imported = mapRowsToSales(rawRows);
    if (imported.length === 0) {
      showToast("ไม่พบข้อมูลยอดขายในไฟล์ที่อัปโหลด", "error");
      return;
    }
    salesState = imported;
    saveSalesToStorage(salesState);
    renderDashboard();
    showToast(`อัปโหลดข้อมูลยอดขายสำเร็จ (${imported.length} รายการ)`, "success");
  } catch (err) {
    console.error(err);
    showToast("เกิดข้อผิดพลาดในการอ่านไฟล์ยอดขาย: " + err.message, "error");
  }
}

async function importSalesFromGoogleSheet() {
  const url = document.getElementById("gsheet-sales-url").value;
  try {
    const rawRows = await fetchGoogleSheetRows(url);
    const imported = mapRowsToSales(rawRows);
    if (imported.length === 0) {
      showToast("ไม่พบข้อมูลยอดขายใน Google Sheets", "error");
      return;
    }
    salesState = imported;
    saveSalesToStorage(salesState);
    closeModal("modal-sales-gsheet");
    renderDashboard();
    showToast(`ดึงข้อมูลยอดขายจาก Google Sheets สำเร็จ (${imported.length} รายการ)`, "success");
  } catch (err) {
    showToast(err.message, "error");
  }
}

function showToast(message, type = "info") {
  const container = document.getElementById("toast-container");
  const colors = {
    success: "bg-emerald-800 text-white border-emerald-600",
    error: "bg-rose-800 text-white border-rose-600",
    info: "bg-slate-800 text-white border-slate-600",
  };
  const toast = document.createElement("div");
  toast.className = `px-4 py-3 rounded-xl shadow-lg border text-sm font-medium flex items-center gap-2 transition-all ${colors[type] || colors.info}`;
  toast.textContent = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = "0";
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

// Initialize App on DOM Ready
document.addEventListener("DOMContentLoaded", () => {
  // Product Excel input & drag-and-drop
  const prodInput = document.getElementById("product-excel-input");
  if (prodInput) {
    prodInput.addEventListener("change", (e) => {
      handleProductExcelFile(e.target.files[0]);
      e.target.value = "";
    });
  }

  const dropzone = document.getElementById("excel-dropzone");
  if (dropzone) {
    dropzone.addEventListener("dragover", (e) => {
      e.preventDefault();
      dropzone.classList.add("border-brand-600", "bg-brand-50");
    });
    dropzone.addEventListener("dragleave", () => {
      dropzone.classList.remove("border-brand-600", "bg-brand-50");
    });
    dropzone.addEventListener("drop", (e) => {
      e.preventDefault();
      dropzone.classList.remove("border-brand-600", "bg-brand-50");
      if (e.dataTransfer.files.length > 0) {
        handleProductExcelFile(e.dataTransfer.files[0]);
      }
    });
  }

  // Sales Excel input
  const salesInput = document.getElementById("sales-excel-input");
  if (salesInput) {
    salesInput.addEventListener("change", (e) => {
      handleSalesExcelFile(e.target.files[0]);
      e.target.value = "";
    });
  }

  // Initial Renders
  renderProductTable();
  renderDashboard();
  if (window.lucide) lucide.createIcons();
});
