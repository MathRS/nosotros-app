# Como editar as penitências do Pelas Almas

Ninguém edita nada pelo app. As regras ficam em planilhas do Google, e quem pode mexer em cada
uma é definido pelo compartilhamento do Google.

| Quem | O que faz |
|---|---|
| **Macro** | Edita a planilha **Geral**: as penitências de todos, as festas gerais e a lista de missões. |
| **Coordenação** | Edita a planilha **da própria missão**: festas (como a da padroeira) e penitências que a missão acrescenta. |
| **Servo** | Não edita nada. Escolhe a missão no app (tela "Sobre") e recebe os lembretes. |

A missão só **acrescenta** às regras gerais. Ela não consegue tirar nem mudar uma penitência
geral.

## 1. Macro: criar a planilha Geral (uma vez)

1. No Google Drive, crie uma planilha chamada `Pelas Almas — Geral`.
2. Crie três abas com estes nomes exatos, sem acento: `Penitencias`, `Festas` e `Missoes`.
3. Em cada aba, importe o modelo correspondente da pasta `modelos/`: `geral-Penitencias.csv`,
   `geral-Festas.csv` e `geral-Missoes.csv`. Para importar, use **Arquivo → Importar → Fazer upload**
   e escolha **Substituir a página atual**.
4. Selecione tudo em cada aba e use **Formatar → Número → Texto simples**. Isso impede que o
   Google transforme datas e horários em outro formato.
5. Em **Compartilhar → Acesso geral**, escolha **Qualquer pessoa com o link → Leitor**. Só o
   Macro deve aparecer como **Editor**.
6. Mande o link da planilha para quem cuida do app. O ID dela (o trecho entre `/d/` e `/edit`)
   precisa ser colocado no app uma única vez.

## 2. Coordenação: criar a planilha da missão (uma vez)

1. Crie uma planilha chamada `Pelas Almas — Missão <nome>`.
2. Crie duas abas com estes nomes exatos: `Penitencias` e `Festas`. Importe os modelos
   `missao-Penitencias.csv` e `missao-Festas.csv`.
3. Formate tudo como **Texto simples**, como no passo 1.4.
4. Compartilhe como **Qualquer pessoa com o link → Leitor**. Os coordenadores da missão ficam
   como **Editores**.
5. Mande o link para o Macro. O Macro acrescenta uma linha na aba `Missoes` da Geral, com o
   nome da missão e esse link. Esse nome é o que aparece no app para o Servo escolher.

## 3. As colunas

### Aba `Penitencias`

| Coluna | O que escrever |
|---|---|
| `titulo` | Nome da penitência, como aparece no app. Obrigatório. |
| `tipo` | `sempre`, `dias da semana` ou `exceto festas`. Use `exceto festas` para algo que fica liberado em festas e solenidades. |
| `dias` | Só para `dias da semana`. Exemplo: `quinta` ou `sexta, sábado`. |
| `aviso_apps` | `sim` para avisar quando a pessoa abrir os apps que ela escolheu evitar nesses dias. |
| `hora`, `texto` | Lembrete do dia, por exemplo `07:00` e `Hoje é quinta: sem redes sociais.` Deixe vazio para não ter lembrete. |
| `dias_lembrete` | Para lembrar só em alguns dias, por exemplo `domingo`. Vazio = em todos os dias em que a penitência vale. |
| `texto_festa` | Só para `exceto festas`: texto mostrado nos dias de festa. `{festa}` é trocado pelo nome da festa. |
| `hora_vespera`, `texto_vespera` | Lembrete na véspera de cada festa, por exemplo `20:00` e `Amanhã é {festa}: doces permitidos.` |

### Aba `Festas`

| `data` | `nome` | `acao` |
|---|---|---|
| `20/09/2027` | `Festa da Padroeira` | `incluir` |
| `10/08/2027` | | `remover` |

- Use `incluir` para criar um dia de festa e `remover` para tirar uma festa que o app calcula
  sozinho.
- A tela "Sobre" do app mostra todas as festas e solenidades do ano.
- As datas valem só para o ano escrito, então revise esta aba todo ano.

### Aba `Missoes` (só na Geral)

| `nome` | `link` |
|---|---|
| `Missão São Paulo` | link da planilha da missão |

## 4. Quando as mudanças chegam

- O celular baixa as planilhas quando o app é aberto (uma vez por dia) e quando a pessoa troca
  de missão.
- A tela "Sobre" mostra quando as regras foram atualizadas pela última vez.
- **Se uma planilha tiver um erro** (uma data como `31/02/2027`, um dia escrito errado ou um
  `tipo` desconhecido), o app **ignora a planilha inteira** e continua com a última versão boa
  dela. Um erro na planilha de uma missão não afeta as outras missões nem as regras gerais. Se
  uma mudança não aparecer, confira o que foi digitado.
- Qualquer pessoa com o link consegue **ver** as planilhas, mas só os editores conseguem mudar.
  Não coloque dados pessoais nelas.
