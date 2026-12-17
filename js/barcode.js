/**
 * Batch Barcode Generator & Auto Page Layout Sticker Print Engine
 */

let productsState = loadProductsFromStorage();
let currentBarcodeFormat = "CODE128";
let currentPresetKey = "a4_40";
let activeLayoutConfig = { ...STICKER_PRESETS.a4_40 };
let lastSkuTransformSnapshot = null;
let printZoomMode = "fit";
let printZoomPercent = 100;

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderBarcodeSvgElement(svgEl, code, format, heightPx = 34, widthScale = 1.5, displayValue = false) {
  const cleanCode = String(code || "").trim();
  if (!cleanCode) return;

  try {
    JsBarcode(svgEl, cleanCode, {
      format: format,
      lineColor: "#000000",
      width: widthScale,
      height: heightPx,
      displayValue: displayValue,
      fontSize: 11,
      margin: 2,
      background: "#ffffff",
    });
  } catch (err) {
    while (svgEl.firstChild) svgEl.removeChild(svgEl.firstChild);
    svgEl.setAttribute("viewBox", "0 0 180 24");
    svgEl.setAttribute("width", "180");
    svgEl.setAttribute("height", "24");
    svgEl.setAttribute("role", "img");
    svgEl.setAttribute("aria-label", `SKU ${cleanCode} ไม่ตรงกับ ${format}`);
    const errorText = document.createElementNS("http://www.w3.org/2000/svg", "text");
    errorText.setAttribute("x", "90");
    errorText.setAttribute("y", "16");
    errorText.setAttribute("text-anchor", "middle");
    errorText.setAttribute("fill", "#b91c1c");
    errorText.setAttribute("font-size", "12");
    errorText.textContent = `รหัสไม่ตรงกับ ${format}`;
    svgEl.appendChild(errorText);
  }
}

async function createBarcodePngDataUrl(code) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  renderBarcodeSvgElement(svg, code, currentBarcodeFormat, 48, 1.8, false);
  if (!svg.childElementCount) {
    throw new Error(`ไม่สามารถสร้างบาร์โค้ดสำหรับ SKU ${code}`);
  }

  const svgBlob = new Blob([new XMLSerializer().serializeToString(svg)], {
    type: "image/svg+xml;charset=utf-8",
  });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error(`แปลงบาร์โค้ด SKU ${code} เป็นรูปภาพไม่สำเร็จ`));
      image.src = svgUrl;
    });

    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth * 2;
    canvas.height = image.naturalHeight * 2;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("เบราว์เซอร์ไม่รองรับการสร้างรูปภาพบาร์โค้ด");

    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

