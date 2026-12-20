// Base dos apps (design-system/base). Não edite no app.
//
// O formulário padrão de uma integração (Memberkit, Correios, ClickUp,
// Google Agenda...), no formato da aba Memberkit do Onboarding. Sempre nesta
// ordem, numa seção própria das Configurações:
//
// 1. <IntegrationStatus>: nome, selo de estado e onde fica a chave. Quando a
//    chave está no Gateway e falta, mostra o comando pronto para copiar.
// 2. <IntegrationCard> com <EnableRow> ("Ativar X nesta empresa", dizendo o
//    que muda na tela), <IntegrationMessages> (erro e resultado do teste,
//    logo acima dos campos), os campos (<SecretField> para segredo) e
//    <IntegrationActions> (Salvar configuração e Testar conexão).
//
// Conexão por conta da pessoa (OAuth): <OAuthAccount> no lugar dos campos.
import {
  Check,
  CheckCircle2,
  Copy,
  PlugZap,
  Terminal,
  XCircle,
} from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/client/components/ui/card";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import { Spinner } from "@/client/components/ui/spinner";
import { Switch } from "@/client/components/ui/switch";

export type IntegrationState = "ready" | "missing" | "error";

/** O comando com botão de copiar. */
export function CommandLine({
  command,
  label,
}: {
  command: string;
  label?: string;
}) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }
  return (
    <div className="space-y-1.5">
      {label ? (
        <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Terminal className="size-3.5" aria-hidden />
          {label}
        </p>
      ) : null}
      <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 font-mono text-xs">
        <span className="truncate">{command}</span>
        <Button
          type="button"
          size="icon-xs"
          variant="outline"
          title={copied ? "Copiado" : "Copiar"}
          aria-label={copied ? "Copiado" : "Copiar"}
          onClick={() => void copy()}
        >
          {copied ? (
            <Check className="text-success" aria-hidden />
          ) : (
            <Copy aria-hidden />
          )}
        </Button>
      </div>
    </div>
  );
}

/**
 * O cartão de estado no topo da seção. `readyLabel`/`missingLabel` são o
 * texto do selo ("Pronto (memberkit)", "Aguardando chave no Gateway").
 */
export function IntegrationStatus({
  icon,
  title,
  state,
  readyLabel = "Conectado",
  missingLabel = "Falta configurar",
  errorLabel = "Erro",
  description,
  missingHint,
  command,
  commandLabel = "Comando para registrar a chave no Gateway",
  children,
}: {
  icon: ReactNode;
  title: string;
  state: IntegrationState;
  readyLabel?: string;
  missingLabel?: string;
  errorLabel?: string;
  /** Onde fica a chave e o que o app faz com ela. */
  description: ReactNode;
  /** Aviso mostrado quando falta configurar. */
  missingHint?: ReactNode;
  command?: string;
  commandLabel?: string;
  children?: ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 [&>svg]:size-4 [&>svg]:text-primary">
            {icon}
            <CardTitle>{title}</CardTitle>
          </div>
          <Badge variant={state === "ready" ? "secondary" : "outline"}>
            {state === "ready" ? (
              <>
                <CheckCircle2 className="size-3 text-success" aria-hidden />
                {readyLabel}
              </>
            ) : (
              <>
                <XCircle
                  className={
                    state === "error"
                      ? "size-3 text-destructive"
                      : "size-3 text-warning"
                  }
                  aria-hidden
                />
                {state === "error" ? errorLabel : missingLabel}
              </>
            )}
          </Badge>
        </div>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      {(state !== "ready" && missingHint) || command || children ? (
        <CardContent className="space-y-3">
          {state !== "ready" && missingHint ? (
            <Alert>
              <AlertDescription className="text-xs">{missingHint}</AlertDescription>
            </Alert>
          ) : null}
          {command ? <CommandLine command={command} label={commandLabel} /> : null}
          {children}
        </CardContent>
      ) : null}
    </Card>
  );
}

/** O cartão da configuração da integração no espaço. */
export function IntegrationCard({
  title,
  description,
  onSubmit,
  children,
}: {
  title: string;
  description: ReactNode;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="space-y-5">
          {children}
        </form>
      </CardContent>
    </Card>
  );
}

/** "Ativar X nesta empresa", com o que muda na tela quando liga. */
export function EnableRow({
  id,
  label,
  hint,
  checked,
  onCheckedChange,
  disabled,
}: {
  id: string;
  label: string;
  hint: ReactNode;
  checked: boolean;
  onCheckedChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-muted/25 px-4 py-3">
      <div className="space-y-0.5">
        <Label htmlFor={id} className="cursor-pointer text-sm font-medium">
          {label}
        </Label>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </div>
      <Switch
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onCheckedChange}
      />
    </div>
  );
}

