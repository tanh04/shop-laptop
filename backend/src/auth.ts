import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from './config/dotenv';

export type AuthUser = {
  id: number;
  name: string;
  email: string;
  role: string;
  status: number;
};

const auth = (_req: Request, _res: Response, next: NextFunction) => {
  next();
};

export const requireAuth = (req: Request, res: Response, next: NextFunction) => {
  const raw = req.headers.authorization;
  const token = raw?.startsWith('Bearer ') ? raw.slice(7).trim() : null;
  if (!token) {
    return res.status(401).json({ message: 'Vui lòng đăng nhập.' });
  }
  try {
    const decoded = jwt.verify(token, env.jwtSecret) as AuthUser;
    (req as Request & { user: AuthUser }).user = decoded;
    next();
  } catch {
    return res.status(401).json({ message: 'Phiên đăng nhập không hợp lệ.' });
  }
};

export const requireAdmin = (req: Request, res: Response, next: NextFunction) => {
  const user = (req as Request & { user?: AuthUser }).user;
  if (!user) return res.status(401).json({ message: 'Vui lòng đăng nhập.' });
  if (user.role !== 'admin') return res.status(403).json({ message: 'Chỉ quản trị viên mới truy cập được.' });
  next();
};

export default auth;
