import { Request, Response } from 'express';
import { RowDataPacket } from 'mysql2';
import { dbPool } from '../services/db';
import { createMoMoPayment, verifyMoMoIpnSignature } from '../services/momoService';
import { env } from '../config/dotenv';
import { requireAuth } from '../auth';

const SHIPPING_FEE = 30000;

type AddressRow = RowDataPacket & {
  id: number;
  user_id: number;
  receiver_name: string;
  phone: string;
  province: string;
  ward: string;
  detail: string | null;
  created_at: Date;
};

type OrderRow = RowDataPacket & {
  id: number;
  code: string;
  status: string;
  total: number;
  shipping_fee: number;
  grand_total: number;
  payment_method: string;
  payment_status: string;
  created_at: Date;
};

type OrderItemRow = RowDataPacket & {
  id: number;
  product_id: number;
  price: number;
  quantity: number;
  subtotal: number;
  product_name: string | null;
  thumbnail: string | null;
  brand_name: string | null;
};

function getAuthUser(req: Request): { id: number; name: string; email: string; phone?: string } {
  const user = (req as Request & { user: { id: number; name: string; email: string; phone?: string } }).user;
  if (!user) throw new Error('Unauthorized');
  return user;
}

export const getOrders = async (req: Request, res: Response) => {
  try {
    const user = getAuthUser(req);
    const [rows] = await dbPool.query<OrderRow[]>(
      `SELECT id, code, status, total, shipping_fee, grand_total, payment_method, payment_status, created_at
       FROM orders WHERE user_id = ? ORDER BY created_at DESC`,
      [user.id]
    );
    return res.json({ data: rows || [] });
  } catch (e) {
    if ((e as Error).message === 'Unauthorized') return res.status(401).json({ message: 'Vui lòng đăng nhập.' });
    console.error('getOrders:', e);
    return res.status(500).json({ message: 'Không thể tải đơn hàng.' });
  }
};

type OrderWithAddressRow = OrderRow & {
  receiver_name: string;
  phone: string;
  province: string;
  ward: string;
  detail: string | null;
  user_email: string;
};

export const getOrderById = async (req: Request, res: Response) => {
  try {
    const user = getAuthUser(req);
    const orderId = Number((req.params as { id?: string }).id);
    if (!orderId) return res.status(400).json({ message: 'Thiếu mã đơn.' });

    const [orderRows] = await dbPool.query<OrderWithAddressRow[]>(
      `SELECT o.id, o.code, o.status, o.total, o.shipping_fee, o.grand_total, o.payment_method, o.payment_status, o.created_at,
        a.receiver_name, a.phone, a.province, a.ward, a.detail, u.email AS user_email
       FROM orders o
       LEFT JOIN addresses a ON a.id = o.address_id
       LEFT JOIN users u ON u.id = o.user_id
       WHERE o.id = ? AND o.user_id = ? LIMIT 1`,
      [orderId, user.id]
    );
    if (orderRows.length === 0) return res.status(404).json({ message: 'Không tìm thấy đơn hàng.' });

    const [itemRows] = await dbPool.query<OrderItemRow[]>(
      `SELECT oi.id, oi.product_id, oi.price, oi.quantity, oi.subtotal,
        p.name AS product_name, p.thumbnail, b.name AS brand_name
       FROM order_items oi
       LEFT JOIN products p ON p.id = oi.product_id
       LEFT JOIN brands b ON b.id = p.brand_id
       WHERE oi.order_id = ?
       ORDER BY oi.id`,
      [orderId]
    );

    const row = orderRows[0];
    const shipping_address = [row.detail, row.ward, row.province].filter(Boolean).join(', ') || '';
    const order = {
      id: row.id,
      code: row.code,
      status: row.status,
      total: row.total,
      shipping_fee: row.shipping_fee,
      grand_total: row.grand_total,
      payment_method: row.payment_method,
      payment_status: row.payment_status,
      created_at: row.created_at,
      receiver_name: row.receiver_name || '',
      phone: row.phone || '',
      shipping_address,
      email: row.user_email || ''
    };
    const items = (itemRows || []).map((r) => ({
      id: r.id,
      product_id: r.product_id,
      price: r.price,
      quantity: r.quantity,
      subtotal: r.subtotal,
      product_name: r.product_name || 'Sản phẩm',
      thumbnail: r.thumbnail,
      brand_name: r.brand_name
    }));

    return res.json({
      data: {
        ...order,
        items
      }
    });
  } catch (e) {
    if ((e as Error).message === 'Unauthorized') return res.status(401).json({ message: 'Vui lòng đăng nhập.' });
    console.error('getOrderById:', e);
    return res.status(500).json({ message: 'Không thể tải chi tiết đơn hàng.' });
  }
};