function renderProductTable() {
  const tbody = document.getElementById("product-table-body");
  const query = (document.getElementById("product-search-input")?.value || "").trim().toLowerCase();

  const filtered = productsState.filter(
    (p) =>
      p.sku.toLowerCase().includes(query) ||
      p.name.toLowerCase().includes(query) ||
      (p.category || "").toLowerCase().includes(query)
  );

  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" class="py-10 text-center text-slate-400">
          ไม่พบรายการสินค้า — อัปโหลดไฟล์ Excel, ดึงจาก Google Sheets หรือกดเพิ่มสินค้าด้านบน
        </td>
      </tr>
    `;
  } else {
    tbody.innerHTML = filtered
      .map(
        (p) => `
      <tr class="hover:bg-slate-50/80 transition">
        <td class="py-2.5 px-3 text-center">
          <input type="checkbox" ${p.selected ? "checked" : ""}
            onchange="toggleProductSelected('${p.id}', this.checked)"
            class="rounded border-slate-300 text-brand-600 focus:ring-brand-600" />
        </td>
        <td class="py-2.5 px-3">
          <input type="text" value="${escapeHtml(p.sku)}"
            onchange="updateProductField('${p.id}', 'sku', this.value)"
            class="w-full px-2 py-1 text-xs font-mono font-semibold border border-transparent hover:border-slate-300 focus:border-brand-600 focus:bg-white rounded-lg bg-slate-50" />
        </td>
        <td class="py-2 px-3 text-center bg-white">
          <svg class="table-barcode-svg mx-auto" data-code="${escapeHtml(p.sku)}"></svg>
        </td>
        <td class="py-2.5 px-3">
          <input type="text" value="${escapeHtml(p.name)}"
            onchange="updateProductField('${p.id}', 'name', this.value)"
            class="w-full px-2 py-1 text-sm border border-transparent hover:border-slate-300 focus:border-brand-600 focus:bg-white rounded-lg" />
        </td>
        <td class="py-2.5 px-3 text-right">
          <input type="number" step="0.01" value="${p.price}"
            onchange="updateProductField('${p.id}', 'price', parseFloat(this.value) || 0)"
            class="w-24 px-2 py-1 text-right font-mono text-xs border border-transparent hover:border-slate-300 focus:border-brand-600 focus:bg-white rounded-lg" />
        </td>
        <td class="py-2.5 px-3 text-center">
          <div class="inline-flex items-center border border-slate-300 rounded-lg overflow-hidden bg-white">
            <button onclick="adjustProductCopies('${p.id}', -1)" class="px-2 py-1 text-slate-600 hover:bg-slate-100 font-bold">-</button>
            <input type="number" min="1" value="${p.copies}"
              onchange="updateProductField('${p.id}', 'copies', Math.max(1, parseInt(this.value, 10) || 1))"
              class="w-12 text-center text-xs font-mono font-semibold border-x border-slate-200 py-1 focus:outline-none" />
            <button onclick="adjustProductCopies('${p.id}', 1)" class="px-2 py-1 text-slate-600 hover:bg-slate-100 font-bold">+</button>
          </div>
        </td>
        <td class="py-2.5 px-3 text-center">
          <button onclick="deleteProduct('${p.id}')" class="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition" title="ลบรายการ">
            <i data-lucide="trash-2" class="w-4 h-4"></i>
          </button>
        </td>
      </tr>
    `
      )
      .join("");
  }

  // Render all SVG barcodes in table
  document.querySelectorAll(".table-barcode-svg").forEach((svg) => {
    renderBarcodeSvgElement(svg, svg.dataset.code, currentBarcodeFormat, 28, 1.3, true);
  });

  updateProductCounts();
  if (window.lucide) lucide.createIcons();
}

function updateProductCounts() {
  const selectedItems = productsState.filter((p) => p.selected);
  const totalStickers = selectedItems.reduce((sum, p) => sum + (parseInt(p.copies, 10) || 1), 0);

  const summaryEl = document.getElementById("product-summary-text");
  if (summaryEl) {
    summaryEl.textContent = `เลือกพิมพ์ ${selectedItems.length} / ${productsState.length} รายการ (รวม ${totalStickers.toLocaleString()} ดวง)`;
  }

  const badgeEl = document.getElementById("badge-sticker-count");
  if (badgeEl) {
    badgeEl.textContent = totalStickers;
  }
}

function toggleProductSelected(id, checked) {
  const item = productsState.find((p) => p.id === id);
  if (item) {
    item.selected = checked;
    saveProductsToStorage(productsState);
    updateProductCounts();
  }
}

function toggleSelectAllProducts(checked) {
  productsState.forEach((p) => (p.selected = checked));
  saveProductsToStorage(productsState);
  renderProductTable();
}

function updateProductField(id, field, value) {
  const item = productsState.find((p) => p.id === id);
  if (!item) return;
  if (field === "sku" && item.sku !== value) clearSkuTransformUndo();
  item[field] = value;
  saveProductsToStorage(productsState);
  if (field === "sku") {
    renderProductTable();
  } else {
    updateProductCounts();
  }
}

function adjustProductCopies(id, delta) {
  const item = productsState.find((p) => p.id === id);
  if (!item) return;
  item.copies = Math.max(1, (parseInt(item.copies, 10) || 1) + delta);
  saveProductsToStorage(productsState);
  renderProductTable();
}

function deleteProduct(id) {
  productsState = productsState.filter((p) => p.id !== id);
  saveProductsToStorage(productsState);
  renderProductTable();
}

function clearAllProducts() {
  if (!confirm("ต้องการล้างรายการสินค้าทั้งหมดใช่หรือไม่?")) return;
  clearSkuTransformUndo();
  productsState = [];
  saveProductsToStorage(productsState);
  renderProductTable();
  showToast("ล้างรายการสินค้าเรียบร้อยแล้ว", "info");
}

function updateSkuTransformUndoButton() {
  const button = document.getElementById("btn-undo-sku-transform");
  if (button) button.disabled = !lastSkuTransformSnapshot;
}

function clearSkuTransformUndo() {
  lastSkuTransformSnapshot = null;
  updateSkuTransformUndoButton();
}

function undoLastSkuTransform() {
  if (!lastSkuTransformSnapshot) return;

  const originalSkus = new Map(lastSkuTransformSnapshot.map(({ id, sku }) => [id, sku]));
  let restoredCount = 0;
  productsState = productsState.map((product) => {
    if (!originalSkus.has(product.id)) return product;
    const sku = originalSkus.get(product.id);
    if (product.sku === sku) return product;
    restoredCount++;
    return { ...product, sku };
  });

  clearSkuTransformUndo();
  if (restoredCount === 0) {
    showToast("ไม่มี SKU ที่ต้องย้อนกลับ", "info");
    return;
  }

  saveProductsToStorage(productsState);
  renderProductTable();
  showToast(`ย้อนกลับ SKU แล้ว ${restoredCount} รายการ`, "success");
}

function getBarcodeValidationError(sku) {
  const cleanSku = String(sku || "").trim();
  if (!cleanSku) return "SKU ว่าง";

  try {
    const testSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    JsBarcode(testSvg, cleanSku, { format: currentBarcodeFormat });
    return "";
  } catch (err) {
    return `SKU ไม่ตรงกับรูปแบบ ${currentBarcodeFormat}`;
  }
}

function getDuplicateSkuKeys(skus) {
  const skuCounts = new Map();
  skus.forEach((sku) => {
    const key = String(sku || "").trim().toLocaleLowerCase();
    skuCounts.set(key, (skuCounts.get(key) || 0) + 1);
  });
  return new Set(
    Array.from(skuCounts.entries())
      .filter(([, count]) => count > 1)
      .map(([sku]) => sku)
  );
}

function getSkuTransformRows() {
  const prefix = document.getElementById("sku-transform-prefix").value;
  const suffix = document.getElementById("sku-transform-suffix").value;
  const find = document.getElementById("sku-transform-find").value;
  const replacement = document.getElementById("sku-transform-replace").value;

  const rows = productsState.map((product) => {
    const sourceSku = String(product.sku || "");
    const replacedSku = find ? sourceSku.split(find).join(replacement) : sourceSku;
    return {
      product,
      sourceSku,
      sku: `${prefix}${replacedSku}${suffix}`.trim(),
      errors: [],
    };
  });

  const duplicateSkuKeys = getDuplicateSkuKeys(rows.map((row) => row.sku));

  rows.forEach((row) => {
    if (duplicateSkuKeys.has(row.sku.toLocaleLowerCase())) {
      row.errors.push("SKU ซ้ำ");
    }
    const validationError = getBarcodeValidationError(row.sku);
    if (validationError) row.errors.push(validationError);
  });

  return rows;
}

function renderSkuTransformPreview() {
  const rows = getSkuTransformRows();
  const duplicateRows = rows.filter((row) => row.errors.includes("SKU ซ้ำ")).length;
  const invalidRows = rows.filter((row) =>
    row.errors.some((error) => error !== "SKU ซ้ำ")
  ).length;
  const changedRows = rows.filter((row) => row.sourceSku !== row.sku).length;
  const summary = document.getElementById("sku-transform-summary");
  const previewBody = document.getElementById("sku-transform-preview-body");
  const applyButton = document.getElementById("btn-apply-sku-transform");

  if (rows.length === 0) {
    summary.textContent = "ไม่มีรายการ SKU ให้แปลง";
  } else if (duplicateRows || invalidRows) {
    summary.textContent = `เปลี่ยน ${changedRows} รายการ • พบ SKU ซ้ำ ${duplicateRows} รายการ • รูปแบบไม่ถูกต้อง ${invalidRows} รายการ — แก้ไขก่อนใช้`;
  } else {
    summary.textContent = `ตรวจสอบแล้ว ${rows.length} รายการ • เปลี่ยน ${changedRows} รายการ • ไม่พบ SKU ซ้ำหรือรูปแบบผิด`;
  }

  const previewLimit = 100;
  const previewRows = rows.slice(0, previewLimit);
  previewBody.innerHTML = previewRows.length
    ? previewRows.map((row) => `
        <tr>
          <td class="py-2 px-3 font-mono text-slate-600">${escapeHtml(row.sourceSku)}</td>
          <td class="py-2 px-3 font-mono font-semibold text-slate-800">${escapeHtml(row.sku)}</td>
          <td class="py-2 px-3 ${row.errors.length ? "text-rose-700" : "text-emerald-700"}">${escapeHtml(row.errors.join(" • ") || "ผ่าน")}</td>
        </tr>
      `).join("") +
      (rows.length > previewLimit
        ? `<tr><td colspan="3" class="py-2 px-3 text-center text-slate-500">แสดงตัวอย่าง ${previewLimit} จาก ${rows.length} รายการ (ตรวจสอบครบทั้งหมดแล้ว)</td></tr>`
        : "")
    : `<tr><td colspan="3" class="py-8 text-center text-slate-400">ยังไม่มีสินค้า</td></tr>`;

  applyButton.disabled = rows.length === 0 || duplicateRows > 0 || invalidRows > 0;
  return rows;
}

function openSkuTransformModal() {
  if (productsState.length === 0) {
    showToast("ไม่มีรายการ SKU ให้แปลง", "error");
    return;
  }

  ["sku-transform-prefix", "sku-transform-suffix", "sku-transform-find", "sku-transform-replace"]
    .forEach((id) => {
      document.getElementById(id).value = "";
    });
  document.getElementById("modal-sku-transform").classList.remove("hidden");
  renderSkuTransformPreview();
  if (window.lucide) lucide.createIcons();
}

function applySkuTransform() {
  const rows = renderSkuTransformPreview();
  if (rows.some((row) => row.errors.length > 0)) {
    showToast("กรุณาแก้ SKU ซ้ำหรือรูปแบบบาร์โค้ดไม่ถูกต้องก่อน", "error");
    return;
  }

  const changedRows = rows.filter((row) => row.sourceSku !== row.sku);
  if (changedRows.length === 0) {
    closeModal("modal-sku-transform");
    showToast("ไม่มี SKU ที่เปลี่ยนแปลง", "info");
    return;
  }

  lastSkuTransformSnapshot = rows.map((row) => ({
    id: row.product.id,
    sku: row.product.sku,
  }));
  updateSkuTransformUndoButton();
  productsState = rows.map((row) => ({ ...row.product, sku: row.sku }));
  saveProductsToStorage(productsState);
  renderProductTable();
  closeModal("modal-sku-transform");
  showToast(`แปลง SKU สำเร็จ ${changedRows.length} รายการ`, "success");
}

function changeBarcodeFormat(format) {
  currentBarcodeFormat = format;
  renderProductTable();
  renderPrintPreview();
  const transformModal = document.getElementById("modal-sku-transform");
  if (transformModal && !transformModal.classList.contains("hidden")) {
    renderSkuTransformPreview();
  }
}

function setAllCopiesPrompt() {
  const val = prompt("ระบุจำนวนดวงสติกเกอร์ที่ต้องการพิมพ์ต่อสินค้า 1 รายการ:", "5");
  if (val === null) return;
  const num = parseInt(val, 10);
  if (isNaN(num) || num < 1) {
    showToast("กรุณาระบุตัวเลขตั้งแต่ 1 ขึ้นไป", "error");
    return;
  }
  productsState.forEach((p) => {
    if (p.selected) p.copies = num;
  });
  saveProductsToStorage(productsState);
  renderProductTable();
  showToast(`ตั้งจำนวนพิมพ์ ${num} ดวงให้กับทุกรายการที่เลือกแล้ว`, "success");
}

async function exportProductsToExcel() {
  const exportScope = document.getElementById("product-export-scope").value;
  const productsToExport = exportScope === "selected"
    ? productsState.filter((product) => product.selected)
    : productsState;
  if (productsToExport.length === 0) {
    showToast(exportScope === "selected" ? "กรุณาเลือกรายการสินค้าที่ต้องการ Export" : "ไม่มีข้อมูลสินค้าสำหรับ Export", "error");
    return;
  }

  const duplicateSkuKeys = getDuplicateSkuKeys(productsToExport.map((product) => product.sku));
  const duplicateRows = productsToExport.filter((product) =>
    duplicateSkuKeys.has(String(product.sku || "").trim().toLocaleLowerCase())
  ).length;
  const invalidProducts = productsToExport.filter((product) => getBarcodeValidationError(product.sku));
  if (duplicateRows > 0 || invalidProducts.length > 0) {
    showToast(`ตรวจพบ SKU ซ้ำ ${duplicateRows} รายการ และรูปแบบบาร์โค้ดไม่ถูกต้อง ${invalidProducts.length} รายการ กรุณาตรวจสอบก่อน Export`, "error");
    openSkuTransformModal();
    return;
  }

  try {
    if (!window.ExcelJS) throw new Error("โหลดไลบรารีสำหรับฝังรูปภาพใน Excel ไม่สำเร็จ");

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Products");
    worksheet.columns = [
      { header: "SKU", key: "sku", width: 20 },
      { header: "Product_Name", key: "name", width: 34 },
      { header: "Category", key: "category", width: 22 },
      { header: "Price", key: "price", width: 14 },
      { header: "Copies", key: "copies", width: 12 },
      { header: "Barcode", key: "barcode", width: 31 },
    ];

    const header = worksheet.getRow(1);
    header.font = { bold: true, color: { argb: "FFFFFFFF" } };
    header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF176B70" } };
    header.alignment = { vertical: "middle" };
    header.height = 24;

    for (let index = 0; index < productsToExport.length; index++) {
      const product = productsToExport[index];
      const row = worksheet.addRow({
        sku: product.sku,
        name: product.name,
        category: product.category,
        price: product.price,
        copies: product.copies,
      });
      row.height = 42;
      row.alignment = { vertical: "middle" };

      const imageData = await createBarcodePngDataUrl(product.sku);
      const imageId = workbook.addImage({ base64: imageData, extension: "png" });
      worksheet.addImage(imageId, {
        tl: { col: 5, row: index + 1 },
        ext: { width: 210, height: 56 },
      });
    }

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const downloadUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = downloadUrl;
    link.download = "barcode_products_export.xlsx";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
    showToast("Export Excel พร้อมรูปบาร์โค้ดสำเร็จ", "success");
  } catch (err) {
    console.error(err);
    showToast(`Export Excel ไม่สำเร็จ: ${err.message}`, "error");
  }
}

/* ==========================================================================
   PRINT STUDIO & AUTO PAGE PAGINATION ENGINE
   ========================================================================== */

function onStickerPresetChange(presetKey) {
  currentPresetKey = presetKey;
  const customPanel = document.getElementById("custom-size-panel");

  if (presetKey === "custom") {
    customPanel.classList.remove("hidden");
    applyCustomPreset();
    return;
  } else {
    customPanel.classList.add("hidden");
  }

  const preset = STICKER_PRESETS[presetKey] || STICKER_PRESETS.a4_40;
  activeLayoutConfig = { ...preset };

  // Sync recommended barcode height & font size
  const barSlider = document.getElementById("opt-bar-height");
  const fontSlider = document.getElementById("opt-font-size");
  if (barSlider && preset.defaultBarHeight) barSlider.value = preset.defaultBarHeight;
  if (fontSlider && preset.defaultFontSize) fontSlider.value = preset.defaultFontSize;

  renderPrintPreview();
}

function applyCustomPreset() {
  activeLayoutConfig = {
    name: "กำหนดขนาดเอง (Custom Size)",
    pageW: parseFloat(document.getElementById("cust-page-w").value) || 210,
    pageH: parseFloat(document.getElementById("cust-page-h").value) || 297,
    cols: Math.max(1, parseInt(document.getElementById("cust-cols").value, 10) || 4),
    rows: Math.max(1, parseInt(document.getElementById("cust-rows").value, 10) || 10),
    labelW: parseFloat(document.getElementById("cust-label-w").value) || 48,
    labelH: parseFloat(document.getElementById("cust-label-h").value) || 27,
    gapX: Math.max(0, parseFloat(document.getElementById("cust-gap-x").value) || 0),
    gapY: Math.max(0, parseFloat(document.getElementById("cust-gap-y").value) || 0),
    padTop: 4,
    padLeft: 4,
  };
  renderPrintPreview();
}

function updateDynamicPrintPageStyle(cfg) {
  const styleTag = document.getElementById("dynamic-print-style");
  if (!styleTag) return;
  styleTag.innerHTML = `
    @media print {
      @page {
        size: ${cfg.pageW}mm ${cfg.pageH}mm;
        margin: 0mm;
      }
    }
  `;
}

function getPrintOffset(inputId) {
  const value = Number.parseFloat(document.getElementById(inputId)?.value || "0");
  return Number.isFinite(value) ? Math.min(10, Math.max(-10, value)) : 0;
}

function normalizePrintOffset(input) {
  const value = Number.parseFloat(input.value);
  const normalized = Number.isFinite(value) ? Math.min(10, Math.max(-10, value)) : 0;
  input.value = String(Math.round(normalized * 10) / 10);
  renderPrintPreview();
}

function getStickerPageStyle(cfg) {
  return `
    width:${cfg.pageW}mm;
    height:${cfg.pageH}mm;
    padding-top:${cfg.padTop}mm;
    padding-left:${cfg.padLeft}mm;
    grid-template-columns: repeat(${cfg.cols}, ${cfg.labelW}mm);
    grid-template-rows: repeat(${cfg.rows}, ${cfg.labelH}mm);
    column-gap:${cfg.gapX}mm;
    row-gap:${cfg.gapY}mm;
  `;
}

function getStickerCellStyle(cfg, offsetX, offsetY) {
  return `width:${cfg.labelW}mm; height:${cfg.labelH}mm; transform:translate(${offsetX}mm, ${offsetY}mm);`;
}

function resetPrintOffsets() {
  document.getElementById("opt-print-offset-x").value = "0";
  document.getElementById("opt-print-offset-y").value = "0";
  renderPrintPreview();
}

function setPrintZoom(mode, explicitValue) {
  if (mode === "free") {
    printZoomMode = "free";
    printZoomPercent = Math.min(200, Math.max(25, parseInt(explicitValue, 10) || 100));
  } else if (["25", "50", "75", "100"].includes(String(mode))) {
    printZoomMode = "fixed";
    printZoomPercent = parseInt(mode, 10);
  } else {
    printZoomMode = "fit";
  }

  const preset = document.getElementById("print-zoom-preset");
  if (preset) preset.value = printZoomMode === "fixed" ? String(printZoomPercent) : printZoomMode;

  const range = document.getElementById("print-zoom-range");
  if (range) range.value = String(printZoomPercent);
  const label = document.getElementById("print-zoom-label");
  if (label) label.textContent = printZoomMode === "fit" ? "Fit" : `${printZoomPercent}%`;

  applyPrintZoom();
}

function adjustPrintZoom(delta) {
  const base = printZoomMode === "fit" ? 100 : printZoomPercent;
  setPrintZoom("free", base + delta);
  const preset = document.getElementById("print-zoom-preset");
  if (preset) preset.value = "free";
}

function togglePrintZoomPanel() {
  if (window.matchMedia("(min-width: 1101px)").matches) return;

  const panel = document.getElementById("print-zoom-panel");
  const toggle = document.getElementById("print-zoom-toggle");
  if (!panel || !toggle) return;

  const isOpen = panel.classList.toggle("open");
  toggle.setAttribute("aria-expanded", String(isOpen));
  toggle.setAttribute("aria-label", isOpen ? "ปิดแว่นขยาย" : "เปิดแว่นขยาย");
}

function applyPrintZoom() {
  const frames = document.querySelectorAll(".sticker-page-zoom-frame");
  if (!frames.length) return;

  const preview = document.querySelector(".print-wrapper");
  let scale = printZoomPercent / 100;

  if (printZoomMode === "fit") {
    const firstFrame = frames[0];
    const shell = firstFrame.querySelector(".sticker-page-scale-shell");
    const page = shell?.querySelector(".sticker-page");
    if (page) {
      shell.style.transform = "none";
      const pageRect = page.getBoundingClientRect();
      const availableWidth = Math.max(200, (preview?.clientWidth || window.innerWidth) - 64);
      const availableHeight = Math.max(300, window.innerHeight - 220);
      scale = Math.min(availableWidth / pageRect.width, availableHeight / pageRect.height);
      scale = Math.max(0.1, Math.min(2, scale));
    }
  }

  const label = document.getElementById("print-zoom-label");
  if (label) label.textContent = printZoomMode === "fit"
    ? `${Math.round(scale * 100)}%`
    : `${printZoomPercent}%`;

  frames.forEach((frame) => {
    const shell = frame.querySelector(".sticker-page-scale-shell");
    const page = shell?.querySelector(".sticker-page");
    if (!shell || !page) return;

    shell.style.transform = "none";
    const pageRect = page.getBoundingClientRect();
    shell.style.width = `${pageRect.width}px`;
    shell.style.height = `${pageRect.height}px`;
    frame.style.width = `${pageRect.width * scale}px`;
    frame.style.height = `${pageRect.height * scale + 24}px`;
    shell.style.transform = `scale(${scale})`;
  });
}

window.addEventListener("resize", () => {
  if (printZoomMode === "fit") applyPrintZoom();
});

function renderPrintPreview() {
  const container = document.getElementById("print-pages-container");
  if (!container) return;

  const cfg = activeLayoutConfig;
  updateDynamicPrintPageStyle(cfg);
  const offsetX = getPrintOffset("opt-print-offset-x");
  const offsetY = getPrintOffset("opt-print-offset-y");

  const showName = document.getElementById("opt-show-name")?.checked ?? true;
  const showPrice = document.getElementById("opt-show-price")?.checked ?? true;
  const showCode = document.getElementById("opt-show-code")?.checked ?? true;
  const showBorder = document.getElementById("opt-show-border")?.checked ?? true;
  const barHeight = parseInt(document.getElementById("opt-bar-height")?.value || "32", 10);
  const fontSize = parseFloat(document.getElementById("opt-font-size")?.value || "9");

  // Expand selected products into individual sticker queue
  const stickerQueue = [];
  productsState.forEach((p) => {
    if (!p.selected) return;
    const copies = Math.max(1, parseInt(p.copies, 10) || 1);
    for (let i = 0; i < copies; i++) {
      stickerQueue.push(p);
    }
  });

  const perPage = cfg.cols * cfg.rows;
  const totalPages = Math.max(1, Math.ceil(stickerQueue.length / perPage));

  const statsEl = document.getElementById("print-layout-stats");
  if (statsEl) {
    statsEl.textContent = `รวม ${stickerQueue.length.toLocaleString()} ดวง • แบ่งอัตโนมัติ ${totalPages} หน้า (${perPage} ดวง/หน้า)`;
  }
  const dimEl = document.getElementById("print-paper-dim-label");
  if (dimEl) {
    dimEl.textContent = `ขนาดกระดาษ: ${cfg.pageW} × ${cfg.pageH} มม. | ขนาดดวง: ${cfg.labelW} × ${cfg.labelH} มม.`;
  }

  if (stickerQueue.length === 0) {
    container.innerHTML = `
      <div class="bg-white rounded-2xl p-10 text-center text-slate-500 border border-slate-200">
        ยังไม่มีรายการสินค้าที่เลือกพิมพ์ — กลับไปที่แท็บ <strong>1. สร้างบาร์โค้ด</strong> เพื่อเลือกสินค้าก่อนสั่งพิมพ์
      </div>
    `;
    return;
  }

  let pagesHtml = "";
  for (let pageIdx = 0; pageIdx < totalPages; pageIdx++) {
    const start = pageIdx * perPage;
    const pageItems = stickerQueue.slice(start, start + perPage);

    let cellsHtml = "";
    for (let slot = 0; slot < perPage; slot++) {
      const item = pageItems[slot];
      if (!item) {
        // Empty slot filler to keep grid alignment exact
        cellsHtml += `<div class="sticker-cell" style="${getStickerCellStyle(cfg, offsetX, offsetY)}"></div>`;
        continue;
      }

      const nameHtml = showName
        ? `<div class="sticker-name" style="font-size:${fontSize}px;">${escapeHtml(item.name)}</div>`
        : "";

      const codeHtml = showCode
        ? `<span class="sticker-code" style="font-size:${Math.max(6.5, fontSize - 1)}px;">${escapeHtml(item.sku)}</span>`
        : "";

      const priceHtml =
        showPrice && item.price > 0
          ? `<span class="sticker-price" style="font-size:${fontSize}px;">฿${Number(item.price).toLocaleString()}</span>`
          : "";

      const metaHtml =
        codeHtml || priceHtml
          ? `<div class="sticker-meta">${codeHtml}${priceHtml}</div>`
          : "";

      cellsHtml += `
        <div class="sticker-cell ${showBorder ? "with-border" : ""}"
             style="${getStickerCellStyle(cfg, offsetX, offsetY)}">
          ${nameHtml}
          <svg class="sticker-barcode-svg" data-code="${escapeHtml(item.sku)}" data-h="${barHeight}"></svg>
          ${metaHtml}
        </div>
      `;
    }

    pagesHtml += `
      <div class="sticker-page-zoom-frame">
        <div class="sticker-page-scale-shell">
          <div class="relative">
            <div class="no-print sticker-page-badge">แผ่นที่ ${pageIdx + 1} / ${totalPages} (${pageItems.length} ดวง)</div>
            <div class="sticker-page"
                 style="${getStickerPageStyle(cfg)}">
              ${cellsHtml}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  container.innerHTML = pagesHtml;

  // Render SVGs inside sticker cells
  container.querySelectorAll(".sticker-barcode-svg").forEach((svg) => {
    const h = parseInt(svg.dataset.h || "32", 10);
    renderBarcodeSvgElement(svg, svg.dataset.code, currentBarcodeFormat, h, 1.35, false);
  });
  applyPrintZoom();
}

