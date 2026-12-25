import { serve } from "./app";
import type { Env } from "./db";

export default {
  fetch: (request: Request, env: Env) => serve(request, env),
};
