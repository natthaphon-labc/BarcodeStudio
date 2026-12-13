/**
 * Excel (.xlsx, .xls, .csv) & Google Sheets Importer
 * รองรับการตรวจจับชื่อคอลัมน์ภาษาไทยและภาษาอังกฤษอัตโนมัติ
 */

function normalizeHeader(str) {
  return String(str || "")
    .trim()
    .toLowerCase()
    .replace(/[\s_\-\.]+/g, "");
}

function findMatchingKey(rowKeys, candidates) {
  for (const cand of candidates) {
    const found = rowKeys.find((k) => normalizeHeader(k) === cand);
    if (found) return found;
  }
  for (const cand of candidates) {
    const found = rowKeys.find((k) => normalizeHeader(k).includes(cand));
    if (found) return found;
  }
  return null;
}

const SKU_IMPORT_HEADER_CANDIDATES = [
  "sku", "barcode", "code", "itemcode", "productcode", "รหัสสินค้า", "บาร์โค้ด", "รหัสบาร์โค้ด", "รหัส"
];

function getFormattedCellValue(row, key) {
  const formattedValue = row.__formattedValues?.[key];
  return formattedValue !== undefined ? formattedValue : row[key];
}

function countUnformattedNumericSkuRows(rows) {
  if (!rows || rows.length === 0) return 0;
  const keys = Object.keys(rows[0]);
  const skuKey = findMatchingKey(keys, SKU_IMPORT_HEADER_CANDIDATES) || keys[0];

  return rows.filter((row) => {
    if (typeof row[skuKey] !== "number") return false;
    const formattedSku = String(getFormattedCellValue(row, skuKey) ?? "");
    return !formattedSku.startsWith("0");
  }).length;
}

/**
 * Parse raw sheet rows into Product objects
 */
function mapRowsToProducts(rows) {
  if (!rows || rows.length === 0) return [];
  const keys = Object.keys(rows[0]);

  const skuKey = findMatchingKey(keys, SKU_IMPORT_HEADER_CANDIDATES) || keys[0];

  const nameKey = findMatchingKey(keys, [
    "productname", "name", "title", "itemname", "description", "ชื่อสินค้า", "รายการสินค้า", "รายการ", "สินค้า"
  ]) || keys[1] || keys[0];

  const catKey = findMatchingKey(keys, [
    "category", "cat", "group", "type", "หมวดหมู่", "ประเภท"
  ]);

  const priceKey = findMatchingKey(keys, [
    "price", "unitprice", "retailprice", "ราคา", "ราคาขาย"
  ]);

  const copiesKey = findMatchingKey(keys, [
    "copies", "qty", "quantity", "printqty", "count", "จำนวนพิมพ์", "จำนวนดวง", "จำนวน"
  ]);

  const mapped = [];
  rows.forEach((r, idx) => {
    const skuValue = getFormattedCellValue(r, skuKey);
    const rawSku = skuValue !== undefined && skuValue !== null ? String(skuValue).trim() : "";
    const rawName = r[nameKey] !== undefined && r[nameKey] !== null ? String(r[nameKey]).trim() : "";
    if (!rawSku && !rawName) return;

    const sku = rawSku || `ITEM-${String(idx + 1).padStart(4, "0")}`;
    const name = rawName || sku;
    const category = catKey && r[catKey] ? String(r[catKey]).trim() : "ทั่วไป";
    const price = priceKey && !isNaN(parseFloat(r[priceKey])) ? parseFloat(r[priceKey]) : 0;
    const copies = copiesKey && parseInt(r[copiesKey], 10) > 0 ? parseInt(r[copiesKey], 10) : 1;

    mapped.push({
      id: `imp_${Date.now()}_${idx}`,
      selected: true,
      sku,
      name,
      category,
      price,
      copies,
    });
  });

  return mapped;
}

/**
 * Parse raw sheet rows into Sales objects
 */
