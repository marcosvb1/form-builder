import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { publicForm } from "@/server/respond";

// No identity needed: it returns only what any respondent with the link may
// see, and only for a form that is accepting responses. The page renders on
// the server, so an anonymous respondent never calls it over HTTP.
export const getPublicForm = createServerFn()
  .validator((data: unknown) => z.object({ slug: z.string().max(40) }).parse(data))
  .handler(({ data }) => publicForm(data.slug));
