import { handle } from "./app";
import type { Env } from "./db";

export default {
  fetch: (request: Request, env: Env) => handle(request, env),
};
