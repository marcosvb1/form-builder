import { createFileRoute } from "@tanstack/react-router";
import { getEveryAppUser } from "@every-app/sdk/server";
import { env } from "cloudflare:workers";
import { formFor } from "@/server/access";
import { exportCsv } from "@/server/results";

// Private: the CSV of a form's responses, for its owner (or an admin).
export const Route = createFileRoute("/export/$formId")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const user = await getEveryAppUser(request, env);
        if (!user) return new Response("Unauthorized", { status: 401 });
        if (!/^[0-9a-f-]{36}$/.test(params.formId) || !(await formFor(user, params.formId, "read")))
          return new Response("Not found", { status: 404 });
        const { title, csv } = await exportCsv(user, { formId: params.formId });
        const name = title.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "responses";
        return new Response(csv, {
          headers: {
            "content-type": "text/csv; charset=utf-8",
            "content-disposition": `attachment; filename="${name}-responses.csv"`,
            "cache-control": "no-store",
          },
        });
      },
    },
  },
});
