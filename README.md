git add index.html css js sample-data README.md .gitignore
git commit -m "Add Barcode Studio app"
git push -u origin main# Barcode Studio & Sales Analytics

เว็บแอปพลิเคชันสำหรับ **แปลง SKU แบบชุดพร้อมพรีวิวและตรวจสอบ**, **สร้างบาร์โค้ดหลายรายการพร้อมกัน**, **จัดหน้ากระดาษพิมพ์สติกเกอร์อัตโนมัติ (A4 ไดคัท & สติกเกอร์ความร้อนแบบม้วน)** และ **Dashboard วิเคราะห์ยอดขายจากไฟล์ Excel / Google Sheets** ออกแบบโครงสร้างไฟล์ให้เปิดแก้ไขใน **VS Code** และ Deploy ขึ้น **GitHub Pages** ได้ทันทีโดยไม่ต้อง Build

### แปลง SKU แบบชุด

กด **แปลง SKU แบบชุด** เพื่อเติม Prefix/Suffix หรือค้นหาและแทนที่ข้อความใน SKU ทุกแถว ดูตัวอย่างก่อนยืนยันได้ ระบบตรวจ SKU ซ้ำและความถูกต้องตามรูปแบบบาร์โค้ดที่เลือก และจะไม่ให้ใช้การเปลี่ยนแปลงหรือ Export จนกว่าจะแก้รายการที่ผิด

### Preset กระดาษ A4

มี preset ตามขนาดในตารางกระดาษ ได้แก่ Avery L7654, ตราช้าง 18-039, Avery L7651, Avery L7159, Avery L7160 และสติกเกอร์ A4 แบบไม่ไดคัท 40 ดวง/แผ่น ปรับชดเชยแนวนอน/แนวตั้งได้ตั้งแต่ -10 ถึง +10 มม. และพิมพ์แผ่นทดสอบได้ ก่อนพิมพ์จริงให้เลือก **Actual size / 100%** และทดลองพิมพ์บนกระดาษธรรมดาเพื่อตรวจแนวกับช่องสติกเกอร์ก่อน

### นำเข้าและ Export SKU

หน้าแอปเริ่มต้นโดยไม่มีข้อมูลสินค้าและยอดขาย ตัวอย่างสินค้าจะอยู่เฉพาะในไฟล์ตัวอย่างที่ผู้ใช้เลือกดาวน์โหลด ระบบใช้รูปแบบตัวเลขของเซลล์ Excel เพื่อรักษาเลขศูนย์นำหน้าเมื่อมีการกำหนดรูปแบบไว้ หาก Excel เก็บ SKU เป็นตัวเลขแบบทั่วไป ระบบจะแจ้งเตือน เพราะเลขศูนย์ที่ถูกตัดออกไปแล้วไม่สามารถกู้คืนได้เอง เลือก Export ได้ทั้งรายการหรือเฉพาะรายการที่ติ๊กไว้ และย้อนการแปลง SKU ครั้งล่าสุดได้ในเซสชันปัจจุบัน

---

## โครงสร้างโปรเจกต์ (Project Structure)

```text
barcode-studio/
├── index.html                  # หน้าหลักของเว็บแอป (UI & Modals)
├── css/
│   └── styles.css              # สไตล์จัดหน้าสติกเกอร์และ @media print
├── js/
│   ├── config.js               # ตั้งค่าขนาดสติกเกอร์มาตรฐาน (Presets) และข้อมูลตัวอย่าง
│   ├── storage.js              # ระบบบันทึกข้อมูลลง LocalStorage และ Export Excel
│   ├── importer.js             # ระบบอ่านไฟล์ Excel (.xlsx/.csv) และดึงข้อมูลจาก Google Sheets
│   ├── barcode.js              # ระบบสร้างบาร์โค้ดหลายชุด และคำนวณแบ่งหน้ากระดาษพิมพ์อัตโนมัติ
│   ├── dashboard.js            # ระบบคำนวณ KPI และวาดกราฟวิเคราะห์ยอดขาย (Chart.js)
│   └── app.js                  # ตัวควบคุมหน้าจอ (Tabs, Events, Toast)
├── sample-data/
│   ├── sample_products.xlsx    # ไฟล์ตัวอย่างรายชื่อสินค้าสำหรับทดสอบสร้างบาร์โค้ด
│   └── sample_sales.xlsx       # ไฟล์ตัวอย่างรายการขายสำหรับทดสอบ Dashboard
└── README.md
```

---

## วิธีเปิดทดสอบใน VS Code

1. แตกไฟล์ ZIP และเปิดโฟลเดอร์ `barcode-studio` ด้วย **Visual Studio Code**
2. ติดตั้ง Extension ชื่อ **Live Server** (หากยังไม่มี)
3. คลิกขวาที่ไฟล์ `index.html` แล้วเลือก **Open with Live Server** (หรือกดปุ่ม `Go Live` มุมขวาล่าง)

---

## จุดที่สามารถปรับแต่งโค้ดได้ง่าย

- **เพิ่มขนาดสติกเกอร์มาตรฐานของร้าน:** แก้ไขที่ไฟล์ `js/config.js` ในตัวแปร `STICKER_PRESETS` (กำหนด `pageW`, `pageH`, `cols`, `rows`, `labelW`, `labelH` เป็นหน่วยมิลลิเมตร)
- **ปรับรูปแบบหัวคอลัมน์ Excel ที่รองรับ:** แก้ไขที่ไฟล์ `js/importer.js` ในฟังก์ชัน `mapRowsToProducts()` และ `mapRowsToSales()`
- **Export รายการสินค้า:** ไฟล์ Excel จะมีทั้งข้อมูลสินค้าและรูปภาพบาร์โค้ดในแต่ละแถว
- **ปรับสีธีมหลักของเว็บ:** แก้ไขค่า `colors.brand` ในส่วน `<script>` ของไฟล์ `index.html`

---

## วิธี Deploy ขึ้น GitHub Pages (ให้ผู้ใช้กดลิงก์ใช้งานได้ทันที)

1. สร้าง Repository ใหม่บน GitHub (เช่น `barcode-studio`)
2. Push โค้ดทั้งหมดในโฟลเดอร์นี้ขึ้น GitHub:
   ```bash
   git init
   git add .
   git commit -m "Initial commit: Barcode Studio & Sales Analytics"
   git branch -M main
   git remote add origin https://github.com/<USERNAME>/<REPO_NAME>.git
   git push -u origin main
   ```
3. ไปที่หน้า Repository บน GitHub > แท็บ **Settings** > เมนูด้านซ้ายเลือก **Pages**
4. ในหัวข้อ **Build and deployment > Branch** เลือก `main` และโฟลเดอร์ `/ (root)` แล้วกด **Save**
5. รอประมาณ 1–2 นาที GitHub จะสร้างลิงก์ `https://<USERNAME>.github.io/<REPO_NAME>/` ให้ส่งต่อให้ผู้ใช้งานกดเปิดใช้ได้ทันทีโดยไม่ต้องติดตั้งโปรแกรมหรือฟอนต์ใดๆ