export const cancelOrder = async (req: Request, res: Response) => {
  try {
    const user = getAuthUser(req);
    const orderId = Number((req.params as { id?: string }).id);
    if (!orderId) return res.status(400).json({ message: 'Thiếu mã đơn.' });

    const [orderRows] = await dbPool.query<OrderRow[]>(
      'SELECT id, status FROM orders WHERE id = ? AND user_id = ? LIMIT 1',
      [orderId, user.id]
    );
    if (orderRows.length === 0) return res.status(404).json({ message: 'Không tìm thấy đơn hàng.' });

    if (orderRows[0].status !== 'pending') {
      return res.status(400).json({ message: 'Hủy đơn hàng thất bại. Đơn đã được xác nhận hoặc đã xử lý.' });
    }

    await dbPool.query("UPDATE orders SET status = 'cancelled' WHERE id = ?", [orderId]);
    const [items] = await dbPool.query<RowDataPacket[]>(
      'SELECT product_id, quantity FROM order_items WHERE order_id = ?',
      [orderId]
    );
    for (const row of items) {
      await dbPool.query(
        'UPDATE products SET stock = stock + ? WHERE id = ?',
        [Number(row.quantity), row.product_id]
      );
    }
    return res.json({ message: 'Đã hủy đơn hàng.', data: { status: 'cancelled' } });
  } catch (e) {
    if ((e as Error).message === 'Unauthorized') return res.status(401).json({ message: 'Vui lòng đăng nhập.' });
    console.error('cancelOrder:', e);
    return res.status(500).json({ message: 'Hủy đơn hàng thất bại.' });
  }
};

export const postOrderReview = async (req: Request, res: Response) => {
  try {
    const user = getAuthUser(req);
    const orderId = Number((req.params as { id?: string }).id);
    const { productId, stars, content } = req.body as { productId?: number; stars?: number; content?: string };

    if (!orderId || !productId) return res.status(400).json({ message: 'Thiếu mã đơn hoặc sản phẩm.' });
    if (stars == null || stars < 1 || stars > 5) {
      return res.status(400).json({ message: 'Vui lòng điền đầy đủ thông tin đánh giá và số sao đánh giá.' });
    }
    if (!content || !String(content).trim()) {
      return res.status(400).json({ message: 'Vui lòng điền đầy đủ thông tin đánh giá và số sao đánh giá.' });
    }

    const [orderRows] = await dbPool.query<OrderRow[]>(
      'SELECT id, status FROM orders WHERE id = ? AND user_id = ? LIMIT 1',
      [orderId, user.id]
    );
    if (orderRows.length === 0) return res.status(404).json({ message: 'Không tìm thấy đơn hàng.' });
    if (orderRows[0].status !== 'completed') {
      return res.status(400).json({ message: 'Chỉ có thể đánh giá đơn hàng đã hoàn thành.' });
    }

    const [itemRows] = await dbPool.query<RowDataPacket[]>(
      'SELECT product_id FROM order_items WHERE order_id = ? AND product_id = ?',
      [orderId, productId]
    );
    if (itemRows.length === 0) return res.status(400).json({ message: 'Sản phẩm không thuộc đơn hàng này.' });

    await dbPool.query(
      `INSERT INTO reviews (user_id, order_id, product_id, stars, content, created_at)
       VALUES (?, ?, ?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE stars = VALUES(stars), content = VALUES(content)`,
      [user.id, orderId, productId, stars, String(content).trim()]
    );
    return res.status(201).json({ message: 'Đánh giá đã được gửi.', data: { productId, stars, content: String(content).trim() } });
  } catch (e) {
    if ((e as Error).message === 'Unauthorized') return res.status(401).json({ message: 'Vui lòng đăng nhập.' });
    console.error('postOrderReview:', e);
    return res.status(500).json({ message: 'Gửi đánh giá thất bại.' });
  }
};

