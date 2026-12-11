import { NextFunction, Request, RequestHandler, Response } from 'express';

/** Wraps async Express 4 route handlers so rejected promises forward to errorHandler. */
export const wrap =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    fn(req, res, next).catch(next);
  };
