# CRM próprio — Automação Residencial

Data: 2026-12-17 · Status: aguardando aprovação

## Por quê

O dono de um negócio de automação residencial quer um CRM do seu jeito, sem depender
do Bitrix24 (cujo plano grátis, desde set/2026, aparentemente não tem mais API).
Hoje usa só ele; no futuro, instaladores (até 15 usuários no total).
Roda num servidor em casa, acessado pelo celular e pelo computador.

## Objetivos

- Acompanhar cada negócio do primeiro contato até a instalação concluída, num **kanban**.
- Ficha de cliente com contato, endereço, projetos e anotações.
- Não esquecer follow-ups nem manutenções (tela "Hoje").
- Seguro: login, HTTPS, validação de tudo que entra.
- Pronto para até 15 usuários com perfis admin / instalador.

## Não-objetivos (agora)

Controle de horas dentro do card (fica na página Horas), orçamento em PDF, financeiro/contas, integração com WhatsApp além de link `wa.me`,
e-mail, app nativo, vários negócios/empresas no mesmo sistema, importação do Bitrix.

## Anti-objetivos (falha mesmo se "funcionar")

- Perder dados (sem backup, ou backup que nunca foi testado).
- CRM acessível pela internet aberta.
- Manutenção trabalhosa: precisa rodar meses sem mexer.
- Visual que copia a marca/telas do Bitrix (inspiração sim, cópia não).

## Restrições

- Servidor caseiro, hardware desconhecido (pode ser Raspberry Pi) → leve, sem compilação nativa.
- Acesso **somente via Tailscale** (decisão do usuário).
- Código na pasta `crm/` deste repositório (que contém outro app, sem relação).

## Abordagens consideradas

| | Abordagem | Troca | Decisão |
|---|---|---|---|
| A | Node + Express + SQLite, um processo, front em HTML/JS puro | Mínimo de peças; backup = copiar um arquivo | **Escolhida** |
| B | Next.js + Postgres em Docker | Padrão de mercado, mas 3–4 peças para manter em casa; exagero para 15 usuários | Descartada |
| C | CRM open source pronto (EspoCRM, Twenty) | Pronto rápido, mas o negócio se adapta à ferramenta — oposto do pedido | Descartada |
| — | Streamlit (já no repo) | Ruim para kanban e controle de login | Descartada |

Acesso: Tailscale (escolhido) vs Cloudflare Tunnel vs porta aberta + Caddy.
Tailscale: nenhuma porta aberta, HTTPS automático, convidar instalador = convidar aparelho.

## Design

### Acesso e HTTPS
- App escuta **apenas em `127.0.0.1:3000`**.
- `tailscale serve --bg 3000` publica em `https://<maquina>.<tailnet>.ts.net` com certificado automático.
- Só aparelhos da tailnet chegam ao login. O login continua obrigatório (defesa em camadas).

### Stack
- Node **24 LTS** (mínimo 22.13), Express (já no repo), banco com `node:sqlite` (embutido, sem compilação).
- Front: HTML + CSS + JS puro servido pelo Express; kanban com drag-and-drop nativo (+ botão "mover para…" no celular, onde arrastar é ruim).
- Testes com `node:test`.

### Segurança
- Senha: `crypto.scrypt` com sal por usuário; mínimo 10 caracteres.
- Sessão: token aleatório (32 bytes) em cookie `HttpOnly; Secure; SameSite=Strict`, guardado no banco, expira após 7 dias sem uso; logout apaga.
- Bloqueio: 5 tentativas erradas → 15 min de espera (por e-mail e por IP).
- CSRF: `SameSite=Strict` + checagem do cabeçalho `Origin` em toda requisição que altera dados.
- Cabeçalhos: CSP sem script inline, `X-Frame-Options: DENY`, `Referrer-Policy: same-origin`, HSTS.
- SQL sempre parametrizado; texto do usuário renderizado via `textContent` (nunca `innerHTML`).
- Validação no servidor de **todo** corpo de requisição (tipos, tamanhos, enums, datas, telefone); erro 400 com mensagem por campo. Validação no navegador é só conforto.
- Primeiro admin criado por comando no servidor (`npm run criar-usuario`), sem tela de cadastro público.

### Perfis
- **admin**: tudo, inclusive usuários e excluir registros.
- **instalador**: vê e edita só negócios atribuídos a ele (e os clientes deles); não exclui, não gerencia usuários.

