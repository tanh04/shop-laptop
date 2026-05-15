import { Request, Response } from 'express';
import { RowDataPacket } from 'mysql2';
import { dbPool } from '../services/db';

/**
 * UC#11: Thống kê - Cho phép admin xem doanh thu theo ngày, tháng, năm và các chỉ số tổng quan.
 */
export const getStatistics = async (_req: Request, res: Response) => {
  try {
    const [totalCustomersRows] = await dbPool.query<RowDataPacket[]>(
      "SELECT COUNT(*) AS total FROM users WHERE role = 'customer'"
    );
    const totalCustomers = Number(totalCustomersRows[0]?.total ?? 0);

    const [totalProductsRows] = await dbPool.query<RowDataPacket[]>(
      'SELECT COUNT(*) AS total FROM products WHERE status = 1'
    );
    const totalProducts = Number(totalProductsRows[0]?.total ?? 0);

    const [revenueRows] = await dbPool.query<RowDataPacket[]>(
      "SELECT COALESCE(SUM(grand_total), 0) AS total FROM orders WHERE status = 'completed'"
    );
    const totalRevenue = Number(revenueRows[0]?.total ?? 0);

    const [ordersSuccessRows] = await dbPool.query<RowDataPacket[]>(
      "SELECT COUNT(*) AS total FROM orders WHERE status = 'completed'"
    );
    const totalOrdersSuccess = Number(ordersSuccessRows[0]?.total ?? 0);

    const [inventoryRows] = await dbPool.query<RowDataPacket[]>(
      'SELECT COALESCE(SUM(stock), 0) AS total FROM products WHERE status = 1'
    );
    const totalInventory = Number(inventoryRows[0]?.total ?? 0);

    const [revenueByDayRows] = await dbPool.query<RowDataPacket[]>(
      `SELECT DATE(created_at) AS date, COALESCE(SUM(grand_total), 0) AS revenue
       FROM orders WHERE status = 'completed' AND created_at >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)
       GROUP BY DATE(created_at) ORDER BY date ASC`
    );
    const revenueByDay = (revenueByDayRows || []).map((r) => ({
      date: r.date ? String(r.date).slice(0, 10) : '',
      revenue: Number(r.revenue ?? 0)
    }));

    const [revenueByMonthRows] = await dbPool.query<RowDataPacket[]>(
      `SELECT DATE_FORMAT(created_at, '%Y-%m') AS month, COALESCE(SUM(grand_total), 0) AS revenue
       FROM orders WHERE status = 'completed' AND created_at >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)
       GROUP BY DATE_FORMAT(created_at, '%Y-%m') ORDER BY month ASC`
    );
    const revenueByMonth = (revenueByMonthRows || []).map((r) => ({
      month: String(r.month ?? ''),
      revenue: Number(r.revenue ?? 0)
    }));

    const [revenueByYearRows] = await dbPool.query<RowDataPacket[]>(
      `SELECT YEAR(created_at) AS year, COALESCE(SUM(grand_total), 0) AS revenue
       FROM orders WHERE status = 'completed'
       GROUP BY YEAR(created_at) ORDER BY year ASC`
    );
    const revenueByYear = (revenueByYearRows || []).map((r) => ({
      year: Number(r.year ?? 0),
      revenue: Number(r.revenue ?? 0)
    }));

    const [recentOrdersRows] = await dbPool.query<RowDataPacket[]>(
      `SELECT o.id, o.code, o.grand_total, o.status, u.name AS customer_name, u.avatar AS customer_avatar,
        (SELECT p.name FROM order_items oi2 JOIN products p ON p.id = oi2.product_id WHERE oi2.order_id = o.id LIMIT 1) AS product_name,
        (SELECT b.name FROM order_items oi2 JOIN products p ON p.id = oi2.product_id LEFT JOIN brands b ON b.id = p.brand_id WHERE oi2.order_id = o.id LIMIT 1) AS brand_name
       FROM orders o
       JOIN users u ON u.id = o.user_id
       ORDER BY o.created_at DESC LIMIT 15`
    );
    const recentOrders = (recentOrdersRows || []).map((r) => ({
      id: r.id,
      code: r.code,
      grand_total: Number(r.grand_total ?? 0),
      status: String(r.status ?? ''),
      customer_name: String(r.customer_name ?? ''),
      customer_avatar: r.customer_avatar ? String(r.customer_avatar) : null,
      product_name: r.product_name ? String(r.product_name) : '—',
      brand_name: r.brand_name ? String(r.brand_name) : '—'
    }));

    const [topProductsRows] = await dbPool.query<RowDataPacket[]>(
      `SELECT p.id, p.name, p.thumbnail, p.price, p.sale_price, COALESCE(SUM(oi.quantity), 0) AS total_sold
       FROM products p
       LEFT JOIN order_items oi ON oi.product_id = p.id
       LEFT JOIN orders o ON o.id = oi.order_id AND o.status = 'completed'
       WHERE p.status = 1
       GROUP BY p.id, p.name, p.thumbnail, p.price, p.sale_price
       ORDER BY total_sold DESC, p.id DESC LIMIT 8`
    );
    const topProducts = (topProductsRows || []).map((r) => ({
      id: r.id,
      name: String(r.name ?? ''),
      thumbnail: r.thumbnail ? String(r.thumbnail) : null,
      price: Number(r.price ?? 0),
      sale_price: r.sale_price != null ? Number(r.sale_price) : null,
      total_sold: Number(r.total_sold ?? 0)
    }));

    const [outOfStockRows] = await dbPool.query<RowDataPacket[]>(
      'SELECT id, name, price FROM products WHERE status = 1 AND stock = 0 ORDER BY name'
    );
    const outOfStockProducts = (outOfStockRows || []).map((r) => ({
      id: r.id,
      name: String(r.name ?? ''),
      price: Number(r.price ?? 0)
    }));

    const [lowStockRows] = await dbPool.query<RowDataPacket[]>(
      'SELECT id, name, price, stock FROM products WHERE status = 1 AND stock > 0 AND stock <= 5 ORDER BY stock ASC'
    );
    const lowStockProducts = (lowStockRows || []).map((r) => ({
      id: r.id,
      name: String(r.name ?? ''),
      price: Number(r.price ?? 0),
      stock: Number(r.stock ?? 0)
    }));

    return res.json({
      data: {
        totalCustomers,
        totalProducts,
        totalRevenue,
        totalOrdersSuccess,
        totalInventory,
        revenueByDay,
        revenueByMonth,
        revenueByYear,
        recentOrders,
        topProducts,
        outOfStockProducts,
        lowStockProducts
      }
    });
  } catch (e) {
    console.error('getStatistics:', e);
    return res.status(500).json({ message: 'Không thể tải thống kê.' });
  }
};