export const getOrderReviews = async (req: Request, res: Response) => {
  try {
    const user = getAuthUser(req);
    const orderId = Number((req.params as { id?: string }).id);
    if (!orderId) return res.status(400).json({ message: 'Thiếu mã đơn.' });

    const [orderRows] = await dbPool.query<OrderRow[]>(
      'SELECT id FROM orders WHERE id = ? AND user_id = ? LIMIT 1',
      [orderId, user.id]
    );
    if (orderRows.length === 0) return res.status(404).json({ message: 'Không tìm thấy đơn hàng.' });

    const [rows] = await dbPool.query<RowDataPacket[]>(
      'SELECT product_id, stars, content, created_at FROM reviews WHERE order_id = ?',
      [orderId]
    );
    return res.json({ data: rows || [] });
  } catch (e) {
    if ((e as Error).message === 'Unauthorized') return res.status(401).json({ message: 'Vui lòng đăng nhập.' });
    console.error('getOrderReviews:', e);
    return res.status(500).json({ message: 'Không thể tải đánh giá.' });
  }
};

export const getAddresses = async (req: Request, res: Response) => {
  try {
    const user = getAuthUser(req);
    const [rows] = await dbPool.query<AddressRow[]>(
      'SELECT id, user_id, receiver_name, phone, province, ward, detail, created_at FROM addresses WHERE user_id = ? ORDER BY id DESC',
      [user.id]
    );
    return res.json({ data: rows || [] });
  } catch (e) {
    if ((e as Error).message === 'Unauthorized') return res.status(401).json({ message: 'Vui lòng đăng nhập.' });
    console.error('getAddresses:', e);
    return res.status(500).json({ message: 'Không thể tải địa chỉ.' });
  }
};

export const postAddress = async (req: Request, res: Response) => {
  try {
    const user = getAuthUser(req);
    const { receiver_name, phone, province, ward, detail } = req.body as {
      receiver_name?: string;
      phone?: string;
      province?: string;
      ward?: string;
      detail?: string;
    };

    if (!receiver_name?.trim() || !phone?.trim() || !province?.trim() || !ward?.trim()) {
      return res.status(400).json({ message: 'Vui lòng nhập đủ: Họ tên, SĐT, Tỉnh/TP, Phường/Xã.' });
    }

    const [result] = await dbPool.query(
      `INSERT INTO addresses (user_id, receiver_name, phone, province, ward, detail) VALUES (?, ?, ?, ?, ?, ?)`,
      [user.id, receiver_name.trim(), phone.trim(), province.trim(), ward.trim(), detail?.trim() || null]
    );

    const insertId = (result as { insertId: number }).insertId;
    const [rows] = await dbPool.query<AddressRow[]>(
      'SELECT id, user_id, receiver_name, phone, province, ward, detail, created_at FROM addresses WHERE id = ?',
      [insertId]
    );
    return res.status(201).json({ data: rows[0] });
  } catch (e) {
    if ((e as Error).message === 'Unauthorized') return res.status(401).json({ message: 'Vui lòng đăng nhập.' });
    console.error('postAddress:', e);
    return res.status(500).json({ message: 'Không thể thêm địa chỉ.' });
  }
};