function mapRowsToSales(rows) {
  if (!rows || rows.length === 0) return [];
  const keys = Object.keys(rows[0]);

  const dateKey = findMatchingKey(keys, [
    "date", "saledate", "orderdate", "createdat", "วันที่", "วันที่ขาย", "วันเดือนปี"
  ]);
  const skuKey = findMatchingKey(keys, [
    "sku", "barcode", "code", "productcode", "รหัสสินค้า", "บาร์โค้ด", "รหัส"
  ]);
  const nameKey = findMatchingKey(keys, [
    "productname", "name", "item", "title", "ชื่อสินค้า", "รายการสินค้า", "สินค้า"
  ]) || keys[0];
  const catKey = findMatchingKey(keys, [
    "category", "cat", "group", "หมวดหมู่", "ประเภท"
  ]);
  const qtyKey = findMatchingKey(keys, [
    "qty", "quantity", "units", "sold", "amount", "จำนวน", "จำนวนขาย", "ชิ้น"
  ]);
  const priceKey = findMatchingKey(keys, [
    "unitprice", "price", "ราคาต่อหน่วย", "ราคา"
  ]);
  const totalKey = findMatchingKey(keys, [
    "total", "revenue", "sales", "subtotal", "nettotal", "ยอดรวม", "ยอดขาย", "รวมเงิน", "เป็นเงิน"
  ]);

  const mapped = [];
  rows.forEach((r, idx) => {
    const name = nameKey && r[nameKey] ? String(r[nameKey]).trim() : "";
    const skuValue = skuKey ? getFormattedCellValue(r, skuKey) : "";
    const sku = skuValue ? String(skuValue).trim() : `SKU-${idx + 1}`;
    if (!name && !skuKey) return;

    let dateStr = "2026-12-01";
    if (dateKey && r[dateKey] !== undefined && r[dateKey] !== null) {
      const rawDate = r[dateKey];
      if (typeof rawDate === "number") {
        // Excel serial date conversion
        const parsed = XLSX.SSF.parse_date_code(rawDate);
        if (parsed) {
          dateStr = `${parsed.y}-${String(parsed.m).padStart(2, "0")}-${String(parsed.d).padStart(2, "0")}`;
        }
      } else {
        const s = String(rawDate).trim();
        // Handle DD/MM/YYYY or YYYY-MM-DD
        if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(s)) {
          const [d, m, y] = s.split("/");
          const year = parseInt(y, 10) > 2400 ? parseInt(y, 10) - 543 : parseInt(y, 10);
          dateStr = `${year}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
        } else if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
          dateStr = s.slice(0, 10);
        }
      }
    }

    const qty = qtyKey && !isNaN(parseFloat(r[qtyKey])) ? parseFloat(r[qtyKey]) : 1;
    const price = priceKey && !isNaN(parseFloat(r[priceKey])) ? parseFloat(r[priceKey]) : 0;
    let total = totalKey && !isNaN(parseFloat(r[totalKey])) ? parseFloat(r[totalKey]) : 0;
    if (total === 0 && price > 0) total = qty * price;

    mapped.push({
      date: dateStr,
      sku,
      name: name || sku,
      category: catKey && r[catKey] ? String(r[catKey]).trim() : "ทั่วไป",
      qty,
      price: price || (qty > 0 ? total / qty : 0),
      total,
    });
  });

  return mapped;
}

/**
 * Read workbook ArrayBuffer and return JSON rows of first sheet
 */
function parseWorkbookBuffer(arrayBuffer) {
  const wb = XLSX.read(arrayBuffer, { type: "array", cellNF: true, raw: true });
  const firstSheetName = wb.SheetNames[0];
  const ws = wb.Sheets[firstSheetName];
  if (!ws || !ws["!ref"]) return [];

  const range = XLSX.utils.decode_range(ws["!ref"]);
  const matrix = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "", blankrows: true });
  if (matrix.length === 0) return [];

  const usedHeaders = new Set();
  const headers = matrix[0].map((value) => {
    const base = String(value || "").trim() || "__EMPTY";
    let header = base;
    let suffix = 1;
    while (usedHeaders.has(header)) {
      header = `${base}_${suffix++}`;
    }
    usedHeaders.add(header);
    return header;
  });

  return matrix.slice(1).map((cells, rowIndex) => {
    if (!cells.some((value) => value !== "" && value !== null && value !== undefined)) return null;

    const row = {};
    const formattedValues = {};
    const worksheetRow = range.s.r + rowIndex + 1;
    headers.forEach((header, columnIndex) => {
      const value = cells[columnIndex] ?? "";
      row[header] = value;

      if (typeof value === "number") {
        const address = XLSX.utils.encode_cell({
          r: worksheetRow,
          c: range.s.c + columnIndex,
        });
        const cell = ws[address];
        if (cell) formattedValues[header] = cell.w || XLSX.utils.format_cell(cell);
      }
    });

    Object.defineProperty(row, "__formattedValues", { value: formattedValues });
    return row;
  }).filter(Boolean);
}

/**
 * Extract Spreadsheet ID & GID from Google Sheets URL and fetch workbook
 */
async function fetchGoogleSheetRows(url) {
  const trimmed = (url || "").trim();
  if (!trimmed) throw new Error("กรุณาวางลิงก์ Google Sheets ก่อนกดดึงข้อมูล");

  const idMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (!idMatch) {
    throw new Error("รูปแบบลิงก์ Google Sheets ไม่ถูกต้อง (ต้องมี /spreadsheets/d/...)");
  }

  const sheetId = idMatch[1];
  const gidMatch = trimmed.match(/[#&?]gid=([0-9]+)/);
  const gidParam = gidMatch ? `&gid=${gidMatch[1]}` : "";
  const exportUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=xlsx${gidParam}`;

  const response = await fetch(exportUrl);
  if (!response.ok) {
    throw new Error("ไม่สามารถเข้าถึงไฟล์ได้ กรุณาตรวจสอบว่าตั้งค่าแชร์เป็น 'ทุกคนที่มีลิงก์สามารถดูได้' แล้ว");
  }
  const buffer = await response.arrayBuffer();
  return parseWorkbookBuffer(buffer);
}
