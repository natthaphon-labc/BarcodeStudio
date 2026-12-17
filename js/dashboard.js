/**
 * Sales Analytics Dashboard (Excel & Google Sheets Driven)
 */

let salesState = loadSalesFromStorage();
let trendChartInstance = null;
let categoryChartInstance = null;
let topProductsChartInstance = null;

function populateDashboardCategoryOptions() {
  const select = document.getElementById("dash-category-filter");
  if (!select) return;
  const currentVal = select.value;
  const categories = Array.from(new Set(salesState.map((s) => s.category || "ทั่วไป"))).sort();

  select.innerHTML =
    `<option value="ALL">ทุกหมวดหมู่สินค้า (${categories.length})</option>` +
    categories.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");

  if (categories.includes(currentVal)) {
    select.value = currentVal;
  }
}

function resetDashboardFilters() {
  document.getElementById("dash-category-filter").value = "ALL";
  document.getElementById("dash-date-from").value = "";
  document.getElementById("dash-date-to").value = "";
  document.getElementById("dash-table-search").value = "";
  renderDashboard();
}

function clearAllSales() {
  if (!confirm("ต้องการล้างรายการยอดขายทั้งหมดใช่หรือไม่?")) return;
  salesState = [];
  saveSalesToStorage(salesState);
  resetDashboardFilters();
  showToast("ล้างรายการยอดขายเรียบร้อยแล้ว", "info");
}

function getFilteredSales() {
  const cat = document.getElementById("dash-category-filter")?.value || "ALL";
  const dateFrom = document.getElementById("dash-date-from")?.value || "";
  const dateTo = document.getElementById("dash-date-to")?.value || "";

  return salesState.filter((s) => {
    if (cat !== "ALL" && (s.category || "ทั่วไป") !== cat) return false;
    if (dateFrom && s.date < dateFrom) return false;
    if (dateTo && s.date > dateTo) return false;
    return true;
  });
}

