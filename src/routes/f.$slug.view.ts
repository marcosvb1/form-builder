import { createFileRoute } from "@tanstack/react-router";
import { recordView } from "@/server/respond";

// Public: counts one view of an open form when its link is opened.
export const Route = createFileRoute("/f/$slug/view")({
  server: {
    handlers: {
      POST: async ({ params }) => {
        await recordView(params.slug);
        return new Response(null, { status: 204 });
      },
    },
  },
});
