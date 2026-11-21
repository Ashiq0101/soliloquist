#!/usr/bin/env tsx
/**
 * scripts/ocr.ts — Phase 1, Step 1 & 2
 *
 * For each of the 25 PDFs in Data/:
 *   1. Convert each PDF page to a PNG image at 250 dpi using pdftoppm
 *   2. OCR each image with Tesseract
 *   3. Join pages in order → save to data/raw-txt/01.txt ... 25.txt
 *
 * Run: npx tsx scripts/ocr.ts
 *
 * Requirements: pdftoppm and tesseract must be installed and in PATH.
 */

import { execSync } from "child_process";
import fs from "fs";
import path from "path";
import os from "os";

const DATA_DIR = path.join(process.cwd(), "Data");
const OUTPUT_DIR = path.join(process.cwd(), "data", "raw-txt");
const TEMP_DIR = path.join(os.tmpdir(), "soliloquist-ocr");

fs.mkdirSync(OUTPUT_DIR, { recursive: true });
fs.mkdirSync(TEMP_DIR, { recursive: true });

// Find all PDFs named Dialouge1.pdf to Dialouge25.pdf
const pdfs = Array.from({ length: 25 }, (_, i) => ({
  num: i + 1,
  file: path.join(DATA_DIR, `Dialouge${i + 1}.pdf`),
  outFile: path.join(OUTPUT_DIR, String(i + 1).padStart(2, "0") + ".txt"),
}));

for (const { num, file, outFile } of pdfs) {
  if (!fs.existsSync(file)) {
    console.warn(`⚠ Skipping Dialouge${num}.pdf — file not found`);
    continue;
  }

  console.log(`\n📄 Processing Dialouge${num}.pdf...`);

  // 1. Convert PDF pages to PNGs at 250 dpi
  const pagesDir = path.join(TEMP_DIR, `dialouge${num}`);
  fs.mkdirSync(pagesDir, { recursive: true });

  try {
    execSync(
      `pdftoppm -r 250 -png "${file}" "${path.join(pagesDir, "page")}"`,
      { stdio: "inherit" }
    );
  } catch {
    console.error(`✗ pdftoppm failed for Dialouge${num}.pdf`);
    continue;
  }

  // 2. OCR each page with Tesseract
  const pngFiles = fs.readdirSync(pagesDir)
    .filter((f) => f.endsWith(".png"))
    .sort()
    .map((f) => path.join(pagesDir, f));

  if (pngFiles.length === 0) {
    console.error(`✗ No PNG pages generated for Dialouge${num}.pdf`);
    continue;
  }

  let fullText = "";
  for (const png of pngFiles) {
    try {
      const ocrOut = png.replace(".png", "");
      execSync(`tesseract "${png}" "${ocrOut}" --oem 1 --psm 6`, { stdio: "pipe" });
      const pageText = fs.readFileSync(ocrOut + ".txt", "utf8");
      fullText += pageText + "\n";
    } catch {
      console.warn(`  ⚠ OCR failed for page ${path.basename(png)}`);
    }
  }

  // 3. Save joined text
  fs.writeFileSync(outFile, fullText.trim(), "utf8");
  console.log(`  ✓ Saved to ${outFile} (${fullText.length} chars)`);
}

console.log("\n✅ OCR complete. Check data/raw-txt/ for results.");
console.log("   Next: run  npx tsx scripts/parse.ts  to extract messages.");