export const createOrder = async (req: Request, res: Response) => {
  try {
    const user = getAuthUser(req);

    const [userRows] = await dbPool.query<RowDataPacket[]>(
      'SELECT status FROM users WHERE id = ? LIMIT 1',
      [user.id]
    );
    if (userRows.length === 0 || Number(userRows[0].status) !== 1) {
      return res.status(403).json({ message: 'Tài khoản đã bị khóa. Bạn không thể đặt hàng.' });
    }

    try {
      const [verifyRows] = await dbPool.query<RowDataPacket[]>(
        'SELECT consumed_at FROM email_verifications WHERE user_id = ? ORDER BY id DESC LIMIT 1',
        [user.id]
      );
      if (verifyRows.length > 0 && verifyRows[0].consumed_at == null) {
        return res.status(403).json({ message: 'Vui lòng xác thực email trước khi đặt hàng. Kiểm tra hộp thư (hoặc spam).' });
      }
    } catch {
      // Bảng có thể chưa tồn tại → cho phép đặt hàng
    }

    const { addressId, paymentMethod, items } = req.body as {
      addressId?: number;
      paymentMethod?: string;
      items?: Array<{ productId: number; price: number; quantity: number }>;
    };
    const voucherCodeRaw = (req.body as { voucherCode?: string }).voucherCode;
    const voucherCode = typeof voucherCodeRaw === 'string' ? voucherCodeRaw.trim().toUpperCase() : '';

    if (!addressId || !paymentMethod || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'Thiếu địa chỉ, phương thức thanh toán hoặc sản phẩm.' });
    }

    if (!['cod', 'momo'].includes(paymentMethod)) {
      return res.status(400).json({ message: 'Phương thức thanh toán không hợp lệ.' });
    }

    const [addrRows] = await dbPool.query<AddressRow[]>(
      'SELECT id FROM addresses WHERE id = ? AND user_id = ?',
      [addressId, user.id]
    );
    if (addrRows.length === 0) {
      return res.status(400).json({ message: 'Địa chỉ không hợp lệ.' });
    }

    for (const it of items) {
      if (!it.price || !it.quantity || it.quantity < 1) {
        return res.status(400).json({ message: 'Dữ liệu sản phẩm không hợp lệ.' });
      }
      const [prodRows] = await dbPool.query<RowDataPacket[]>(
        'SELECT name, stock FROM products WHERE id = ? AND status = 1 LIMIT 1',
        [it.productId]
      );
      if (prodRows.length === 0) {
        return res.status(400).json({ message: 'Sản phẩm không tồn tại hoặc đã ngừng bán.' });
      }
      const stock = Number(prodRows[0].stock ?? 0);
      const productName = String(prodRows[0].name ?? 'Sản phẩm');
      if (it.quantity > stock) {
        return res.status(400).json({
          message: stock === 0
            ? `Sản phẩm "${productName}" đã hết hàng.`
            : `Sản phẩm "${productName}" không đủ số lượng. Tồn kho còn ${stock} sản phẩm.`
        });
      }
    }

    let total = 0;
    for (const it of items) {
      total += it.price * it.quantity;
    }

    // ---- Voucher (áp dụng trên tổng tạm tính) ----
    let discountAmount = 0;
    if (voucherCode) {
      // đảm bảo có cột để lưu voucher (nếu DB chưa có)
      try {
        await dbPool.query(
          `ALTER TABLE orders
           ADD COLUMN voucher_code VARCHAR(50) NULL,
           ADD COLUMN discount_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
           ADD COLUMN voucher_used TINYINT(1) NOT NULL DEFAULT 0`
        );
      } catch {
        // ignore
      }

      const [vRows] = await dbPool.query<RowDataPacket[]>(
        'SELECT code, expiry_date, quantity, discount_type, discount_value FROM vouchers WHERE code = ? LIMIT 1',
        [voucherCode]
      );
      if (vRows.length === 0) return res.status(400).json({ message: 'Voucher không tồn tại.' });
      const v = vRows[0];
      const qty = Number(v.quantity ?? 0);
      if (qty <= 0) return res.status(400).json({ message: 'Voucher đã hết lượt sử dụng.' });
      if (v.expiry_date) {
        const exp = new Date(String(v.expiry_date).slice(0, 10) + 'T23:59:59');
        if (exp.getTime() < Date.now()) return res.status(400).json({ message: 'Voucher đã hết hạn.' });
      }

      const type = v.discount_type === 'fixed' ? 'fixed' : 'percent';
      const val = Number(v.discount_value ?? 0);
      discountAmount =
        type === 'percent'
          ? Math.max(0, Math.min(total, (total * Math.min(100, Math.max(0, val))) / 100))
          : Math.max(0, Math.min(total, val));
      discountAmount = Math.round(discountAmount);
    }

    const totalAfterDiscount = Math.max(0, total - discountAmount);
    const grandTotal = totalAfterDiscount + SHIPPING_FEE;
    const orderCode = `ORD${Date.now()}`;

    if (paymentMethod === 'momo') {
      let payUrl: string;
      try {
        const result = await createMoMoPayment({
          orderCode,
          amount: grandTotal,
          orderInfo: `Thanh toán đơn hàng ${orderCode}`,
          userEmail: user.email,
          userName: user.name,
          userPhone: user.phone
        });
        payUrl = result.payUrl;
      } catch (momoErr) {
        console.error('MoMo create error:', momoErr);
        return res.status(502).json({
          message: (momoErr as Error).message || 'Tạo link thanh toán MoMo thất bại.'
        });
      }

      const [orderResult] = await dbPool.query(
        `INSERT INTO orders (user_id, address_id, code, status, total, shipping_fee, grand_total, payment_method, payment_status, created_at)
         VALUES (?, ?, ?, 'pending', ?, ?, ?, 'momo', 'unpaid', NOW())`,
        [user.id, addressId, orderCode, totalAfterDiscount, SHIPPING_FEE, grandTotal]
      );
      const orderId = (orderResult as { insertId: number }).insertId;

      if (voucherCode) {
        await dbPool.query(
          'UPDATE orders SET voucher_code = ?, discount_amount = ?, voucher_used = 0 WHERE id = ?',
          [voucherCode, discountAmount, orderId]
        );
      }

      for (const it of items) {
        const subtotal = it.price * it.quantity;
        await dbPool.query(
          'INSERT INTO order_items (order_id, product_id, price, quantity, subtotal) VALUES (?, ?, ?, ?, ?)',
          [orderId, it.productId, it.price, it.quantity, subtotal]
        );
        await dbPool.query('UPDATE products SET stock = stock - ? WHERE id = ?', [it.quantity, it.productId]);
      }
      await dbPool.query(
        `INSERT INTO payments (order_id, provider, amount, status, raw_response, created_at) VALUES (?, 'momo', ?, 'pending', ?, NOW())`,
        [orderId, grandTotal, JSON.stringify({ payUrl, requestId: orderCode })]
      );

      const order = {
        id: orderId,
        code: orderCode,
        total: totalAfterDiscount,
        shipping_fee: SHIPPING_FEE,
        grand_total: grandTotal,
        payment_method: 'momo',
        payment_status: 'unpaid'
      };
      return res.status(201).json({ data: { order, payUrl } });
    }

    const [orderResult] = await dbPool.query(
      `INSERT INTO orders (user_id, address_id, code, status, total, shipping_fee, grand_total, payment_method, payment_status, created_at)
       VALUES (?, ?, ?, 'pending', ?, ?, ?, 'cod', 'unpaid', NOW())`,
      [user.id, addressId, orderCode, totalAfterDiscount, SHIPPING_FEE, grandTotal]
    );
    const orderId = (orderResult as { insertId: number }).insertId;

    if (voucherCode) {
      await dbPool.query(
        'UPDATE orders SET voucher_code = ?, discount_amount = ?, voucher_used = 1 WHERE id = ?',
        [voucherCode, discountAmount, orderId]
      );
      await dbPool.query(
        'UPDATE vouchers SET quantity = quantity - 1 WHERE code = ? AND quantity > 0',
        [voucherCode]
      );
    }

    for (const it of items) {
      const subtotal = it.price * it.quantity;
      await dbPool.query(
        'INSERT INTO order_items (order_id, product_id, price, quantity, subtotal) VALUES (?, ?, ?, ?, ?)',
        [orderId, it.productId, it.price, it.quantity, subtotal]
      );
      await dbPool.query('UPDATE products SET stock = stock - ? WHERE id = ?', [it.quantity, it.productId]);
    }

    const order = {
      id: orderId,
      code: orderCode,
      total: totalAfterDiscount,
      shipping_fee: SHIPPING_FEE,
      grand_total: grandTotal,
      payment_method: 'cod',
      payment_status: 'unpaid'
    };
    return res.status(201).json({ data: { order } });
  } catch (e) {
    if ((e as Error).message === 'Unauthorized') return res.status(401).json({ message: 'Vui lòng đăng nhập.' });
    console.error('createOrder:', e);
    return res.status(500).json({ message: 'Không thể tạo đơn hàng.' });
  }
};