function triggerPrintStickers() {
  renderPrintPreview();
  setTimeout(() => {
    window.print();
  }, 150);
}

function triggerTestPrint() {
  const container = document.getElementById("print-pages-container");
  const originalHtml = container.innerHTML;
  const cfg = activeLayoutConfig;
  const offsetX = getPrintOffset("opt-print-offset-x");
  const offsetY = getPrintOffset("opt-print-offset-y");
  const totalSlots = cfg.cols * cfg.rows;

  updateDynamicPrintPageStyle(cfg);
  container.innerHTML = `
    <div class="sticker-page" style="${getStickerPageStyle(cfg)}">
      ${Array.from({ length: totalSlots }, (_, index) => `
        <div class="sticker-cell with-border sticker-test-cell"
             style="${getStickerCellStyle(cfg, offsetX, offsetY)}">
          <span>TEST ${index + 1}</span>
        </div>
      `).join("")}
    </div>
  `;

  let restored = false;
  const restorePreview = () => {
    if (restored) return;
    restored = true;
    window.removeEventListener("afterprint", restorePreview);
    container.innerHTML = originalHtml;
  };
  window.addEventListener("afterprint", restorePreview);
  setTimeout(() => {
    try {
      window.print();
    } finally {
      restorePreview();
    }
  }, 150);
}
