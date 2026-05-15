import { Router } from 'express';
import { validateVoucher } from '../controllers/voucherController';

const voucherRoutes = Router();

voucherRoutes.post('/vouchers/validate', validateVoucher);

export default voucherRoutes;

