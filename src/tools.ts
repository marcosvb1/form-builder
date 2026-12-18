// The app's tools for AI clients, served by the Gateway at /mcp with the
// signed-in user. Read-only: they use the same scoped queries as the pages.
import { ToolError, defineTools } from "@every-app/sdk/server";
import { z } from "zod";
import { formFor } from "@/server/access";
import * as forms from "@/server/forms";
import * as results from "@/server/results";

export const tools = defineTools({
  list_forms: {
    description: "List the user's forms with their status and response counts.",
    risk: "read",
    input: z.object({}).strict(),
    handler: (_input, { user }) => forms.listForms(user, { all: false }),
  },
  form_results: {
    description:
      "Summarize one form's results: views, submissions, completion rate and per-question answers. Call list_forms first for the id.",
    risk: "read",
    input: forms.formIdInput,
    handler: async (input, { user }) => {
      if (!(await formFor(user, input.formId, "read")))
        throw new ToolError("No form with that id");
      return results.summary(user, input);
    },
  },
});