/** Um ajuste liga/desliga menor, dentro de um grupo de opções. */
export function OptionRow({
  id,
  label,
  hint,
  checked,
  onCheckedChange,
  disabled,
  divided,
}: {
  id: string;
  label: string;
  hint?: ReactNode;
  checked: boolean;
  onCheckedChange: (next: boolean) => void;
  disabled?: boolean;
  /** Linha separadora em cima (a partir do segundo item do grupo). */
  divided?: boolean;
}) {
  return (
    <div
      className={
        divided
          ? "flex items-center justify-between gap-4 border-t border-border/70 pt-3"
          : "flex items-center justify-between gap-4"
      }
    >
      <div className="space-y-0.5">
        <Label htmlFor={id} className="cursor-pointer text-xs font-medium">
          {label}
        </Label>
        {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      </div>
      <Switch
        id={id}
        size="sm"
        checked={checked}
        disabled={disabled}
        onCheckedChange={onCheckedChange}
      />
    </div>
  );
}

/** Um grupo de ajustes com borda (os OptionRow e campos numéricos). */
export function OptionGroup({ children }: { children: ReactNode }) {
  return <div className="space-y-3 rounded-xl border border-border p-4">{children}</div>;
}

export interface TestResult {
  ok: boolean;
  message: string;
}

/** O erro de salvar e o resultado do teste, logo acima dos campos. */
export function IntegrationMessages({
  error,
  test,
}: {
  error?: string | null;
  test?: TestResult | null;
}) {
  return (
    <>
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {test ? (
        <Alert variant={test.ok ? "default" : "destructive"}>
          <AlertDescription className="text-xs">{test.message}</AlertDescription>
        </Alert>
      ) : null}
    </>
  );
}

/** Um campo de texto com rótulo e ajuda, no padrão das integrações. */
export function IntegrationField({
  id,
  label,
  help,
  children,
}: {
  id: string;
  label: ReactNode;
  help?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      {children}
      {help ? <p className="text-xs text-muted-foreground">{help}</p> : null}
    </div>
  );
}

/**
 * Um segredo que o app guarda. O valor nunca volta para a tela: com segredo
 * salvo, mostra "Configurado, termina em 1234" e o botão Trocar. `value`
 * vazio ao salvar quer dizer "manter o atual".
 */
export function SecretField({
  id,
  label,
  help,
  configured,
  lastDigits,
  value,
  onChange,
  placeholder,
}: {
  id: string;
  label: string;
  help?: ReactNode;
  configured: boolean;
  lastDigits?: string | null;
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
}) {
  const [editing, setEditing] = useState(!configured);
  return (
    <IntegrationField id={id} label={label} help={help}>
      {editing ? (
        <div className="flex items-center gap-2">
          <Input
            id={id}
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            className="font-mono"
          />
          {configured ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                onChange("");
                setEditing(false);
              }}
            >
              Cancelar
            </Button>
          ) : null}
        </div>
      ) : (
        <div className="flex h-9 items-center justify-between gap-2 rounded-md border border-border bg-muted/25 px-3 text-sm">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <CheckCircle2 className="size-3.5 text-success" aria-hidden />
            Configurado{lastDigits ? `, termina em ${lastDigits}` : ""}
          </span>
          <Button type="button" variant="outline" size="xs" onClick={() => setEditing(true)}>
            Trocar
          </Button>
        </div>
      )}
    </IntegrationField>
  );
}

/** Salvar configuração e Testar conexão (e ações extras, como Sincronizar). */
export function IntegrationActions({
  saving,
  testing,
  onTest,
  saveLabel = "Salvar configuração",
  testLabel = "Testar conexão",
  children,
}: {
  saving: boolean;
  testing?: boolean;
  onTest?: () => void;
  saveLabel?: string;
  testLabel?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 pt-1">
      <Button type="submit" size="sm" disabled={saving}>
        {saving && <Spinner className="size-3.5" />}
        {saveLabel}
      </Button>
      {onTest ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={testing || saving}
          onClick={onTest}
        >
          {testing ? (
            <Spinner className="size-3.5" />
          ) : (
            <PlugZap className="size-3.5" aria-hidden />
          )}
          {testLabel}
        </Button>
      ) : null}
      {children}
    </div>
  );
}

/**
 * Conexão pela conta da própria pessoa (OAuth), como Google Agenda ou a
 * conta ClickUp: a conta conectada e Desconectar, ou Conectar minha conta.
 */
export function OAuthAccount({
  provider,
  account,
  busy,
  onConnect,
  onDisconnect,
  hint,
}: {
  provider: string;
  /** O e-mail ou nome da conta conectada; null quando não há. */
  account: string | null;
  busy?: boolean;
  onConnect: () => void;
  onDisconnect?: () => void;
  hint?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-muted/25 px-4 py-3">
      <div className="min-w-0 space-y-0.5">
        <p className="text-sm font-medium">
          {account ? (
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden />
              <span className="truncate">{account}</span>
            </span>
          ) : (
            `Sua conta ${provider} não está conectada`
          )}
        </p>
        {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      </div>
      {account ? (
        onDisconnect ? (
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onDisconnect}>
            Desconectar
          </Button>
        ) : null
      ) : (
        <Button type="button" size="sm" disabled={busy} onClick={onConnect}>
          {busy && <Spinner className="size-3.5" />}
          Conectar minha conta
        </Button>
      )}
    </div>
  );
}
