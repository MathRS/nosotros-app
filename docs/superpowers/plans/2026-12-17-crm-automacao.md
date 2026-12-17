# CRM Automação Residencial — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** CRM próprio (quadros Vendas e Obra, clientes, Hoje, Horas com KPIs, usuários) rodando num servidor caseiro atrás do Tailscale.

**Architecture:** Um processo Node/Express escutando em `127.0.0.1:3000`, banco `node:sqlite` num arquivo, API JSON em `/api/*` e front em HTML/CSS/JS puro servido de `public/`. `tailscale serve` faz o HTTPS. Regras de negócio puras (etapas, validação, KPIs de horas) em módulos sem Express, testados direto.

**Tech Stack:** Node ≥ 22.13 (recomendado 24 LTS), Express 4, `node:sqlite`, `node:crypto`, `node:test`, Playwright (só no teste e2e, já instalado no ambiente de dev).

**Spec:** `docs/superpowers/specs/2026-12-17-crm-automacao-design.md`

## Global Constraints

- Tudo dentro de `crm/`; não tocar `app.py`, `server.js`, `package.json` da raiz.
- Dependências de runtime: **apenas `express`**. Nada de ORM, framework de front, lib de validação ou de sessão.
- CommonJS (`require`), como o `server.js` existente. Nomes de domínio em português.
- App escuta só em `127.0.0.1`; porta em `CRM_PORTA` (padrão 3000); banco em `CRM_BANCO` (padrão `crm/dados/crm.db`); origem pública em `CRM_ORIGEM` (ex.: `https://servidor.tailnet.ts.net`).
- Senha: `crypto.scrypt`, sal 16 bytes por usuário, mínimo 10 caracteres.
- Sessão: token 32 bytes, cookie `crm_sessao` `HttpOnly; Secure; SameSite=Strict; Path=/`; banco guarda só `sha256(token)`; expira 7 dias sem uso (renova a cada requisição).
- Bloqueio de login: 5 falhas → 15 min, por e-mail e por IP (IP real via `X-Forwarded-For`, `trust proxy` = `loopback`).
- Requisições não-GET em `/api` exigem `Origin` igual a `CRM_ORIGEM` (403 caso contrário).
- Cabeçalhos: `Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; frame-ancestors 'none'`, `X-Frame-Options: DENY`, `Referrer-Policy: same-origin`, `Strict-Transport-Security: max-age=31536000`, `X-Content-Type-Options: nosniff`.
- SQL sempre com parâmetros. Front renderiza texto do usuário só via `textContent`/`createElement`, nunca `innerHTML` com dados.
- Dinheiro em centavos (inteiro). Datas `YYYY-MM-DD`; instantes ISO 8601 UTC.
- Erros da API: `400 {erros: {campo: "mensagem"}}`, `401`, `403`, `404 {erro}`. Instalador recebe **404** (não 403) para negócio/cliente que não é dele.
- Etapas (chaves fixas):
  - `vendas`: `andon, contato, visita, orcamento, fechado`
  - `obra`: `andon, preparacao, execucao, retrabalho, fila_validacao, validacao, setup, concluido`
- Dispositivos (lista fixa): `iluminacao, cortinas, som, cameras, fechaduras, climatizacao, rede, outros`.
- Constantes: parado = 7 dias; manutenção = +6 meses após Concluído; ritmo = média dos últimos 14 dias; backup mantém 30 arquivos.

## Review Focus

1. **Todo mundo chega como 127.0.0.1** (via `tailscale serve`): o bloqueio por IP não pode travar todos os usuários por causa de um → usar `X-Forwarded-For`. Teste na Task 3.
2. **Instalador abrindo `/api/negocios/:id` de outro pelo ID** (IDOR) → 404, também em apontamentos/atividades desse negócio. Teste na Task 5.
3. **Cronômetro iniciado duas vezes** (duas abas, esqueceu ligado): no máximo um ativo por usuário; iniciar fecha o anterior. Teste na Task 7.
4. **Mover para etapa de outro quadro** (ex.: negócio de Vendas para `setup`) ou chave inexistente → 400. Teste na Task 5.
5. **Arquivados vazando**: negócio arquivado não aparece nos quadros, no Hoje nem nos KPIs de Horas. Testes nas Tasks 5, 6 e 7.

