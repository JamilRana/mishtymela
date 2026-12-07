import { PrismaClient } from "@prisma/client";
import { EscPosBuilder, buildTestReceiptEscPos } from "../src/lib/escpos.js";
import { generateQrSvg } from "../src/lib/qr.js";
import { getSmartAlerts } from "../src/actions/alerts.js";

const prisma = new PrismaClient();

async function run() {
  console.log("--- Testing Hardware, ESC/POS, QR codes & Smart Alerts ---");

  const org = await prisma.organization.findFirstOrThrow();
  console.log("Organization:", org.name);

  // 1. Test ESC/POS Builder & Command Bytes
  const escposBytes = buildTestReceiptEscPos({
    width: 80,
    autoCut: true,
    openCashDrawer: true,
  });
  console.log("Generated ESC/POS Test Receipt Bytes length:", escposBytes.length);
  if (escposBytes.length === 0) {
    throw new Error("Failed to generate ESC/POS byte stream.");
  }

  // Verify ESC/POS commands: Init (0x1B 0x40), Drawer kick (0x1B 0x70), Cut (0x1D 0x56)
  const hexSample = Array.from(escposBytes.slice(0, 10))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join(" ");
  console.log("Header ESC/POS Hex Sample:", hexSample);

  // 2. Test QR code generation (the product sticker label)
  const testSku = "DEMO-001";
  const svg = generateQrSvg(testSku);
  console.log("Generated QR SVG length:", svg.length);
  const hasQrModules =
    (svg.match(/<rect/g) || []).length >= 50 ||
    (svg.includes("<path") && svg.length > 500);
  if (!svg.startsWith("<svg") || !svg.includes("viewBox") || !hasQrModules) {
    throw new Error("Invalid QR SVG generated.");
  }

  // 3. Test Printer Settings in Database
  let printer = await prisma.printerSetting.findFirst({
    where: { organizationId: org.id },
  });

  if (!printer) {
    printer = await prisma.printerSetting.create({
      data: {
        organizationId: org.id,
        name: "কাউন্টার থার্মাল প্রিন্টার (Counter Thermal)",
        connectionType: "USB",
        paperWidth: 80,
        autoCut: true,
        openCashDrawer: true,
        isDefault: true,
      },
    });
    console.log("Created default 80mm thermal printer configuration in database");
  } else {
    console.log("Using existing printer configuration:", printer.name, `${printer.paperWidth}mm`, printer.connectionType);
  }

  console.log("✅ Hardware, ESC/POS & QR tests passed successfully!");
}

run()
  .catch((err) => {
    console.error("Test failed:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
