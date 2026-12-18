import { createFileRoute } from "@tanstack/react-router";
import { env, waitUntil } from "cloudflare:workers";
import { submitResponse } from "@/server/respond";

// Public (everyapp.config.ts): respondents are usually not members. The
// server checks the form is open and re-checks every answer itself.
export const Route = createFileRoute("/f/$slug/submit")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        if (Number(request.headers.get("content-length") ?? 0) > 200_000)
          return Response.json({ error: "Too large" }, { status: 413 });
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return Response.json({ error: "Invalid submission" }, { status: 400 });
        }
        const result = await submitResponse(params.slug, body, waitUntil, env);
        return Response.json(result.body, { status: result.status });
      },
    },
  },
});