---

## Estrutura de arquivos

```
crm/
  package.json            scripts: start, test, e2e, criar-usuario, backup
  src/
    banco.js              abrirBanco(caminho) — abre e aplica schema.sql
    schema.sql
    etapas.js             quadros/etapas, transições
    validar.js            validadores de corpo de requisição
    auth.js               senhas, sessões, limitador, middlewares
    seguranca.js          cabeçalhos + checagem de Origin
    permissoes.js         filtros SQL por perfil
    kpi-horas.js          avanço, ritmo, término, status (puro)
    rotas/sessao.js clientes.js negocios.js atividades.js horas.js usuarios.js
    app.js                criarApp({db, origem})
    servidor.js           listen 127.0.0.1
  scripts/criar-usuario.js backup.js
  public/
    login.html index.html
    css/app.css
    js/api.js app.js kanban.js painel-negocio.js clientes.js hoje.js horas.js usuarios.js
  deploy/crm.service crm-backup.service crm-backup.timer
  test/ajuda.js *.test.js e2e.test.js
  README.md
```

## Modelo de dados (`schema.sql`)

```sql
usuarios(id INTEGER PK, nome TEXT NOT NULL, email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  senha_hash TEXT NOT NULL, perfil TEXT NOT NULL CHECK(perfil IN ('admin','instalador')),
  ativo INTEGER NOT NULL DEFAULT 1, criado_em TEXT NOT NULL)
sessoes(token_hash TEXT PK, usuario_id INTEGER NOT NULL REFERENCES usuarios, expira_em TEXT NOT NULL)
clientes(id, nome NOT NULL, telefone, email, endereco, observacoes, criado_em)
negocios(id, cliente_id NOT NULL REFERENCES clientes, titulo NOT NULL,
  quadro TEXT NOT NULL CHECK(quadro IN ('vendas','obra')), etapa TEXT NOT NULL,
  etapa_desde TEXT NOT NULL, etapa_antes_andon TEXT, motivo_andon TEXT,
  valor_centavos INTEGER NOT NULL DEFAULT 0, comodos TEXT, dispositivos TEXT NOT NULL DEFAULT '[]',
  etiquetas TEXT NOT NULL DEFAULT '[]', data_instalacao TEXT, prazo TEXT,
  horas_estimadas REAL, responsavel_id REFERENCES usuarios, participante_id REFERENCES usuarios,
  arquivado_em TEXT, motivo_arquivo TEXT, criado_em, atualizado_em)
atividades(id, negocio_id REFERENCES negocios, cliente_id REFERENCES clientes,
  tipo TEXT CHECK(tipo IN ('nota','followup','manutencao')), texto NOT NULL,
  vencimento TEXT, concluida INTEGER DEFAULT 0, automatica INTEGER DEFAULT 0,
  autor_id REFERENCES usuarios, criado_em,
  CHECK(negocio_id IS NOT NULL OR cliente_id IS NOT NULL))
apontamentos(id, negocio_id NOT NULL REFERENCES negocios, usuario_id NOT NULL REFERENCES usuarios,
  data TEXT NOT NULL, inicio TEXT, fim TEXT, horas REAL, observacao TEXT)
```
`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;` Índices em `negocios(quadro, etapa)`, `atividades(vencimento)`, `apontamentos(negocio_id, data)`.
Apontamento ativo = `inicio NOT NULL AND fim IS NULL` (horas NULL até parar).

---

### Task 1: Base do projeto, banco e etapas

**Files:**
- Create: `crm/package.json`, `crm/.gitignore` (`dados/`, `node_modules/`, `backups/`), `crm/src/banco.js`, `crm/src/schema.sql`, `crm/src/etapas.js`
- Test: `crm/test/banco.test.js`, `crm/test/etapas.test.js`