function renderDashboard() {
  populateDashboardCategoryOptions();
  const filtered = getFilteredSales();

  // 1. Aggregate KPIs
  const totalRevenue = filtered.reduce((sum, s) => sum + (Number(s.total) || 0), 0);
  const totalUnits = filtered.reduce((sum, s) => sum + (Number(s.qty) || 0), 0);
  const totalTx = filtered.length;
  const avgOrder = totalTx > 0 ? totalRevenue / totalTx : 0;

  const productSummary = getProductSummary(filtered);
  const bestSeller = productSummary[0];

  const dates = filtered.map((s) => s.date).filter(Boolean).sort();
  const dateRangeText = dates.length > 0 ? `${dates[0]} ถึง ${dates[dates.length - 1]}` : "-";

  document.getElementById("kpi-total-revenue").textContent = `฿${totalRevenue.toLocaleString("th-TH", { maximumFractionDigits: 2 })}`;
  document.getElementById("kpi-avg-order").textContent = `เฉลี่ย ฿${avgOrder.toLocaleString("th-TH", { maximumFractionDigits: 0 })} / รายการ`;
  document.getElementById("kpi-total-units").textContent = `${totalUnits.toLocaleString()} ชิ้น`;
  document.getElementById("kpi-unique-skus").textContent = `จากสินค้าทั้งหมด ${productSummary.length} SKU`;
  document.getElementById("kpi-total-tx").textContent = `${totalTx.toLocaleString()} รายการ`;
  document.getElementById("kpi-date-range").textContent = `ช่วงข้อมูล: ${dateRangeText}`;

  if (bestSeller) {
    document.getElementById("kpi-top-product").textContent = bestSeller.name;
    document.getElementById("kpi-top-product-sub").textContent = `ยอดขาย ฿${bestSeller.total.toLocaleString()} (${bestSeller.qty.toLocaleString()} ชิ้น)`;
  } else {
    document.getElementById("kpi-top-product").textContent = "-";
    document.getElementById("kpi-top-product-sub").textContent = "ยอดขาย ฿0 (0 ชิ้น)";
  }

  // 2. Render Charts
  renderTrendChart(filtered);
  renderCategoryChart(filtered);
  renderTopProductsChart(productSummary.slice(0, 10));

  // 3. Render Breakdown Table
  const search = (document.getElementById("dash-table-search")?.value || "").trim().toLowerCase();
  const tableRows = productSummary.filter(
    (p) => p.sku.toLowerCase().includes(search) || p.name.toLowerCase().includes(search)
  );

  const tbody = document.getElementById("dash-product-table-body");
  if (tableRows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="py-8 text-center text-slate-400">ไม่พบข้อมูลยอดขายตามเงื่อนไขที่เลือก</td></tr>`;
  } else {
    tbody.innerHTML = tableRows
      .map(
        (p, idx) => `
      <tr class="hover:bg-slate-50">
        <td class="py-2 px-3 text-center font-mono text-slate-500">${idx + 1}</td>
        <td class="py-2 px-3 font-mono font-semibold text-slate-700">${escapeHtml(p.sku)}</td>
        <td class="py-2 px-3 font-medium text-slate-800">${escapeHtml(p.name)}</td>
        <td class="py-2 px-3 text-slate-500">${escapeHtml(p.category)}</td>
        <td class="py-2 px-3 text-right font-mono">${p.qty.toLocaleString()}</td>
        <td class="py-2 px-3 text-right font-mono font-semibold text-emerald-700">฿${p.total.toLocaleString()}</td>
      </tr>
    `
      )
      .join("");
  }
}

function renderTrendChart(filtered) {
  const ctx = document.getElementById("chart-sales-trend");
  if (!ctx) return;

  const dailyMap = new Map();
  filtered.forEach((s) => {
    const d = s.date || "ไม่ระบุวันที่";
    dailyMap.set(d, (dailyMap.get(d) || 0) + (Number(s.total) || 0));
  });

  const sortedDates = Array.from(dailyMap.keys()).sort();
  const values = sortedDates.map((d) => dailyMap.get(d));

  if (trendChartInstance) trendChartInstance.destroy();
  trendChartInstance = new Chart(ctx, {
    type: "bar",
    data: {
      labels: sortedDates,
      datasets: [
        {
          label: "ยอดขายรายวัน (บาท)",
          data: values,
          backgroundColor: "rgba(30, 91, 115, 0.85)",
          borderColor: "#133a4a",
          borderWidth: 1,
          borderRadius: 6,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        y: { beginAtZero: true },
      },
    },
  });
}

function renderCategoryChart(filtered) {
  const ctx = document.getElementById("chart-category-share");
  if (!ctx) return;

  const catMap = new Map();
  filtered.forEach((s) => {
    const c = s.category || "ทั่วไป";
    catMap.set(c, (catMap.get(c) || 0) + (Number(s.total) || 0));
  });

  const labels = Array.from(catMap.keys());
  const data = labels.map((l) => catMap.get(l));

  if (categoryChartInstance) categoryChartInstance.destroy();
  categoryChartInstance = new Chart(ctx, {
    type: "doughnut",
    data: {
      labels,
      datasets: [
        {
          data,
          backgroundColor: ["#1e5b73", "#2f6f4e", "#d97706", "#6366f1", "#0ea5e9", "#64748b"],
          borderWidth: 2,
          borderColor: "#ffffff",
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: "bottom", labels: { boxWidth: 12, font: { size: 11 } } },
      },
    },
  });
}

function renderTopProductsChart(topList) {
  const ctx = document.getElementById("chart-top-products");
  if (!ctx) return;

  const labels = topList.map((p) => (p.name.length > 22 ? p.name.slice(0, 22) + "…" : p.name));
  const data = topList.map((p) => p.total);

  if (topProductsChartInstance) topProductsChartInstance.destroy();
  topProductsChartInstance = new Chart(ctx, {
    type: "bar",
    data: {
      labels,
      datasets: [
        {
          label: "ยอดขายรวม (บาท)",
          data,
          backgroundColor: "rgba(47, 111, 78, 0.85)",
          borderRadius: 5,
        },
      ],
    },
    options: {
      indexAxis: "y",
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { beginAtZero: true },
      },
    },
  });
}

function getProductSummary(sales) {
  const productMap = new Map();
  sales.forEach((sale) => {
    const key = `${sale.sku}||${sale.name}`;
    if (!productMap.has(key)) {
      productMap.set(key, {
        sku: sale.sku,
        name: sale.name,
        category: sale.category || "ทั่วไป",
        qty: 0,
        total: 0,
      });
    }
    const entry = productMap.get(key);
    entry.qty += Number(sale.qty) || 0;
    entry.total += Number(sale.total) || 0;
  });

  return Array.from(productMap.values()).sort((a, b) => b.total - a.total);
}

async function createDashboardImageCanvas() {
  const report = document.getElementById("dashboard-export-area");
  if (!report || document.getElementById("tab-dashboard")?.classList.contains("hidden")) {
    throw new Error("กรุณาเปิดหน้า Dashboard ก่อนส่งออก");
  }
  if (!window.html2canvas) {
    throw new Error("โหลดเครื่องมือสร้างภาพไม่สำเร็จ กรุณารีเฟรชหน้าแล้วลองใหม่");
  }

  await document.fonts.ready;
  const categorySelect = document.getElementById("dash-category-filter");
  const category = categorySelect?.value === "ALL"
    ? "ทุกหมวดหมู่"
    : categorySelect?.selectedOptions[0]?.textContent || "ทุกหมวดหมู่";
  const dateFrom = document.getElementById("dash-date-from")?.value;
  const dateTo = document.getElementById("dash-date-to")?.value;
  const period = dateFrom || dateTo
    ? `${dateFrom || "เริ่มต้น"} ถึง ${dateTo || "ปัจจุบัน"}`
    : document.getElementById("kpi-date-range")?.textContent.replace("ช่วงข้อมูล: ", "") || "-";
  const subtitle = document.getElementById("dashboard-export-subtitle");
  if (subtitle) {
    subtitle.textContent = `หมวดหมู่: ${category} • ช่วงข้อมูล: ${period} • สร้างเมื่อ ${new Date().toLocaleString("th-TH")}`;
  }

  return window.html2canvas(report, {
    backgroundColor: "#f5f7fb",
    scale: 2,
    useCORS: true,
    logging: false,
    windowWidth: Math.max(window.innerWidth, 1440),
    onclone: (clonedDocument) => {
      const clonedReport = clonedDocument.getElementById("dashboard-export-area");
      if (clonedReport) {
        clonedReport.style.width = "1440px";
        clonedReport.style.maxWidth = "1440px";
        clonedReport.style.margin = "0 auto";
      }

      const heading = clonedDocument.getElementById("dashboard-export-heading");
      if (heading) heading.classList.remove("hidden");

      const tableContainer = clonedDocument.getElementById("dash-table-container");
      if (tableContainer) {
        tableContainer.style.maxHeight = "none";
        tableContainer.style.height = "auto";
        tableContainer.style.overflow = "visible";
        tableContainer.style.flex = "none";
      }

      const tableHeader = tableContainer?.querySelector("thead");
      if (tableHeader) tableHeader.style.position = "static";

      const bestSeller = clonedDocument.getElementById("kpi-top-product");
      if (bestSeller) {
        bestSeller.style.whiteSpace = "normal";
        bestSeller.style.overflow = "visible";
        bestSeller.style.textOverflow = "clip";
      }
    },
  });
}

function downloadDashboardFile(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function exportDashboardImage() {
  const button = document.getElementById("btn-export-dashboard-image");
  if (button) button.disabled = true;
  try {
    const canvas = await createDashboardImageCanvas();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("ไม่สามารถสร้างไฟล์ภาพได้");

    downloadDashboardFile(blob, `sales-dashboard-${new Date().toISOString().slice(0, 10)}.png`);
    showToast("ดาวน์โหลดภาพ Dashboard สำเร็จ", "success");
  } catch (error) {
    console.error("Dashboard image export failed:", error);
    showToast(`ดาวน์โหลดภาพ Dashboard ไม่สำเร็จ: ${error.message}`, "error");
  } finally {
    if (button) button.disabled = false;
  }
}

async function exportDashboardExcel() {
  const button = document.getElementById("btn-export-dashboard-excel");
  if (button) button.disabled = true;
  try {
    if (!window.ExcelJS) throw new Error("โหลดไลบรารีสำหรับสร้างไฟล์ Excel ไม่สำเร็จ");

    const canvas = await createDashboardImageCanvas();
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Dashboard", {
      views: [{ showGridLines: false }],
      pageSetup: { orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    });
    const imageId = workbook.addImage({
      base64: canvas.toDataURL("image/png"),
      extension: "png",
    });
    const imageWidth = 1200;
    const imageHeight = Math.round((canvas.height / canvas.width) * imageWidth);
    worksheet.addImage(imageId, {
      tl: { col: 0, row: 0 },
      ext: { width: imageWidth, height: imageHeight },
    });

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    downloadDashboardFile(blob, `sales-dashboard-${new Date().toISOString().slice(0, 10)}.xlsx`);
    showToast("Export ภาพ Dashboard ลง Excel สำเร็จ", "success");
  } catch (error) {
    console.error("Dashboard Excel export failed:", error);
    showToast(`Export ภาพ Dashboard ลง Excel ไม่สำเร็จ: ${error.message}`, "error");
  } finally {
    if (button) button.disabled = false;
  }
}

function exportSalesSummaryExcel() {
  const filtered = getFilteredSales();
  if (filtered.length === 0) {
    showToast("ไม่มีข้อมูลยอดขายสำหรับ Export", "error");
    return;
  }
  const summary = getProductSummary(filtered).map((product) => ({
    SKU: product.sku,
    Product_Name: product.name,
    Category: product.category,
    Qty: product.qty,
    Total: product.total,
  }));
  const ws = XLSX.utils.json_to_sheet(summary);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Sales_Summary");
  XLSX.writeFile(wb, "sales_summary_export.xlsx");
  showToast("Export รายงานสรุปยอดขายสำเร็จ", "success");
}