/** Cập nhật trạng thái đơn MoMo khi user quay về từ redirect: resultCode=0 → đã thanh toán, resultCode≠0 hoặc thiếu → hủy đơn và hoàn kho */
export const confirmMomoRedirect = async (req: Request, res: Response) => {
  try {
    const user = getAuthUser(req);
    const { orderId: orderCode, resultCode: rawResultCode } = req.body as { orderId?: string; resultCode?: number };

    if (!orderCode) {
      return res.status(400).json({ message: 'Thiếu orderId.' });
    }
    const resultCode = rawResultCode != null && rawResultCode !== undefined ? Number(rawResultCode) : 99;

    const [rows] = await dbPool.query<RowDataPacket[]>(
      'SELECT id, status, payment_method, payment_status FROM orders WHERE code = ? AND user_id = ? LIMIT 1',
      [orderCode, user.id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ message: 'Không tìm thấy đơn hàng.' });
    }

    const order = rows[0];
    if (order.payment_method !== 'momo') {
      return res.status(400).json({ message: 'Đơn hàng không phải thanh toán MoMo.' });
    }

    if (Number(resultCode) === 0) {
      if (order.payment_status !== 'paid') {
        await dbPool.query('UPDATE orders SET payment_status = ? WHERE id = ?', ['paid', order.id]);
      }
      // Trừ lượt voucher nếu có và chưa trừ
      try {
        const [vInfo] = await dbPool.query<RowDataPacket[]>(
          'SELECT voucher_code, voucher_used FROM orders WHERE id = ? LIMIT 1',
          [order.id]
        );
        if (vInfo.length && vInfo[0].voucher_code && Number(vInfo[0].voucher_used ?? 0) === 0) {
          await dbPool.query(
            'UPDATE vouchers SET quantity = quantity - 1 WHERE code = ? AND quantity > 0',
            [String(vInfo[0].voucher_code)]
          );
          await dbPool.query('UPDATE orders SET voucher_used = 1 WHERE id = ?', [order.id]);
        }
      } catch {
        // ignore
      }
      return res.json({ message: 'Đã cập nhật trạng thái thanh toán.', data: { payment_status: 'paid' } });
    }

    if (order.status !== 'cancelled') {
      await dbPool.query("UPDATE orders SET status = 'cancelled' WHERE id = ?", [order.id]);
      const [items] = await dbPool.query<RowDataPacket[]>(
        'SELECT product_id, quantity FROM order_items WHERE order_id = ?',
        [order.id]
      );
      for (const row of items) {
        await dbPool.query(
          'UPDATE products SET stock = stock + ? WHERE id = ?',
          [Number(row.quantity), row.product_id]
        );
      }
    }
    return res.json({ message: 'Đã hủy đơn hàng do thanh toán không thành công.', data: { status: 'cancelled' } });
  } catch (e) {
    if ((e as Error).message === 'Unauthorized') return res.status(401).json({ message: 'Vui lòng đăng nhập.' });
    console.error('confirmMomoRedirect:', e);
    return res.status(500).json({ message: 'Không thể cập nhật.' });
  }
};

