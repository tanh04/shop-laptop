import { Request, Response } from 'express';
import { RowDataPacket } from 'mysql2';
import { dbPool } from '../services/db';

export const getAdminOrders = async (_req: Request, res: Response) => {
  try {
    const [rows] = await dbPool.query<RowDataPacket[]>(
      `SELECT o.id, o.code, o.status, o.total, o.shipping_fee, o.grand_total, o.payment_method, o.payment_status, o.created_at,
        u.name AS customer_name, u.email AS customer_email
       FROM orders o
       LEFT JOIN users u ON u.id = o.user_id
       ORDER BY o.created_at DESC`
    );
    const data = (rows || []).map((r) => ({
      id: r.id,
      code: r.code,
      status: r.status,
      total: Number(r.total ?? 0),
      shipping_fee: Number(r.shipping_fee ?? 0),
      grand_total: Number(r.grand_total ?? 0),
      payment_method: r.payment_method ?? '',
      payment_status: r.payment_status ?? '',
      created_at: r.created_at,
      customer_name: r.customer_name ?? '—',
      customer_email: r.customer_email ?? '—'
    }));
    return res.json({ data });
  } catch (e) {
    console.error('getAdminOrders:', e);
    return res.status(500).json({ message: 'Không thể tải danh sách đơn hàng.' });
  }
};

export const getAdminOrderById = async (req: Request, res: Response) => {
  try {
    const id = Number((req.params as { id?: string }).id);
    if (!Number.isFinite(id)) return res.status(400).json({ message: 'ID đơn hàng không hợp lệ.' });

    const [orderRows] = await dbPool.query<RowDataPacket[]>(
      `SELECT o.id, o.code, o.status, o.total, o.shipping_fee, o.grand_total, o.payment_method, o.payment_status, o.created_at,
        a.receiver_name, a.phone, a.province, a.ward, a.detail, u.name AS customer_name, u.email AS customer_email
       FROM orders o
       LEFT JOIN addresses a ON a.id = o.address_id
       LEFT JOIN users u ON u.id = o.user_id
       WHERE o.id = ? LIMIT 1`,
      [id]
    );
    if (orderRows.length === 0) return res.status(404).json({ message: 'Không tìm thấy đơn hàng.' });

    const [itemRows] = await dbPool.query<RowDataPacket[]>(
      `SELECT oi.id, oi.product_id, oi.price, oi.quantity, oi.subtotal,
        p.name AS product_name, p.thumbnail, b.name AS brand_name
       FROM order_items oi
       LEFT JOIN products p ON p.id = oi.product_id
       LEFT JOIN brands b ON b.id = p.brand_id
       WHERE oi.order_id = ? ORDER BY oi.id`,
      [id]
    );

    const row = orderRows[0];
    const shipping_address = [row.detail, row.ward, row.province].filter(Boolean).join(', ') || '';
    const order = {
      id: row.id,
      code: row.code,
      status: row.status,
      total: Number(row.total ?? 0),
      shipping_fee: Number(row.shipping_fee ?? 0),
      grand_total: Number(row.grand_total ?? 0),
      payment_method: row.payment_method ?? '',
      payment_status: row.payment_status ?? '',
      created_at: row.created_at,
      receiver_name: row.receiver_name ?? '',
      phone: row.phone ?? '',
      shipping_address,
      customer_name: row.customer_name ?? '',
      customer_email: row.customer_email ?? '',
      items: (itemRows || []).map((r) => ({
        id: r.id,
        product_id: r.product_id,
        price: Number(r.price ?? 0),
        quantity: Number(r.quantity ?? 0),
        subtotal: Number(r.subtotal ?? 0),
        product_name: r.product_name ?? '—',
        thumbnail: r.thumbnail,
        brand_name: r.brand_name ?? ''
      }))
    };
    return res.json({ data: order });
  } catch (e) {
    console.error('getAdminOrderById:', e);
    return res.status(500).json({ message: 'Không thể tải chi tiết đơn hàng.' });
  }
};

const ALLOWED_STATUSES = ['confirmed', 'shipping', 'completed'] as const;

export const updateAdminOrderStatus = async (req: Request, res: Response) => {
  try {
    const id = Number((req.params as { id?: string }).id);
    const { status } = req.body as { status?: string };
    if (!Number.isFinite(id)) return res.status(400).json({ message: 'ID đơn hàng không hợp lệ.' });
    if (!status || !ALLOWED_STATUSES.includes(status as (typeof ALLOWED_STATUSES)[number])) {
      return res.status(400).json({ message: 'Trạng thái phải là: confirmed, shipping hoặc completed.' });
    }

    const [existing] = await dbPool.query<RowDataPacket[]>(
      'SELECT id FROM orders WHERE id = ? LIMIT 1',
      [id]
    );
    if (existing.length === 0) return res.status(404).json({ message: 'Không tìm thấy đơn hàng.' });

    await dbPool.query('UPDATE orders SET status = ? WHERE id = ?', [status, id]);
    return res.json({ message: 'Cập nhật trạng thái đơn hàng thành công.', data: { status } });
  } catch (e) {
    console.error('updateAdminOrderStatus:', e);
    return res.status(500).json({ message: 'Cập nhật trạng thái thất bại.' });
  }
};

export const cancelAdminOrder = async (req: Request, res: Response) => {
  try {
    const id = Number((req.params as { id?: string }).id);
    if (!Number.isFinite(id)) return res.status(400).json({ message: 'ID đơn hàng không hợp lệ.' });

    const [existing] = await dbPool.query<RowDataPacket[]>(
      'SELECT id, status FROM orders WHERE id = ? LIMIT 1',
      [id]
    );
    if (existing.length === 0) return res.status(404).json({ message: 'Không tìm thấy đơn hàng.' });
    if (existing[0].status === 'cancelled') {
      return res.status(400).json({ message: 'Đơn hàng đã bị hủy.' });
    }

    await dbPool.query("UPDATE orders SET status = 'cancelled' WHERE id = ?", [id]);
    const [items] = await dbPool.query<RowDataPacket[]>(
      'SELECT product_id, quantity FROM order_items WHERE order_id = ?',
      [id]
    );
    for (const row of items) {
      await dbPool.query(
        'UPDATE products SET stock = stock + ? WHERE id = ?',
        [Number(row.quantity), row.product_id]
      );
    }
    return res.json({ message: 'Hủy đơn hàng bởi Admin thành công.', data: { status: 'cancelled' } });
  } catch (e) {
    console.error('cancelAdminOrder:', e);
    return res.status(500).json({ message: 'Hủy đơn hàng thất bại.' });
  }
};