**Interfaces:**
- Produces:
  - `abrirBanco(caminho: string) -> DatabaseSync` (`':memory:'` aceito; cria pasta se preciso; aplica schema idempotente)
  - `QUADROS: {vendas: string[], obra: string[]}` (ordem acima); `NOMES_ETAPA: {[chave]: string}` ("Visita técnica", "Fila de validação"…)
  - `etapaValida(quadro, etapa) -> boolean`
  - `aplicarMovimento(negocio, novaEtapa, {motivo?}) -> {quadro, etapa, etapa_antes_andon, motivo_andon, criarManutencao: boolean} | {erro: string}`

- [ ] **Step 1: Testes que falham**
  - `banco`: após `abrirBanco(':memory:')`, `sqlite_master` lista as 6 tabelas; chamar o schema duas vezes não quebra; `foreign_keys` = 1.
  - `etapas`:
    - `etapaValida('vendas','setup') === false`, `etapaValida('obra','setup') === true`, `etapaValida('vendas','xyz') === false`
    - mover vendas→`fechado` devolve `{quadro:'obra', etapa:'preparacao'}`
    - mover para `andon` sem motivo → `{erro}`; com motivo → `etapa_antes_andon` = etapa atual
    - de `andon` para qualquer etapa do mesmo quadro limpa `etapa_antes_andon`/`motivo_andon`
    - mover obra→`concluido` → `criarManutencao: true`; qualquer outra → `false`
- [ ] **Step 2:** `cd crm && npm test` → FAIL (módulos inexistentes). `npm test` = `node --test test/`.
- [ ] **Step 3:** Implementar `banco.js`, `schema.sql`, `etapas.js`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `crm: base, banco e etapas`.

### Task 2: Validação

**Files:** Create `crm/src/validar.js`; Test `crm/test/validar.test.js`

**Interfaces:**
- Produces — cada um `(corpo: object, {parcial?: boolean}) -> {ok: true, valor} | {ok: false, erros: {[campo]: string}}`; `valor` contém só campos conhecidos, já normalizados (trim, telefone só dígitos, arrays como JSON string):
  - `validarCliente` — nome 1–120 obrig.; telefone 10–13 dígitos após remover não-dígitos (opcional); email com `@` e `.` ≤ 160 (opcional); endereco ≤ 300; observacoes ≤ 2000
  - `validarNegocio` — cliente_id inteiro > 0 obrig.; titulo 1–120; valor_centavos inteiro 0..10_000_000_000; comodos ≤ 500; dispositivos ⊂ lista fixa; etiquetas ≤ 10 itens, cada 1–30 chars sem espaço; data_instalacao/prazo data válida; horas_estimadas número 0..10000; responsavel_id/participante_id inteiro ou null
  - `validarAtividade` — tipo ∈ enum; texto 1–2000; vencimento data válida (obrig. se tipo ≠ nota)
  - `validarApontamento` — data válida não futura; horas número > 0 e ≤ 24; observacao ≤ 500
  - `validarUsuario` — nome 1–120; email; senha ≥ 10 (obrig. só na criação); perfil ∈ enum
  - `dataValida(s) -> boolean` (rejeita `2026-02-30`)
  - `parcial: true` = edição: ausentes ignorados, obrigatórios só validados se presentes
  - Campos desconhecidos ignorados; corpo não-objeto → `{ok:false, erros:{_:'corpo inválido'}}`

- [ ] **Step 1:** Testes: um caso válido e um inválido por regra acima, `dataValida('2026-02-30') === false`, telefone `"(11) 98888-7777"` → `"11988887777"`, campo extra `{admin:true}` não aparece em `valor`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `crm: validação`.

### Task 3: App, segurança, login e criação de usuário

**Files:**
- Create: `crm/src/auth.js`, `crm/src/seguranca.js`, `crm/src/rotas/sessao.js`, `crm/src/app.js`, `crm/scripts/criar-usuario.js`, `crm/test/ajuda.js`
- Test: `crm/test/auth.test.js`

