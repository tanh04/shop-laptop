/**
 * Script tạo tài khoản admin: admin@gmail.com / 123456
 * Chạy từ thư mục backend: npx tsx scripts/create-admin.ts
 */
import bcrypt from 'bcryptjs';
import { dbPool } from '../src/services/db';

const EMAIL = 'admin@gmail.com';
const PASSWORD = '123456';
const NAME = 'Admin';

async function main() {
  const hash = await bcrypt.hash(PASSWORD, 10);
  const [rows] = await dbPool.query(
    'SELECT id, role FROM users WHERE email = ? LIMIT 1',
    [EMAIL]
  );
  const existing = Array.isArray(rows) && rows.length > 0 ? (rows as { id: number; role: string }[])[0] : null;

  if (existing) {
    await dbPool.query(
      'UPDATE users SET name = ?, password_hash = ?, role = ?, status = 1 WHERE id = ?',
      [NAME, hash, 'admin', existing.id]
    );
    console.log('Đã cập nhật tài khoản admin:', EMAIL);
  } else {
    await dbPool.query(
      `INSERT INTO users (name, email, password_hash, role, phone, status, created_at)
       VALUES (?, ?, ?, 'admin', NULL, 1, NOW())`,
      [NAME, EMAIL, hash]
    );
    console.log('Đã tạo tài khoản admin:', EMAIL);
  }
  console.log('Đăng nhập: email =', EMAIL, ', mật khẩu =', PASSWORD);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
