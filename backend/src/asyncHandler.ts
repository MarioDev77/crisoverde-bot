import type { NextFunction, Request, Response, RequestHandler } from "express";

type AsyncRoute = (req: Request, res: Response, next: NextFunction) => Promise<unknown>;

/** Encaminha rejeições de handlers async ao middleware de erro do Express 4. */
export function asyncHandler(handler: AsyncRoute): RequestHandler {
  return (req, res, next) => {
    void Promise.resolve(handler(req, res, next)).catch(next);
  };
}
