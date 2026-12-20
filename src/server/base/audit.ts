// Base dos apps (design-system/base). Não edite no app.
//
// Registro de quem fez o quê pelo barramento de eventos do Gateway: cada
// `audit()` vira o evento `app.<id do app>.<event>`, que aparece no log de
// auditoria do Gateway (Manage workspace → Activity → Audit, 90 dias) e pode
// virar webhook ou alerta por email. Dentro de uma requisição ou tool, o autor
// é a pessoa que pediu; não precisa passar nada.
import { emit, type GatewayCallFor } from "@every-app/sdk/server";

/** Nomes: `<coisa>.<verbo no passado>`, minúsculas, ex.: `link.deleted`. */
export type AuditEvent = `${string}.${string}`;

/**
 * Registra o que aconteceu. Nunca derruba a ação: se o Gateway recusar
 * (limite de 600 por hora, dado grande demais), só avisa no log do Worker.
 * `data` leva ids, nomes e estados; nunca segredo nem conteúdo inteiro.
 */
export async function audit(
  env: object,
  event: AuditEvent,
  data: Record<string, unknown>,
  options: { for?: GatewayCallFor } = {},
): Promise<void> {
  try {
    await emit({ env, event, data, for: options.for });
  } catch (error) {
    console.warn(`audit ${event} não registrado`, error);
  }
}
