# Agent instructions

An EveryApp app: a private web app on the person's Cloudflare account, behind their EveryApp Gateway.

- To build or change this app, read the build-every-app skill first: `.agents/skills/build-every-app/SKILL.md`. It points at the build and patterns pages of the agent docs.
- Before running everyapp (deploy, secrets, the database, the Gateway), read the everyapp skill: `.agents/skills/everyapp/SKILL.md`.
- Both are links into `node_modules/everyapp/skills/`, the skills of the CLI this app pins. A broken link means `pnpm install` hasn't run; where links don't work, read `node_modules/everyapp/skills/<name>/SKILL.md`. Never edit them: the app's own skills go under another name.
- The skills are short and point at the agent docs, which change without an upgrade: https://everyapp.com/llms.txt lists every page, `https://everyapp.com/docs/agent/<page>.md` is one as Markdown, and `pnpm everyapp docs <page>` prints one offline.
- The Gateway signs people in: no login, session or cookie of the app's own. Read the user only as `context.user` behind `ensureUserMiddleware`, or the `user` a tool handler receives.
- Every query is scoped: by `user.id`, as `src/server/access.ts` and `src/server/forms.ts` do, or by the organization for rows the team shares.
- The look is already here; build with it. Pages sit in `AppShell` and start with `PageHeader` (`src/client/components/`), and use the components in `src/client/components/ui/` (shadcn's `base-nova` style on Base UI, copied in as files). They are built on Base UI, not Radix: compose with the `render` prop, not `asChild`. Need one that isn't there? `pnpm dlx shadcn@4.21.4 add <name>`: `components.json` keeps it in the same style.
- Colours come from the tokens in `src/client/styles/app.css` (`bg-card`, `text-muted-foreground`, `border-border`, `text-primary`), which switch with light and dark. Don't hand-write `.card` or `.button` classes, don't use raw colours such as `bg-white` or `text-neutral-500`, and don't pick a font: the app uses the system font.
- `pnpm dev` to try it, `pnpm test` and `pnpm types:check` before a pull request, `pnpm run deploy` to ship. Never `cf deploy` or `wrangler deploy`.
- When identity, public routes, tools, secrets or queries change, review the diff against https://everyapp.com/docs/agent/security-review.md (`/security-review` in Claude Code).

<!-- base:start -->
## Base dos apps nossos (design-system/base)

Este app segue a base comum dos apps do MV. Os arquivos abaixo vêm do repo `marcosvb1/design-system` pelo `sync.sh --base`: não edite aqui, mude lá e rode o sync de novo.

- **Tabelas novas** usam `src/db/columns.ts`: `baseColumns()` ou `ownedColumns()` (`id` uuid, `org_id`, `owner_id`, `created_at`/`updated_at` em ISO com ms), `visibility([...])` com os nomes `private | team | org | public`, `teamId()`, e `deletedAt()` só se houver lixeira de verdade. Tabelas antigas não são renomeadas.
- **Acesso** passa por `src/server/base/access.ts`: `visibleTo`/`editableBy` nas consultas, `assertRead`/`assertWrite` em quem busca por id, `ownedBy` para dado pessoal. Regra: tudo dentro da org; donos e admins veem e mudam tudo; o dono muda o seu; `team` lê o time, `org` lê a org.
- **Empresas**: a empresa é uma etiqueta nos ativos (forms, sites, contas, links, automações), nunca acesso. Lista única em `src/lib/brands.ts` (vem do design system); coluna `brandId()`, `parseBrand`/`brandWhere` em `src/server/base/brands.ts`, telas `BrandSelect`, `BrandFilter` e `BrandBadge` (`src/client/components/brand.tsx`), tools com `brandInput`/`brandFilterInput`. Empresa nova se pede no design system, não no app.
- **Erros para a pessoa** são `AppError` (`src/server/base/errors.ts`); tools usam `asTool(() => ...)` para virar `ToolError`.
- **Quem fez o quê**: `audit(env, "coisa.verbo", { ids })` (`src/server/base/audit.ts`) em toda criação, mudança e exclusão que importa. Vai para o log de auditoria do Gateway.
- **Pessoas**: `orgMembers(env, user)`; precisa de `capabilities: { members: { access: "read" } }` no manifest.
- **Espaços** (empresa, workspace, site), quando o app se divide: `src/server/base/spaces.ts`. O app declara os perfis fechados dele com `defineSpaceProfiles` e decide o acesso com `spaceAccess` (vínculo direto, admin da org em tudo, time, acesso aberto) e `canSeeRecord` ("só os seus"). Mudanças de membro passam por `checkMemberChange` (sempre um dono). O acesso é dado dentro do app, nunca "no Every App". Telas em `src/client/components/spaces.tsx`: `SpaceSwitcher` na sidebar, `SpaceAccessCard`, `SpaceMembersCard` e `SpaceTeamsCard`. Apps novos usam as tabelas `src/db/spaces.ts` e `src/server/base/space-store.ts`.
- **Configurações**: rota `/configuracoes` com `SettingsLayout` e `SettingsNavItem` (`src/client/components/settings-layout.tsx`): uma seção por página, "<Espaço> e membros" primeiro, uma seção por integração, "Avançado" por último. Sem telas de Tools MCP nem Sobre.
- **Integrações**: `src/client/components/integration.tsx`, sempre na ordem `IntegrationStatus` (selo e onde fica a chave, com o comando para copiar), `IntegrationCard` com `EnableRow`, `IntegrationMessages`, os campos (`IntegrationField`, `SecretField`: o segredo nunca volta inteiro) e `IntegrationActions` (Salvar configuração e Testar conexão). Conta da pessoa (OAuth): `OAuthAccount`.
- **Tools MCP**: nomes `list_* / get_* / create_* / update_* / delete_*`, `risk` sempre, a tool chama o mesmo serviço da tela; as instruções do app dizem "never guess ids: call list_* first".
- **Testes**: `src/test/base/` (`memoryDb`, pessoas de teste, `accessContract`). Todo recurso com dono passa pelo `accessContract`.
- **Migrations**: `pnpm run db:generate --name <o-que-muda>`; nunca edite uma que já subiu; dados antigos numa migration separada; D1 aceita até 100 valores por comando.
- **Deploy** só pela nuvem (ambiente mv-cloud): `bash scripts/deploy.sh` (`--first` no primeiro deploy). Nunca `wrangler deploy` nem `pnpm run deploy --`.
<!-- base:end -->
