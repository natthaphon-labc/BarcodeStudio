/**
 * LocalStorage Persistence & Excel Export Helpers
 */

const STORAGE_KEYS = {
  PRODUCTS: "barcode_studio_products_v1",
  SALES: "barcode_studio_sales_v1",
  SAMPLE_CLEANUP: "barcode_studio_sample_cleanup_v1",
};

function loadProductsFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PRODUCTS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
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
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

function saveSalesToStorage(sales) {
  try {
    localStorage.setItem(STORAGE_KEYS.SALES, JSON.stringify(sales));
  } catch (e) {
    console.warn("Storage save failed:", e);
  }
}

function getSampleSaleSignature(sale) {
  return JSON.stringify([
    sale.date,
    sale.sku,
    sale.name,
    sale.category,
    sale.qty,
    sale.price,
    sale.total,
  ]);
}

function isDefaultSampleSales(sales) {
  if (sales.length !== DEFAULT_SAMPLE_SALES.length) return false;

  const expectedSignatures = DEFAULT_SAMPLE_SALES.map(getSampleSaleSignature).sort();
  const actualSignatures = sales.map(getSampleSaleSignature).sort();
  return expectedSignatures.every((signature, index) => signature === actualSignatures[index]);
}

function clearLegacySampleData() {
  try {
    if (localStorage.getItem(STORAGE_KEYS.SAMPLE_CLEANUP)) return;

    const rawProducts = localStorage.getItem(STORAGE_KEYS.PRODUCTS);
    if (rawProducts) {
      const savedProducts = JSON.parse(rawProducts);
      if (Array.isArray(savedProducts)) {
        const products = savedProducts.filter((product) =>
          !DEFAULT_SAMPLE_PRODUCTS.some((sample) =>
            product.id === sample.id ||
            (product.sku === sample.sku && product.name === sample.name)
          )
        );
        if (products.length !== savedProducts.length) {
          saveProductsToStorage(products);
        }
      }
    }

    const rawSales = localStorage.getItem(STORAGE_KEYS.SALES);
    if (rawSales) {
      const savedSales = JSON.parse(rawSales);
      if (Array.isArray(savedSales) && isDefaultSampleSales(savedSales)) {
        saveSalesToStorage([]);
      }
    }

    localStorage.setItem(STORAGE_KEYS.SAMPLE_CLEANUP, "done");
  } catch (e) {
    console.warn("Legacy sample data cleanup failed:", e);
  }
}

clearLegacySampleData();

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
