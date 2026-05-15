import { Request, Response } from 'express';
import { RowDataPacket } from 'mysql2';
import fs from 'fs';
import path from 'path';
import { dbPool } from '../services/db';

type ProductRow = RowDataPacket & {
  id: number;
  name: string;
  slug: string;
  brand_name: string;
  category_name: string;
  price: number;
  sale_price: number | null;
  stock: number;
  thumbnail: string | null;
  description?: string | null;
  cpu?: string | null;
  ram?: string | null;
  storage?: string | null;
  display?: string | null;
  camera?: string | null;
  ports?: string | null;
  weight?: string | null;
  os?: string | null;
  battery?: string | null;
};

// Thư mục chứa ảnh sản phẩm build sẵn
// Thư mục chứa ảnh sản phẩm build sẵn
// Mặc định: dist/uploads/products (giống code gốc)
// Nếu bạn muốn đổi thư mục, chỉ cần di chuyển ảnh sang đúng đường dẫn này.
const uploadProductsDir = path.resolve(process.cwd(), 'dist/uploads/products');

const normalizeText = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\.[^/.]+$/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const getLocalProductImages = () => {
  try {
    return fs
      .readdirSync(uploadProductsDir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && /\.(jpg|jpeg|png|webp)$/i.test(entry.name))
      .map((entry) => entry.name);
  } catch {
    return [];
  }
};

const selectBestImageBySlug = (files: string[], slug: string, name: string) => {
  const slugTokens = normalizeText(slug).split(' ').filter((token) => token.length > 1);
  const nameTokens = normalizeText(name).split(' ').filter((token) => token.length > 1);
  const targetTokens = [...new Set([...slugTokens, ...nameTokens])];

  let bestFile = '';
  let bestScore = 0;

  for (const file of files) {
    const normalizedFile = normalizeText(file);
    const score = targetTokens.reduce((total, token) => {
      if (normalizedFile.includes(token)) {
        return total + 1;
      }
      return total;
    }, 0);

    if (score > bestScore) {
      bestScore = score;
      bestFile = file;
    }
  }

  return bestScore >= 2 ? bestFile : '';
};

const resolveThumbnailUrl = (
  req: Request,
  files: string[],
  thumbnail: string | null,
  slug: string,
  name: string
) => {
  const baseUrl = `${req.protocol}://${req.get('host')}/uploads/products`;

  const imageName = thumbnail?.split('/').pop() ?? '';
  const exactLocalImage = files.find((file) => file.toLowerCase() === imageName.toLowerCase());
  if (exactLocalImage) {
    return `${baseUrl}/${encodeURIComponent(exactLocalImage)}`;
  }

  const bestMatchedImage = selectBestImageBySlug(files, slug, name);
  if (bestMatchedImage) {
    return `${baseUrl}/${encodeURIComponent(bestMatchedImage)}`;
  }

  return '';
};

export const getProducts = async (req: Request, res: Response) => {
  try {
    const [rows] = await dbPool.query<ProductRow[]>(`
      SELECT
        p.id,
        p.name,
        p.slug,
        b.name AS brand_name,
        c.name AS category_name,
        p.price,
        p.sale_price,
        p.thumbnail
      FROM products p
      LEFT JOIN brands b ON b.id = p.brand_id
      LEFT JOIN categories c ON c.id = p.category_id
      WHERE p.status = 1 AND p.stock > 0
      ORDER BY p.id ASC
    `);

    const localProductImages = getLocalProductImages();

    const data = rows.map((product) => {
      const resolved = resolveThumbnailUrl(
        req,
        localProductImages,
        product.thumbnail,
        product.slug,
        product.name
      );

      // Nếu không tìm thấy ảnh local thì dùng lại URL thumbnail từ database (có thể là link online)
      const safeThumbnail = resolved || (product.thumbnail ?? '');

      return {
        id: product.id,
        name: product.name,
        brand: product.brand_name,
        category: product.category_name,
        price: Number(product.price),
        salePrice: product.sale_price === null ? null : Number(product.sale_price),
        thumbnail: safeThumbnail
      };
    });

    res.json({ data });
  } catch (_error) {
    res.status(500).json({ message: 'Không thể tải sản phẩm từ database.' });
  }
};

export const getProductDetail = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isFinite(id) || id <= 0) {
      return res.status(400).json({ message: 'ID sản phẩm không hợp lệ.' });
    }

    const [rows] = await dbPool.query<ProductRow[]>(
      `
      SELECT
        p.id,
        p.name,
        p.slug,
        b.name AS brand_name,
        c.name AS category_name,
        p.price,
        p.sale_price,
        p.stock,
        p.thumbnail,
        p.description,
        p.cpu,
        p.ram,
        p.storage,
        p.display,
        p.camera,
        p.ports,
        p.weight,
        p.os,
        p.battery
      FROM products p
      LEFT JOIN brands b ON b.id = p.brand_id
      LEFT JOIN categories c ON c.id = p.category_id
      WHERE p.id = ?
      LIMIT 1
    `,
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: 'Không tìm thấy sản phẩm.' });
    }

    const product = rows[0];
    if (Number(product.stock ?? 0) <= 0) {
      return res.status(404).json({ message: 'Không tìm thấy sản phẩm.' });
    }
    const localProductImages = getLocalProductImages();

    const resolved = resolveThumbnailUrl(
      req,
      localProductImages,
      product.thumbnail,
      product.slug,
      product.name
    );

    const safeThumbnail = resolved || (product.thumbnail ?? '');

    const data = {
      id: product.id,
      name: product.name,
      brand: product.brand_name,
      category: product.category_name,
      price: Number(product.price),
      salePrice: product.sale_price === null ? null : Number(product.sale_price),
      stock: Number(product.stock ?? 0),
      thumbnail: safeThumbnail,
      description: product.description ?? null,
      specs: {
        'CPU': product.cpu ?? null,
        'RAM': product.ram ?? null,
        'Ổ cứng': product.storage ?? null,
        'Màn hình': product.display ?? null,
        'Camera': product.camera ?? null,
        'Cổng kết nối': product.ports ?? null,
        'Trọng lượng': product.weight ?? null,
        'Hệ điều hành': product.os ?? null,
        'Pin': product.battery ?? null
      }
    };

    res.json({ data });
  } catch (_error) {
    res.status(500).json({ message: 'Không thể tải chi tiết sản phẩm.' });
  }
};

type ReviewRow = RowDataPacket & {
  stars: number;
  content: string;
  created_at: Date | string;
  user_name: string | null;
};

export const getProductReviews = async (req: Request, res: Response) => {
  try {
    const productId = Number(req.params.id);
    if (!Number.isFinite(productId) || productId <= 0) {
      return res.status(400).json({ message: 'ID sản phẩm không hợp lệ.' });
    }

    const [rows] = await dbPool.query<ReviewRow[]>(
      `SELECT r.stars, r.content, r.created_at, u.name AS user_name
       FROM reviews r
       LEFT JOIN users u ON u.id = r.user_id
       WHERE r.product_id = ?
       ORDER BY r.created_at DESC`,
      [productId]
    );

    const list = (rows || []).map((r) => ({
      stars: Number(r.stars),
      content: r.content ?? '',
      createdAt: r.created_at,
      userName: r.user_name ?? 'Khách'
    }));

    const total = list.length;
    const averageStars = total > 0
      ? Math.round((list.reduce((s, r) => s + r.stars, 0) / total) * 10) / 10
      : 0;

    return res.json({ data: { list, averageStars, total } });
  } catch (e) {
    console.error('getProductReviews:', e);
    return res.status(500).json({ message: 'Không thể tải đánh giá.' });
  }
};
