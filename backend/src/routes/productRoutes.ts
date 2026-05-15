import { Router } from 'express';
import { getProductDetail, getProductReviews, getProducts } from '../controllers/postController';

const productRoutes = Router();

productRoutes.get('/', getProducts);
productRoutes.get('/:id/reviews', getProductReviews);
productRoutes.get('/:id', getProductDetail);

export default productRoutes;
