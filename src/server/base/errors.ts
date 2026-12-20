// Base dos apps (design-system/base). Não edite no app.
//
// Um só tipo de erro "para a pessoa ver", que vira erro de tool MCP, status
// HTTP e mensagem de tela do mesmo jeito em todos os apps.
import { ToolError } from "@every-app/sdk/server";

export type AppErrorCode = "not_found" | "forbidden" | "invalid" | "conflict";

export class AppError extends Error {
  constructor(
    message: string,
    readonly code: AppErrorCode = "invalid",
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const notFound = (what = "Registro") =>
  new AppError(`${what} não encontrado.`, "not_found");

export const forbidden = (message = "Você não tem acesso a isto.") =>
  new AppError(message, "forbidden");

export const invalid = (message: string) => new AppError(message, "invalid");

export const HTTP_STATUS: Record<AppErrorCode, number> = {
  not_found: 404,
  forbidden: 403,
  invalid: 400,
  conflict: 409,
};

/** Numa tool: o AppError vira ToolError (o modelo vê a mensagem). */
export function toToolError(error: unknown): unknown {
  return error instanceof AppError ? new ToolError(error.message) : error;
}

/** Roda o handler de uma tool convertendo AppError em ToolError. */
export async function asTool<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    throw toToolError(error);
  }
}

/** Numa rota HTTP: a resposta JSON de um AppError, ou null para relançar. */
export function errorResponse(error: unknown): Response | null {
  if (!(error instanceof AppError)) return null;
  return Response.json(
    { error: error.message, code: error.code },
    { status: HTTP_STATUS[error.code] },
  );
}
