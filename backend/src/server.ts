import express from 'express';
import cors from 'cors';
import path from 'path';
import { env } from './config/dotenv';
import auth from './auth';
import indexRoutes from './routes/indexRoutes';
import productRoutes from './routes/productRoutes';
import authRoutes from './routes/authRoutes';
import orderRoutes from './routes/orderRoutes';
import chatbotRoutes from './routes/chatbotRoutes';
import adminRoutes from './routes/adminRoutes';
import voucherRoutes from './routes/voucherRoutes';
import { logApi } from './loggers';
import { apiIntegrationLogic } from './services/apiIntegrationLogic';

const app = express();

app.use(cors());
app.use(express.json());
app.use(auth);
app.use('/upload', express.static(path.resolve(process.cwd(), 'dist/upload')));
app.use('/uploads', express.static(path.resolve(process.cwd(), 'dist/uploads')));

app.get('/api/health', (_req, res) => {
  res.json(apiIntegrationLogic());
});

app.use('/api', indexRoutes);
app.use('/api/products', productRoutes);
app.use('/api/auth', authRoutes);
app.use('/api', orderRoutes);
app.use('/api', voucherRoutes);
app.use('/api/chatbot', chatbotRoutes);
app.use('/api/admin', adminRoutes);

app.listen(env.port, () => {
  logApi(`Server started at http://localhost:${env.port}`);
});
