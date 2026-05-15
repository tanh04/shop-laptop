import { Router } from 'express';
import { requireAuth, requireAdmin } from '../auth';
import { getStatistics } from '../controllers/adminController';
import {
  getAdminProducts,
  getAdminProductById,
  getAdminCategories,
  getAdminBrands,
  uploadAdminProductImage,
  createAdminProduct,
  updateAdminProduct,
  toggleAdminProductVisibility,
  deleteAdminProduct
} from '../controllers/adminProductController';
import { uploadProductImage } from '../middleware/uploadProduct';
import {
  getAdminOrders,
  getAdminOrderById,
  updateAdminOrderStatus,
  cancelAdminOrder
} from '../controllers/adminOrderController';
import {
  getAdminUsers,
  lockAdminUser,
  unlockAdminUser
} from '../controllers/adminUserController';
import {
  getAdminVouchers,
  createAdminVoucher,
  updateAdminVoucher,
  deleteAdminVoucher
} from '../controllers/adminVoucherController';
import {
  getAdminBrandsList,
  createAdminBrand,
  updateAdminBrand,
  deleteAdminBrand
} from '../controllers/adminBrandController';
import {
  getAdminBannersList,
  createAdminBanner,
  updateAdminBanner,
  deleteAdminBanner,
  uploadAdminBannerImage
} from '../controllers/adminBannerController';
import { uploadBannerImage } from '../middleware/uploadBanner';

const adminRoutes = Router();

adminRoutes.get('/statistics', requireAuth, requireAdmin, getStatistics);

adminRoutes.get('/orders', requireAuth, requireAdmin, getAdminOrders);
adminRoutes.get('/orders/:id', requireAuth, requireAdmin, getAdminOrderById);
adminRoutes.patch('/orders/:id/status', requireAuth, requireAdmin, updateAdminOrderStatus);
adminRoutes.patch('/orders/:id/cancel', requireAuth, requireAdmin, cancelAdminOrder);

adminRoutes.get('/users', requireAuth, requireAdmin, getAdminUsers);
adminRoutes.patch('/users/:id/lock', requireAuth, requireAdmin, lockAdminUser);
adminRoutes.patch('/users/:id/unlock', requireAuth, requireAdmin, unlockAdminUser);

adminRoutes.get('/vouchers', requireAuth, requireAdmin, getAdminVouchers);
adminRoutes.post('/vouchers', requireAuth, requireAdmin, createAdminVoucher);
adminRoutes.put('/vouchers/:id', requireAuth, requireAdmin, updateAdminVoucher);
adminRoutes.delete('/vouchers/:id', requireAuth, requireAdmin, deleteAdminVoucher);

adminRoutes.get('/brands', requireAuth, requireAdmin, getAdminBrandsList);
adminRoutes.post('/brands', requireAuth, requireAdmin, createAdminBrand);
adminRoutes.put('/brands/:id', requireAuth, requireAdmin, updateAdminBrand);
adminRoutes.delete('/brands/:id', requireAuth, requireAdmin, deleteAdminBrand);

adminRoutes.get('/banners', requireAuth, requireAdmin, getAdminBannersList);
adminRoutes.post('/banners/upload', requireAuth, requireAdmin, uploadBannerImage.single('image'), uploadAdminBannerImage);
adminRoutes.post('/banners', requireAuth, requireAdmin, createAdminBanner);
adminRoutes.put('/banners/:id', requireAuth, requireAdmin, updateAdminBanner);
adminRoutes.delete('/banners/:id', requireAuth, requireAdmin, deleteAdminBanner);

adminRoutes.get('/products/categories', requireAuth, requireAdmin, getAdminCategories);
adminRoutes.get('/products/brands', requireAuth, requireAdmin, getAdminBrands);
adminRoutes.post('/products/upload', requireAuth, requireAdmin, uploadProductImage.single('image'), uploadAdminProductImage);
adminRoutes.get('/products', requireAuth, requireAdmin, getAdminProducts);
adminRoutes.get('/products/:id', requireAuth, requireAdmin, getAdminProductById);
adminRoutes.post('/products', requireAuth, requireAdmin, createAdminProduct);
adminRoutes.put('/products/:id', requireAuth, requireAdmin, updateAdminProduct);
adminRoutes.patch('/products/:id/visibility', requireAuth, requireAdmin, toggleAdminProductVisibility);
adminRoutes.delete('/products/:id', requireAuth, requireAdmin, deleteAdminProduct);

export default adminRoutes;
