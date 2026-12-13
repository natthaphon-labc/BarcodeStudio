/**
 * LocalStorage Persistence & Excel Export Helpers
 */

const STORAGE_KEYS = {
  PRODUCTS: "barcode_studio_products_v1",
  SALES: "barcode_studio_sales_v1",
};

function loadProductsFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PRODUCTS);
    if (!raw) return [...DEFAULT_SAMPLE_PRODUCTS];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [...DEFAULT_SAMPLE_PRODUCTS];
  } catch (e) {
    return [...DEFAULT_SAMPLE_PRODUCTS];
  }
}

function saveProductsToStorage(products) {
  try {
    localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(products));
  } catch (e) {
    console.warn("Storage save failed:", e);
  }
}

function loadSalesFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SALES);
    if (!raw) return [...DEFAULT_SAMPLE_SALES];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [...DEFAULT_SAMPLE_SALES];
  } catch (e) {
    return [...DEFAULT_SAMPLE_SALES];
  }
}

function saveSalesToStorage(sales) {
  try {
    localStorage.setItem(STORAGE_KEYS.SALES, JSON.stringify(sales));
  } catch (e) {
    console.warn("Storage save failed:", e);
  }
}

function downloadSampleProductsExcel() {
  const data = DEFAULT_SAMPLE_PRODUCTS.map((p) => ({
    SKU: p.sku,
    Product_Name: p.name,
    Category: p.category,
    Price: p.price,
    Copies: p.copies,
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Products");
  XLSX.writeFile(wb, "sample_products.xlsx");
  showToast("ดาวน์โหลดไฟล์ sample_products.xlsx เรียบร้อยแล้ว", "success");
}

function downloadSampleSalesExcel() {
  const data = DEFAULT_SAMPLE_SALES.map((s) => ({
    Date: s.date,
    SKU: s.sku,
    Product_Name: s.name,
    Category: s.category,
    Qty: s.qty,
    Unit_Price: s.price,
    Total: s.total,
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Sales_Report");
  XLSX.writeFile(wb, "sample_sales.xlsx");
  showToast("ดาวน์โหลดไฟล์ sample_sales.xlsx เรียบร้อยแล้ว", "success");
}