**Interfaces:**
- Consumes: `abrirBanco`, `validarUsuario`
- Produces:
  - `criarApp({db, origem}) -> express.Application` — monta seguranca, `express.json({limit:'100kb'})`, `/api/sessao`, `exigirLogin` em todo `/api` exceto login, estático `public/` (`login.html` acessível sem login; `/` redireciona p/ `/login.html` sem sessão)
  - `hashSenha(senha) -> Promise<string>` formato `scrypt$<salHex>$<hashHex>`; `verificarSenha(senha, hash) -> Promise<boolean>` (`timingSafeEqual`)
  - `criarUsuario(db, {nome, email, senha, perfil}) -> Promise<number>`
  - `exigirLogin` (põe `req.usuario = {id, nome, perfil}`), `exigirAdmin` (403)
  - Rotas: `POST /api/sessao {email, senha}` → 200 `{id,nome,perfil}` + cookie | 401 `{erro:'E-mail ou senha inválidos'}` | 429 `{erro, tentarEmSegundos}`; `GET /api/sessao` → usuário atual | 401; `DELETE /api/sessao` → apaga sessão
  - `test/ajuda.js`: `iniciar(opcoes?: {hoje?, agora?}) -> Promise<{url, db, fechar(), entrar(email, senha) -> Promise<cookie>, req(cookie, metodo, caminho, corpo?) -> Promise<{status, corpo}>}>` — sobe em porta 0 com `origem = url`; `req` envia `Origin: url`
  - CLI: `npm run criar-usuario -- --nome "X" --email x@y --perfil admin` pede a senha no terminal (sem eco)

- [ ] **Step 1:** Testes:
  - login certo → 200 e `Set-Cookie` contém `HttpOnly`, `Secure`, `SameSite=Strict`
  - senha errada → 401 com mesma mensagem que e-mail inexistente
  - usuário inativo → 401
  - 5 falhas no mesmo e-mail → 6ª tentativa (mesmo com senha certa) 429
  - **Review Focus 1:** 5 falhas com `X-Forwarded-For: 100.64.0.1` não bloqueiam login de outro e-mail vindo de `X-Forwarded-For: 100.64.0.2`
  - `GET /api/clientes` sem cookie → 401
  - POST com `Origin: https://evil.example` → 403
  - resposta tem os 5 cabeçalhos de segurança
  - sessão com `expira_em` no passado → 401 e linha apagada
  - logout invalida cookie
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementar. Limitador em memória `Map`: `// shortcut: zera ao reiniciar o processo, suficiente para 15 usuários numa tailnet`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `crm: login, sessão e segurança`.

### Task 4: Clientes e permissões

**Files:** Create `crm/src/permissoes.js`, `crm/src/rotas/clientes.js`; Modify `crm/src/app.js`; Test `crm/test/clientes.test.js`

**Interfaces:**
- Produces:
  - `filtroNegocios(usuario) -> {sql: string, params: any[]}` — admin: `'1=1'`; instalador: `(n.responsavel_id = ? OR n.participante_id = ?)`
  - `podeVerNegocio(db, usuario, negocioId) -> negocio | null` (null também se não existe)
  - `podeVerCliente(db, usuario, clienteId) -> cliente | null` (instalador: só clientes com algum negócio dele)
  - `GET /api/clientes?busca=` (nome ou telefone, LIKE, máx 200) · `GET /api/clientes/:id` → `{...cliente, negocios:[...incl. arquivados], atividades:[...]}` · `POST` (admin) · `PATCH /:id` (admin) · `DELETE /:id` (admin; 409 se tiver negócios)

- [ ] **Step 1:** Testes: admin cria/edita/busca por trecho do telefone; POST inválido → 400 com `erros.nome`; instalador lista só clientes de seus negócios; instalador `GET` de cliente alheio → 404; instalador POST → 403; DELETE com negócio → 409.
- [ ] **Step 2–4:** FAIL → implementar → PASS.
- [ ] **Step 5:** Commit `crm: clientes e permissões`.

### Task 5: Negócios, movimento, Andon e arquivo

