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

  // Group by Product SKU/Name
  const productMap = new Map();
  filtered.forEach((s) => {
    const key = `${s.sku}||${s.name}`;
    if (!productMap.has(key)) {
      productMap.set(key, {
        sku: s.sku,
        name: s.name,
        category: s.category || "ทั่วไป",
        qty: 0,
        total: 0,
      });
    }
    const entry = productMap.get(key);
    entry.qty += Number(s.qty) || 0;
    entry.total += Number(s.total) || 0;
  });

  const productSummary = Array.from(productMap.values()).sort((a, b) => b.total - a.total);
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

function exportSalesSummaryExcel() {
  const filtered = getFilteredSales();
  if (filtered.length === 0) {
    showToast("ไม่มีข้อมูลยอดขายสำหรับ Export", "error");
    return;
  }
  const ws = XLSX.utils.json_to_sheet(filtered);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Sales_Summary");
  XLSX.writeFile(wb, "sales_analytics_export.xlsx");
  showToast("Export รายงานสรุปยอดขายสำเร็จ", "success");
}
