import type { NextFunction, Request, Response } from "express";
import type { AuthenticatedRequest } from "../middlewares/auth.middleware.js";
import type { AuthenticatedRequestUser } from "../types/index.js";
import { UnauthorizedError } from "../utils/errors.js";

/** Runs a service call for the signed-in user and sends its result as JSON. */
export function handle(
  work: (user: AuthenticatedRequestUser, req: Request) => Promise<unknown>,
  status = 200
) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { user } = req as AuthenticatedRequest;
      if (!user) throw new UnauthorizedError("Authentication required");
      res.status(status).json(await work(user, req));
    } catch (err) {
      next(err);
    }
  };
}