**Files:** Create `crm/src/rotas/negocios.js`; Modify `crm/src/app.js`; Test `crm/test/negocios.test.js`

**Interfaces:**
- Consumes: `aplicarMovimento`, `validarNegocio`, `filtroNegocios`, `podeVerNegocio`
- Produces:
  - `GET /api/negocios?quadro=vendas|obra&responsavel=&busca=&arquivados=1` → lista com `cliente_nome`, `responsavel_nome`, `participante_nome`, `comentarios` (count notas não automáticas), `dias_parado` (dias desde `etapa_desde`). Sem `arquivados=1` exclui arquivados.
  - `GET /api/negocios/:id` → negócio + `atividades` + `horas_realizadas`
  - `POST /api/negocios` (admin) → começa em `vendas/contato` (ou `etapa` informada válida do quadro)
  - `PATCH /api/negocios/:id` — campos de `validarNegocio` parcial (instalador não muda `responsavel_id`/`participante_id`/`valor_centavos`)
  - `POST /api/negocios/:id/mover {etapa, motivo?}` → negócio atualizado; registra atividade `nota` automática `"Movido de <Nome> para <Nome> por <usuário>"` (+ motivo se Andon); se `criarManutencao`, cria `manutencao` com vencimento = hoje + 6 meses (fim do mês se dia não existe: 31/08 → 28/02)
  - `POST /api/negocios/:id/resolver-andon` → volta para `etapa_antes_andon` (400 se não está no Andon)
  - `POST /api/negocios/:id/arquivar {motivo}` (admin ou responsável; motivo 1–300 obrig.) · `POST /api/negocios/:id/desarquivar`
  - `DELETE /api/negocios/:id` (admin)

- [ ] **Step 1:** Testes:
  - criar → aparece em `quadro=vendas` etapa `contato`
  - mover para `fechado` → some de vendas, aparece em `obra/preparacao`, e há nota automática
  - **Review Focus 4:** mover negócio de vendas para `setup` → 400; etapa `xyz` → 400
  - Andon sem motivo → 400; com motivo → `resolver-andon` volta à etapa anterior
  - mover para `concluido` cria manutenção com vencimento +6 meses (usar data fixa injetável: `criarApp({db, origem, hoje: () => '2026-08-31'})` → `2027-02-28`)
  - **Review Focus 5:** arquivado não aparece em `GET ?quadro=obra`, aparece com `arquivados=1` e na ficha do cliente; desarquivar volta
  - arquivar sem motivo → 400; instalador não-responsável arquivando → 403
  - **Review Focus 2:** instalador `GET`, `PATCH`, `mover` em negócio alheio → 404
  - instalador tentando mudar `valor_centavos` → campo ignorado (valor inalterado)
- [ ] **Step 2–4:** FAIL → implementar → PASS. (Acrescentar opção `hoje` a `criarApp`, padrão data local de hoje.)
- [ ] **Step 5:** Commit `crm: negócios, Andon e arquivo`.

### Task 6: Atividades e Hoje

**Files:** Create `crm/src/rotas/atividades.js`; Modify `crm/src/app.js`; Test `crm/test/atividades.test.js`

**Interfaces:**
- Produces:
  - `POST /api/atividades {negocio_id | cliente_id, tipo, texto, vencimento?}` (permissão pelo negócio/cliente)
  - `PATCH /api/atividades/:id {concluida?, texto?, vencimento?}` · `DELETE /api/atividades/:id` (autor ou admin; automáticas não podem ser apagadas → 403)
  - `GET /api/hoje` → `{atrasadas: [...], hoje: [...]}` — `tipo IN (followup, manutencao)`, `concluida = 0`, `vencimento <= hoje`, negócio não arquivado, filtrado por perfil; inclui `cliente_nome`, `cliente_telefone`, `negocio_titulo`

