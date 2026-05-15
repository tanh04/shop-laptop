import { Router } from 'express';
import { getUsers } from '../controllers/userController';
import { getPublicBanners } from '../controllers/adminBannerController';

const indexRoutes = Router();

indexRoutes.get('/users', getUsers);
indexRoutes.get('/banners', getPublicBanners);

export default indexRoutes;
