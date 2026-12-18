import { createServerFn } from "@tanstack/react-start";
import { ensureUserMiddleware } from "@every-app/sdk/tanstack-start";
import { formIdInput } from "@/server/forms";
import * as results from "@/server/results";

export const getSummary = createServerFn()
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => formIdInput.parse(data))
  .handler(({ data, context: { user } }) => results.summary(user, data));

export const listResponses = createServerFn()
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => results.listResponsesInput.parse(data))
  .handler(({ data, context: { user } }) => results.listResponses(user, data));

export const getResponse = createServerFn()
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => results.responseInput.parse(data))
  .handler(({ data, context: { user } }) => results.getResponse(user, data));

export const deleteResponses = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => results.deleteResponsesInput.parse(data))
  .handler(({ data, context: { user } }) => results.deleteResponses(user, data));