- [ ] **Step 1:** Testes: follow-up de ontem em `atrasadas`, de hoje em `hoje`, de amanhã em nenhum; concluir remove do Hoje; **Review Focus 5:** atividade de negócio arquivado fora do Hoje; instalador só vê as dos seus negócios; nota sem vencimento OK, follow-up sem vencimento 400; apagar automática → 403.
- [ ] **Step 2–4:** FAIL → implementar → PASS.
- [ ] **Step 5:** Commit `crm: atividades e Hoje`.

### Task 7: Horas — apontamentos e KPIs

**Files:** Create `crm/src/kpi-horas.js`, `crm/src/rotas/horas.js`; Modify `crm/src/app.js`; Test `crm/test/kpi-horas.test.js`, `crm/test/horas.test.js`

**Interfaces:**
- Produces (puro, `kpi-horas.js`):
  - `avanco(realizado, estimado, concluido) -> number | null` — `null` se estimado vazio/0; `100` se concluído; senão `min(99, round(100 * realizado / estimado))`
  - `ritmo(apontamentos: {data, horas}[], hoje) -> number` — soma das horas com `data` em `(hoje-14, hoje]` ÷ 14
  - `terminoProjetado(realizado, estimado, ritmoHDia, hoje) -> string | null` — restante = `max(0, estimado - realizado)`; restante 0 → `hoje`; ritmo 0 ou estimado vazio → `null`; senão `hoje + ceil(restante / ritmo)` dias
  - `status({concluido, prazo, termino, hoje}) -> 'concluido'|'atrasado'|'em_risco'|'no_prazo'` — nessa ordem: concluído; prazo < hoje → atrasado; termino && prazo && termino > prazo → em_risco; senão no_prazo
- Produces (rotas):
  - `POST /api/horas/iniciar {negocio_id}` → fecha qualquer apontamento ativo do usuário (fim=agora, horas calculadas, 2 casas) e abre novo
  - `POST /api/horas/parar` → fecha o ativo (400 se nenhum) · `GET /api/horas/ativo` → apontamento ativo ou `null`
  - `POST /api/horas {negocio_id, data, horas, observacao?}` (manual) · `PATCH/DELETE /api/horas/:id` (dono ou admin)
  - `GET /api/horas/resumo?de=&ate=&negocio=&usuario=` →
    `{kpis: {horas_periodo, pct_estimado_consumido, acima_estimado, em_risco}, projetos: [{id, titulo, cliente_nome, etapa, estimado, realizado, restante, avanco, ritmo, termino, prazo, status, serie: [{data, acumulado}]}], por_pessoa: [{usuario_id, nome, horas}]}`
    — projetos = negócios do quadro `obra` não arquivados (concluídos incluídos com status `concluido`); `realizado` é total histórico; `horas_periodo`/`por_pessoa` respeitam `de`/`ate` (padrão: últimos 30 dias); instalador vê só os seus; `pct_estimado_consumido` = Σrealizado ÷ Σestimado dos ativos com estimativa

- [ ] **Step 1:** Testes puros:
  - `avanco(5,10,false)===50`, `avanco(12,10,false)===99`, `avanco(3,10,true)===100`, `avanco(3,0,false)===null`
  - `ritmo` ignora lançamento de 15 dias atrás
  - `terminoProjetado(6,10,2,'2026-12-17')==='2026-12-19'`, ritmo 0 → `null`, realizado ≥ estimado → hoje
  - `status` cobre os 4 casos
- [ ] **Step 2:** Testes de rota:
  - **Review Focus 3:** iniciar em A, iniciar em B → A fechado com horas > 0 (injetar relógio: `criarApp({..., agora: () => Date})`), só B ativo
  - parar sem ativo → 400
  - manual com `horas: 25` → 400; data futura → 400
  - resumo: projeto com estimado 10 e 4h lançadas → `avanco 40`, status coerente
  - **Review Focus 5:** negócio arquivado fora de `projetos` e dos KPIs
  - instalador não aponta em negócio alheio → 404
- [ ] **Step 3–5:** FAIL → implementar → PASS.
- [ ] **Step 6:** Commit `crm: horas e KPIs`.

### Task 8: Usuários (admin)

**Files:** Create `crm/src/rotas/usuarios.js`; Modify `crm/src/app.js`; Test `crm/test/usuarios.test.js`

