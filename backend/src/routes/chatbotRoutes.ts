import { Router } from 'express';
import { chatbotAsk } from '../controllers/chatbotController';

const chatbotRoutes = Router();
chatbotRoutes.post('/ask', chatbotAsk);
export default chatbotRoutes;
