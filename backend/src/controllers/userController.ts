import { Request, Response } from 'express';
import { mockUsers } from '../models';

export const getUsers = (_req: Request, res: Response) => {
  res.json({ data: mockUsers });
};
