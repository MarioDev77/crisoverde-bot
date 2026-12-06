import assert from "node:assert/strict";
import type { Request, Response, NextFunction } from "express";
import { asyncHandler } from "../src/asyncHandler";

async function run() {
  const expected = new Error("falha simulada no banco");
  let forwarded: unknown;
  const next: NextFunction = ((error?: unknown) => { forwarded = error; }) as NextFunction;
  const handler = asyncHandler(async (_req: Request, _res: Response) => {
    throw expected;
  });

  handler({} as Request, {} as Response, next);
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(forwarded, expected, "rejeição async deve chegar ao middleware, sem virar rejeição global");
  console.log("✅ asyncHandler encaminha rejeições do Express 4 ao middleware de erro");
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