**Interfaces:**
- Produces: `GET /api/usuarios` (qualquer logado: `id, nome, perfil, ativo` — usado para atribuir responsável e filtros) · `POST /api/usuarios` (admin) · `PATCH /api/usuarios/:id {nome?, perfil?, ativo?, senha?}` (admin; desativar ou trocar senha apaga as sessões dele; admin não pode desativar/rebaixar a si mesmo → 400; nunca retorna `senha_hash`)

- [ ] **Step 1:** Testes: instalador POST → 403; e-mail duplicado → 400 `erros.email`; desativar usuário logado → próxima requisição dele 401; admin desativando a si → 400; resposta nunca contém `senha_hash`.
- [ ] **Step 2–4:** FAIL → implementar → PASS.
- [ ] **Step 5:** Commit `crm: usuários`.

### Task 9: Front — casca, login, quadros e painel do negócio

**Files:** Create `crm/public/login.html`, `index.html`, `css/app.css`, `js/api.js`, `js/app.js`, `js/kanban.js`, `js/painel-negocio.js`

**Interfaces:**
- Consumes: todas as rotas acima.
- Produces:
  - `api(metodo, caminho, corpo?) -> Promise<any>` — em 401 redireciona para `/login.html`; em 400 lança `{erros}`
  - Roteamento por hash: `#/vendas`, `#/obra`, `#/clientes`, `#/clientes/:id`, `#/hoje`, `#/horas`, `#/usuarios`; `app.js` monta barra lateral e chama `render<Tela>(elemento)`
  - `abrirPainelNegocio(id)` (exportado para outras telas)

Comportamento (do spec):
- Barra lateral escura com ícones + nome (Vendas, Obra, Clientes, Hoje, Horas, Usuários só admin), topo claro com busca e nome do usuário/sair.
- Quadro: abas **Kanban | Lista**; filtro por responsável; busca; colunas com cabeçalho em seta colorida (Andon/Retrabalho `#e53935`, validações `#fb8c00`, Setup `#d81b60`, demais `#43a047`) mostrando nome, contagem e soma de valor em R$; botão "+" por coluna (admin) abre criação naquela etapa.
- Card: título, cliente, selo de prazo (vencido: vermelho `-N dias`; até 1 dia: verde `Hoje`/`Amanhã`; sem: `Sem prazo`), etiquetas `#x`, círculos com iniciais do responsável e participante, balão com nº de comentários; borda âmbar se `dias_parado > 7` (exceto Andon/Concluído).
- Arrastar e soltar (HTML5 DnD) chama `mover`; soltar no Andon abre prompt de motivo; botão "⋯ Mover para…" no card (lista de etapas do quadro) para celular.
- Painel lateral do negócio: edita campos (valor digitado em `1.500,00` → centavos), dispositivos como checkboxes, etiquetas, responsável/participante, botões Mover, Resolver Andon, Arquivar (pede motivo), cronômetro Iniciar/Parar, lista de atividades + nova nota/follow-up.
- Responsivo: < 768px colunas com rolagem horizontal e snap; painel ocupa a tela.

- [ ] **Step 1:** Implementar seguindo o layout acima (aplicar o skill frontend-design para a direção visual inspirada no Bitrix, sem logo/marca do Bitrix).
- [ ] **Step 2:** Verificar manualmente com o servidor rodando (`npm run dev` com `CRM_ORIGEM=http://127.0.0.1:3000`, ver Task 12) e screenshot via Playwright em 1440px e 390px: login, criar cliente+negócio, arrastar até Fechado → aparece em Obra.
- [ ] **Step 3:** Commit `crm: front dos quadros`.

### Task 10: Front — Clientes, Hoje e Usuários

**Files:** Create `crm/public/js/clientes.js`, `hoje.js`, `usuarios.js`

