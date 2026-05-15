/**
 * Gán tên file ảnh (viết tắt từ tên SP) vào cột thumbnail. Lưu chỉ tên file (vd: asus expert.webp).
 * Khớp: tên file = viết tắt tên sản phẩm (expert -> ExpertBook, asus -> ASUS).
 * Chạy từ thư mục backend: npx tsx scripts/assign-product-thumbnails.ts
 */
import fs from 'fs';
import path from 'path';
import { dbPool } from '../src/services/db';
import type { RowDataPacket } from 'mysql2';

const uploadProductsDir = fs.existsSync(path.resolve(process.cwd(), 'dist/uploads/products'))
  ? path.resolve(process.cwd(), 'dist/uploads/products')
  : path.resolve(process.cwd(), '../dist/uploads/products');

function normalize(s: string): string[] {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((t) => t.length > 0);
}

/** File name là viết tắt: mỗi token file khớp token sản phẩm khi pt === ft hoặc pt bắt đầu bằng ft (expert -> expertbook). Không dùng ft.startsWith(pt) để tránh 14s khớp 14. */
function scoreMatch(productTokens: string[], fileNameNoExt: string): number {
  const fileTokens = normalize(fileNameNoExt);
  if (fileTokens.length === 0) return 0;
  let matched = 0;
  for (const ft of fileTokens) {
    const ok = productTokens.some((pt) => pt === ft || pt.startsWith(ft));
    if (ok) matched += 1;
  }
  return matched === fileTokens.length ? fileTokens.length : 0;
}

async function main() {
  if (!fs.existsSync(uploadProductsDir)) {
    console.error('Không tìm thấy thư mục:', uploadProductsDir);
    process.exit(1);
  }

  const files = fs.readdirSync(uploadProductsDir, { withFileTypes: true });
  const imageFiles = files
    .filter((e) => e.isFile() && /\.(jpg|jpeg|png|webp|gif)$/i.test(e.name))
    .map((e) => e.name);

  if (imageFiles.length === 0) {
    console.log('Không có file ảnh nào trong', uploadProductsDir);
    process.exit(0);
  }

  const [rows] = await dbPool.query<RowDataPacket[]>(
    'SELECT id, name, slug FROM products ORDER BY id'
  );
  const products = rows || [];

  if (products.length === 0) {
    console.log('Không có sản phẩm nào trong DB.');
    process.exit(0);
  }

  let matched = 0;
  let assigned = 0;

  for (let i = 0; i < products.length; i++) {
    const p = products[i] as { id: number; name: string; slug: string };
    const productTokens = [
      ...normalize(p.name),
      ...normalize((p.slug || '').replace(/-/g, ' '))
    ];
    const uniqueTokens = [...new Set(productTokens)];

    let bestFile: string | null = null;
    let bestScore = 0;

    for (const file of imageFiles) {
      const nameNoExt = path.basename(file, path.extname(file));
      const score = scoreMatch(uniqueTokens, nameNoExt);
      if (score > bestScore) {
        bestScore = score;
        bestFile = file;
      }
    }

    const thumbnail = bestFile
      ? bestFile
      : imageFiles[i % imageFiles.length];
    if (bestScore > 0) matched += 1;

    await dbPool.query('UPDATE products SET thumbnail = ? WHERE id = ?', [
      thumbnail,
      p.id
    ]);
    assigned += 1;
    console.log(`[${p.id}] ${p.name} -> ${thumbnail}`);
  }

  console.log('\nXong. Đã gán thumbnail cho', assigned, 'sản phẩm (khớp tên:', matched, ')');
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
