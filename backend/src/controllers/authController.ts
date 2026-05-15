import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import nodemailer from 'nodemailer';
import { RowDataPacket } from 'mysql2';
import { dbPool } from '../services/db';
import { env } from '../config/dotenv';

type UserRow = RowDataPacket & {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  role: string;
  phone: string | null;
  avatar: string | null;
  status: number;
};

type VerifyRow = RowDataPacket & {
  token: string;
  user_id: number;
  expires_at: Date;
  consumed_at: Date | null;
};

const mailTransporter = nodemailer.createTransport({
  host: env.mailHost,
  port: env.mailPort,
  secure: false,
  auth: {
    user: env.mailUser,
    pass: env.mailPassword
  }
});

const ensureVerificationTable = async () => {
  await dbPool.query(`
    CREATE TABLE IF NOT EXISTS email_verifications (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      user_id BIGINT UNSIGNED NOT NULL,
      token VARCHAR(255) NOT NULL UNIQUE,
      expires_at DATETIME NOT NULL,
      consumed_at DATETIME NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
};

const signAuthToken = (user: Pick<UserRow, 'id' | 'name' | 'email' | 'role' | 'status'>) => {
  return jwt.sign(
    {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      status: user.status
    },
    env.jwtSecret,
    { expiresIn: '7d' }
  );
};

const sendVerificationEmail = async (email: string, name: string, token: string) => {
  if (!env.mailHost || !env.mailUser || !env.mailPassword || !env.mailFromAddress) {
    throw new Error('Thiếu cấu hình Gmail SMTP trong file .env backend.');
  }

  const verifyUrl = `${env.frontendUrl}/verify-email?token=${encodeURIComponent(token)}`;

  await mailTransporter.sendMail({
    from: `"${env.mailFromName}" <${env.mailFromAddress}>`,
    to: email,
    subject: 'Xác nhận tài khoản Shop Máy Tính',
    html: `
      <div style="font-family: Arial, Helvetica, sans-serif; line-height: 1.5; color: #111827;">
        <h2>Xác nhận email đăng ký</h2>
        <p>Xin chào ${name},</p>
        <p>Bạn vừa đăng ký tài khoản tại Shop Máy Tính. Vui lòng bấm vào nút bên dưới để kích hoạt tài khoản:</p>
        <p>
          <a href="${verifyUrl}" style="display: inline-block; background: #2563eb; color: #ffffff; padding: 10px 14px; border-radius: 6px; text-decoration: none; font-weight: 600;">
            Xác nhận email
          </a>
        </p>
        <p>Liên kết có hiệu lực trong 24 giờ.</p>
      </div>
    `
  });
};

export const register = async (req: Request, res: Response) => {
  try {
    await ensureVerificationTable();

    const { name, email, password, phone } = req.body as {
      name?: string;
      email?: string;
      password?: string;
      phone?: string;
    };

    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Vui lòng nhập đủ tên, email và mật khẩu.' });
    }

    if (password.length < 6) {
      return res.status(400).json({ message: 'Mật khẩu phải có ít nhất 6 ký tự.' });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const [existingRows] = await dbPool.query<UserRow[]>(
      'SELECT id FROM users WHERE email = ? LIMIT 1',
      [normalizedEmail]
    );

    if (existingRows.length > 0) {
      return res.status(409).json({ message: 'Email đã tồn tại.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const [insertResult] = await dbPool.query(
      'INSERT INTO users (name, email, password_hash, role, phone, status, created_at) VALUES (?, ?, ?, ?, ?, ?, NOW())',
      [name.trim(), normalizedEmail, passwordHash, 'customer', phone?.trim() || null, 1]
    );

    const userId = Number((insertResult as { insertId: number }).insertId);
    const verifyToken = jwt.sign({ userId, email: normalizedEmail, action: 'verify-email' }, env.jwtSecret, {
      expiresIn: '24h'
    });

    await dbPool.query(
      'INSERT INTO email_verifications (user_id, token, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 24 HOUR))',
      [userId, verifyToken]
    );

    try {
      await sendVerificationEmail(normalizedEmail, name.trim(), verifyToken);
    } catch (mailError) {
      await dbPool.query('DELETE FROM email_verifications WHERE token = ?', [verifyToken]);
      await dbPool.query('DELETE FROM users WHERE id = ?', [userId]);
      return res.status(500).json({ message: (mailError as Error).message || 'Gửi mail xác nhận thất bại.' });
    }

    return res.status(201).json({
      message: 'Đăng ký thành công. Vui lòng kiểm tra email để xác nhận tài khoản.'
    });
  } catch (registerError) {
    console.error('Register error:', registerError);
    return res.status(500).json({ message: 'Không thể đăng ký tài khoản.' });
  }
};

export const verifyEmail = async (req: Request, res: Response) => {
  try {
    await ensureVerificationTable();

    const token = String(req.query.token ?? '').trim();

    if (!token) {
      return res.status(400).json({ message: 'Thiếu token xác minh.' });
    }

    const [rows] = await dbPool.query<VerifyRow[]>(
      'SELECT user_id, token, expires_at, consumed_at FROM email_verifications WHERE token = ? LIMIT 1',
      [token]
    );

    if (rows.length === 0) {
      return res.status(400).json({ message: 'Token không hợp lệ.' });
    }

    const verification = rows[0];

    if (verification.consumed_at) {
      return res.json({ message: 'Tài khoản đã được xác thực trước đó. Bạn có thể đăng nhập.' });
    }

    if (new Date(verification.expires_at).getTime() < Date.now()) {
      return res.status(400).json({ message: 'Token đã hết hạn.' });
    }

    try {
      jwt.verify(token, env.jwtSecret);
    } catch {
      return res.status(400).json({ message: 'Token không hợp lệ hoặc đã hết hạn.' });
    }

    await dbPool.query('UPDATE users SET status = 1 WHERE id = ?', [verification.user_id]);
    await dbPool.query('UPDATE email_verifications SET consumed_at = NOW() WHERE token = ?', [token]);

    return res.json({ message: 'Xác minh email thành công. Bạn có thể đăng nhập.' });
  } catch (verifyError) {
    console.error('Verify email error:', verifyError);
    return res.status(500).json({ message: 'Không thể xác minh email.' });
  }
};

function getAuthUser(req: Request): { id: number; name: string; email: string; role: string; status: number } {
  const user = (req as Request & { user: { id: number; name: string; email: string; role: string; status: number } }).user;
  if (!user) throw new Error('Unauthorized');
  return user;
}

export const getProfile = async (req: Request, res: Response) => {
  try {
    const authUser = getAuthUser(req);
    const [rows] = await dbPool.query<UserRow[]>(
      'SELECT id, name, email, role, phone, avatar, status FROM users WHERE id = ? LIMIT 1',
      [authUser.id]
    );
    if (rows.length === 0) return res.status(404).json({ message: 'Không tìm thấy tài khoản.' });
    const u = rows[0];
    let emailVerified = true;
    try {
      const [verifyRows] = await dbPool.query<RowDataPacket[]>(
        'SELECT consumed_at FROM email_verifications WHERE user_id = ? ORDER BY id DESC LIMIT 1',
        [u.id]
      );
      emailVerified = verifyRows.length === 0 || verifyRows[0].consumed_at != null;
    } catch {
      // Bảng có thể chưa tồn tại → coi như đã xác thực
    }
    return res.json({
      data: {
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        phone: u.phone ?? '',
        avatar: u.avatar ?? '',
        status: u.status,
        email_verified: !!emailVerified
      }
    });
  } catch (e) {
    if ((e as Error).message === 'Unauthorized') return res.status(401).json({ message: 'Vui lòng đăng nhập.' });
    console.error('getProfile:', e);
    return res.status(500).json({ message: 'Không thể tải thông tin tài khoản.' });
  }
};

export const updateProfile = async (req: Request, res: Response) => {
  try {
    const authUser = getAuthUser(req);
    const { name, phone, avatar } = req.body as { name?: string; phone?: string; avatar?: string };

    const nameTrim = typeof name === 'string' ? name.trim() : '';
    const phoneTrim = typeof phone === 'string' ? phone.trim() : '';
    const avatarVal = typeof avatar === 'string' ? avatar.trim() || null : null;

    if (!nameTrim) return res.status(400).json({ message: 'Vui lòng nhập họ tên!' });
    if (!phoneTrim) return res.status(400).json({ message: 'Vui lòng nhập số điện thoại!' });

    await dbPool.query(
      'UPDATE users SET name = ?, phone = ?, avatar = ? WHERE id = ?',
      [nameTrim, phoneTrim, avatarVal, authUser.id]
    );

    const [rows] = await dbPool.query<UserRow[]>(
      'SELECT id, name, email, role, phone, avatar, status FROM users WHERE id = ? LIMIT 1',
      [authUser.id]
    );
    const u = rows[0];
    return res.json({
      message: 'Cập nhật thông tin cá nhân thành công.',
      data: {
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        phone: u.phone ?? '',
        avatar: u.avatar ?? '',
        status: u.status
      }
    });
  } catch (e) {
    if ((e as Error).message === 'Unauthorized') return res.status(401).json({ message: 'Vui lòng đăng nhập.' });
    console.error('updateProfile:', e);
    return res.status(500).json({ message: 'Không thể cập nhật thông tin.' });
  }
};

export const login = async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body as { email?: string; password?: string };

    if (!email || !password) {
      return res.status(400).json({ message: 'Vui lòng nhập email và mật khẩu.' });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const [rows] = await dbPool.query<UserRow[]>(
      'SELECT id, name, email, password_hash, role, phone, avatar, status FROM users WHERE email = ? LIMIT 1',
      [normalizedEmail]
    );

    if (rows.length === 0) {
      return res.status(401).json({ message: 'Email hoặc mật khẩu không đúng.' });
    }

    const user = rows[0];

    const validPassword = await bcrypt.compare(password, user.password_hash);
    if (!validPassword) {
      return res.status(401).json({ message: 'Email hoặc mật khẩu không đúng.' });
    }

    if (Number(user.status) !== 1) {
      return res.status(403).json({ message: 'Tài khoản đã bị khóa.' });
    }

    let emailVerified = true;
    try {
      const [verifyRows] = await dbPool.query<RowDataPacket[]>(
        'SELECT consumed_at FROM email_verifications WHERE user_id = ? ORDER BY id DESC LIMIT 1',
        [user.id]
      );
      emailVerified = verifyRows.length === 0 || verifyRows[0].consumed_at != null;
    } catch {
      // Bảng có thể chưa tồn tại → coi như đã xác thực
    }

    const token = signAuthToken(user);

    return res.json({
      message: 'Đăng nhập thành công.',
      data: {
        token,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          phone: user.phone ?? '',
          avatar: user.avatar ?? '',
          status: user.status,
          email_verified: !!emailVerified
        }
      }
    });
  } catch (loginError) {
    console.error('Login error:', loginError);
    return res.status(500).json({ message: 'Không thể đăng nhập.' });
  }
};