- Clientes: busca ao digitar (debounce 250 ms), lista; ficha com dados editáveis, botão WhatsApp `https://wa.me/55<telefone>` (sem `55` se o número já começa com 55 e tem 12–13 dígitos), negócios (arquivados com etiqueta "Arquivado" e botão desarquivar), anotações.
- Hoje: duas seções (Atrasadas, Hoje), cada item com cliente, negócio, botão WhatsApp e "Feito"; layout celular primeiro.
- Usuários (admin): tabela, criar, trocar perfil, ativar/desativar, redefinir senha.

- [ ] **Step 1:** Implementar.
- [ ] **Step 2:** Verificação manual + screenshot 390px do Hoje.
- [ ] **Step 3:** Commit `crm: front clientes, hoje e usuários`.

### Task 11: Front — Horas

**Files:** Create `crm/public/js/horas.js`

- Antes de desenhar, aplicar o skill `dataviz`.
- Filtros: período (padrão 30 dias), projeto, pessoa.
- 4 KPIs em blocos no topo (horas no período, % do estimado consumido, acima do estimado, em risco).
- Tabela por projeto com colunas do resumo; status como selo colorido; clique abre gráfico.
- Gráfico SVG próprio (sem biblioteca): linha do acumulado, linha horizontal do estimado, segmento pontilhado de hoje até `termino` no valor estimado, marca vertical no prazo.
- Tabela horas por pessoa.
- Lançamento manual de horas (form simples) nesta página também.

- [ ] **Step 1:** Implementar.
- [ ] **Step 2:** Verificação manual com dados de exemplo + screenshot.
- [ ] **Step 3:** Commit `crm: página de horas`.

### Task 12: Operação — servidor, backup, systemd, README e e2e

**Files:**
- Create: `crm/src/servidor.js`, `crm/scripts/backup.js`, `crm/deploy/crm.service`, `crm/deploy/crm-backup.service`, `crm/deploy/crm-backup.timer`, `crm/README.md`, `crm/test/backup.test.js`, `crm/test/e2e.test.js`

**Interfaces:**
- Produces:
  - `servidor.js`: lê `CRM_PORTA`, `CRM_BANCO`, `CRM_ORIGEM` (aborta com mensagem clara se `CRM_ORIGEM` ausente), `listen(porta, '127.0.0.1')`
  - `fazerBackup(db, pasta, manter = 30) -> string` (caminho do arquivo) — `VACUUM INTO '<pasta>/crm-AAAA-MM-DD-HHMMSS.db'`, apaga os mais antigos além de `manter`; CLI `npm run backup -- --pasta /mnt/backup/crm`
  - scripts: `start` (servidor), `dev` (servidor com `CRM_ORIGEM=http://127.0.0.1:3000`), `e2e` (`node --test test/e2e.test.js`); `test` exclui e2e
- systemd: `crm.service` (`Restart=always`, usuário dedicado `crm`, `NoNewPrivileges=yes`, `ProtectSystem=strict`, `ReadWritePaths` do banco e backups); timer diário 03:00 com `Persistent=true`.
- README em português, passo a passo: instalar Node 24, `npm ci --omit=dev`, criar usuário de sistema, instalar Tailscale e `tailscale serve --bg 3000`, definir `CRM_ORIGEM` com a URL `.ts.net`, `npm run criar-usuario`, ativar serviço e timer, **restaurar backup** (parar serviço, copiar arquivo, iniciar), convidar instalador (compartilhar máquina na tailnet + criar usuário).

- [ ] **Step 1:** Teste `backup`: insere cliente, faz backup, abre o arquivo com `abrirBanco` e encontra o cliente; com 32 backups e `manter=30`, restam 30.
- [ ] **Step 2:** FAIL → implementar → PASS.
- [ ] **Step 3:** E2E Playwright (`require('playwright')`): sobe app em porta 0 com banco temporário + admin; login; cria cliente; cria negócio; move até `fechado`; confirma card em `#/obra`; inicia e para cronômetro; abre `#/horas` e vê o projeto na tabela. `npm run e2e` → PASS.
- [ ] **Step 4:** `npm test && npm run e2e` → tudo PASS.
- [ ] **Step 5:** Commit `crm: operação, backup e README`.