export const momoIpn = async (req: Request, res: Response) => {
  try {
    const body = req.body as Record<string, unknown>;

    if (!env.momoSecretKey) {
      return res.status(500).json({ resultCode: 97, message: 'Server config error' });
    }

    const valid = verifyMoMoIpnSignature(body, env.momoSecretKey);
    if (!valid) {
      return res.status(400).json({ resultCode: 97, message: 'Invalid signature' });
    }

    const orderId = body.orderId as string;
    const resultCode = Number(body.resultCode);
    const transId = body.transId;

    if (!orderId) {
      return res.status(400).json({ resultCode: 96, message: 'Missing orderId' });
    }

    const [orders] = await dbPool.query<RowDataPacket[]>(
      'SELECT id FROM orders WHERE code = ? LIMIT 1',
      [orderId]
    );
    if (orders.length === 0) {
      return res.status(200).json({ resultCode: 94, message: 'Order not found' });
    }

    const orderDbId = orders[0].id;

    if (resultCode === 0) {
      await dbPool.query(
        'UPDATE orders SET payment_status = ? WHERE id = ?',
        ['paid', orderDbId]
      );
      // Nếu đơn có voucher và chưa trừ lượt, trừ tại đây (MoMo)
      try {
        const [vInfo] = await dbPool.query<RowDataPacket[]>(
          'SELECT voucher_code, voucher_used FROM orders WHERE id = ? LIMIT 1',
          [orderDbId]
        );
        if (vInfo.length && vInfo[0].voucher_code && Number(vInfo[0].voucher_used ?? 0) === 0) {
          await dbPool.query(
            'UPDATE vouchers SET quantity = quantity - 1 WHERE code = ? AND quantity > 0',
            [String(vInfo[0].voucher_code)]
          );
          await dbPool.query('UPDATE orders SET voucher_used = 1 WHERE id = ?', [orderDbId]);
        }
      } catch {
        // ignore
      }
      await dbPool.query(
        'UPDATE payments SET status = ?, trans_id = ?, raw_response = ? WHERE order_id = ?',
        ['success', transId ?? null, JSON.stringify(body), orderDbId]
      );
    } else {
      await dbPool.query(
        'UPDATE payments SET status = ?, raw_response = ? WHERE order_id = ?',
        ['failed', JSON.stringify(body), orderDbId]
      );
    }

    res.setHeader('Content-Type', 'application/json;charset=UTF-8');
    return res.status(200).json({
      partnerCode: env.momoPartnerCode,
      requestId: body.requestId,
      orderId,
      resultCode: 0,
      message: 'Success',
      responseTime: Date.now(),
      extraData: '',
      signature: ''
    });
  } catch (e) {
    console.error('momoIpn:', e);
    return res.status(500).json({ resultCode: 99, message: 'Internal error' });
  }
};