### Dados
- `usuarios` (nome, email único, hash, perfil, ativo)
- `clientes` (nome, telefone, email, endereço, observações)
- `negocios` (cliente, título, etapa, valor em **centavos**, cômodos, dispositivos [lista fixa: iluminação, cortinas, som, câmeras, fechaduras, climatização, rede/Wi-Fi, outros], data de instalação, prazo, etiquetas, responsável, participante, `etapa_desde`)
- `atividades` (negócio ou cliente, tipo: nota | follow-up | manutenção, texto, vencimento, concluída, autor)
- `apontamentos` (negócio, usuário, início, fim, horas, observação) — horas trabalhadas
- `sessoes`

Negócio ganha também: `horas_estimadas` e `arquivado` (sim/não, data, motivo).

Dois quadros kanban (etapas fixas no código), baseados no quadro de tarefas que o usuário já usa no Bitrix:

- **Vendas**: Andon → Contato → Visita técnica → Orçamento enviado → Fechado.
- **Obra** (o negócio entra aqui ao ser Fechado): Andon → Preparação → Execução → Retrabalho → Fila de validação → Validação → Setup → Concluído.
  Leitura para automação residencial: Preparação = compra de material/agenda; Execução = instalação; Retrabalho = correção após teste; Validação = cliente testa e aceita; Setup = programação de cenas/app e entrega.

**Andon** (primeira coluna, vermelha, nos dois quadros): negócio com problema que pede ação; motivo obrigatório; volta para a etapa anterior quando resolvido.
Cores dos cabeçalhos como no exemplo: Andon e Retrabalho vermelhos; Preparação, Execução, Concluído (e etapas de Vendas) verdes; validações laranja; Setup magenta.

### Regras
- Mudar de etapa registra uma nota automática ("movido de X para Y por Fulano").
- Ao entrar em **Fechado** (Vendas): o negócio passa para Preparação (Obra).
- Ao entrar em **Concluído**: cria manutenção para +6 meses.
- **Arquivar** (botão no painel do negócio, qualquer etapa; mais à mão no Andon): motivo obrigatório; some dos quadros, continua na ficha do cliente e numa lista "Arquivados" (filtro), de onde pode ser desarquivado. Admin e responsável podem arquivar.
- Horas: cronômetro play/stop no painel do negócio (um ativo por usuário; iniciar outro para o anterior) e lançamento manual (data + horas) para quem esqueceu; editar/excluir só o próprio apontamento (admin: todos).
- Card parado há mais de 7 dias na mesma etapa (exceto Concluído/Andon) fica destacado.

### Telas
1. **Login**
2. **Vendas** e **Obra** (kanban) — abas Kanban / Lista como no Bitrix; cabeçalho da coluna com nome, contagem e total de valor; botão "+" no topo da coluna cria card ali; filtro por responsável e busca.
   Card (como no exemplo): título, cliente, selo de prazo (vermelho "-3 dias" se vencido, verde "Amanhã" se próximo, "Sem prazo"), etiquetas (#imprevisto etc.), avatares do responsável e participante, contador de comentários.
3. **Negócio** (painel lateral, como no Bitrix) — dados, dispositivos, atividades, mover etapa.
4. **Clientes** — busca por nome/telefone; ficha com botão WhatsApp (`wa.me`), negócios e anotações.
5. **Hoje** — follow-ups e manutenções vencidas/de hoje; marcar como feito.
6. **Horas** (página própria, fora dos cards) — filtros por período, projeto e pessoa.
   - KPIs no topo: horas lançadas no período; % do estimado consumido (todos os projetos ativos); projetos acima do estimado; projetos com término projetado depois do prazo.
   - Tabela por projeto: estimado, realizado, restante, avanço %, ritmo (h/dia, média dos últimos 14 dias), término projetado, prazo, status (no prazo / em risco / atrasado).
   - Gráfico por projeto: horas acumuladas no tempo com a linha do estimado e a projeção pontilhada até o término.
   - Horas por pessoa no período (para quando houver instaladores).
   - Regras: avanço = realizado ÷ estimado (no máximo 99% até Concluído; 100% em Concluído). Término projetado = hoje + restante ÷ ritmo; sem lançamentos recentes → "sem ritmo". Em risco = término projetado passa do prazo; Atrasado = prazo vencido e não concluído.
7. **Usuários** (admin) — criar, desativar, trocar perfil, redefinir senha.

Visual inspirado no Bitrix: barra lateral escura com ícones, topo claro, colunas com cabeçalho colorido por etapa, cards brancos com sombra leve. Fonte do sistema. Responsivo (celular primeiro na tela Hoje).

### Operação
- `systemd` service para o app (reinicia sozinho).
- Backup diário (`systemd` timer): cópia consistente do SQLite para pasta configurável, mantém 30 dias. README explica como restaurar — e o restore é testado.
- README passo a passo: instalar Node, Tailscale, app, criar admin, ativar backup.

## Deixado para quem constrói

Estrutura de pastas, nomes de rotas da API, ícones, paleta exata, formato das mensagens de erro.
