import { Router } from 'express';
import { requireAuth } from '../auth';
import { getOrders, getOrderById, cancelOrder, postOrderReview, getOrderReviews, getAddresses, postAddress, createOrder, confirmMomoRedirect, momoIpn } from '../controllers/orderController';

const orderRoutes = Router();

orderRoutes.get('/orders', requireAuth, getOrders);
orderRoutes.get('/orders/:id', requireAuth, getOrderById);
orderRoutes.get('/orders/:id/reviews', requireAuth, getOrderReviews);
orderRoutes.patch('/orders/:id/cancel', requireAuth, cancelOrder);
orderRoutes.post('/orders/:id/reviews', requireAuth, postOrderReview);
orderRoutes.get('/addresses', requireAuth, getAddresses);
orderRoutes.post('/addresses', requireAuth, postAddress);
orderRoutes.post('/orders', requireAuth, createOrder);
orderRoutes.post('/orders/confirm-momo-redirect', requireAuth, confirmMomoRedirect);
orderRoutes.post('/orders/momo-ipn', momoIpn);
orderRoutes.post('/payment/momo/ipn', momoIpn);

export default orderRoutes;
