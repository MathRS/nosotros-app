# Pelas Almas — design

## Intenção

App Android e iOS para os jovens do carisma Jovens Sarados (Igreja Católica) viverem as
penitências anuais pelas almas. O app lembra das penitências na hora certa e avisa quando a
pessoa abre um app que escolheu evitar. As regras mudam todo ano. A coordenação edita as
regras uma vez, e todos os celulares recebem a mudança sem atualizar o app.

Penitências de 2027 (o primeiro conjunto de regras):
- não usar redes sociais às quintas-feiras;
- doces e refrigerante só em festas e solenidades da Igreja;
- dormir no chão da noite de sexta para sábado;
- não comer chocolate, e todo chocolate recebido deve ser oferecido a uma criança pobre.

## Objetivos

- Uma tela "Hoje" com as penitências do dia. Ela avisa quando o dia é festa ou solenidade
  (por exemplo: "Hoje é Solenidade da Imaculada Conceição: doces permitidos").
- Um widget de tela inicial (Android e iOS) com o mesmo conteúdo da tela "Hoje".
- Notificações locais: no início de cada dia de restrição, na noite de sexta (dormir no chão),
  na véspera de festas e solenidades (doces liberados amanhã) e um lembrete periódico sobre os
  chocolates.
- Um aviso quando a pessoa abre, num dia de restrição, um app que ela escolheu.
- Regras editáveis num arquivo central, que o app baixa sozinho.
- Instruções dentro do app para configurar o aviso em cada sistema.

## Fora do escopo

- Bloquear apps de verdade e liberar com senha. Por decisão do usuário, o app só avisa e não
  tem senha.
- Contas, login e servidor próprio.
- Registro de penitências cumpridas, estatísticas e ranking.
- Tela de administração dentro do app. A coordenação edita o arquivo no GitHub.

## O que faria o app fracassar

- Avisar fora do dia de restrição, por exemplo a cada vez que o Instagram for aberto numa
  segunda-feira. Isso faria as pessoas desligarem o aviso.
- Ficar sem funcionar quando o celular está sem internet. A última versão das regras fica salva
  no celular.
- Errar uma festa ou solenidade.

## Restrições

- iOS: sem o Tempo de Uso da Apple (FamilyControls), o app não consegue detectar que outro app
  foi aberto. A detecção usa uma automação pessoal do app Atalhos ("Quando [app] for aberto")
  que a própria pessoa cria, uma para cada app.
- Android: a detecção usa a permissão "Acesso ao uso" (UsageStatsManager), que a pessoa concede
  nas configurações do celular. O Android exige uma notificação fixa enquanto o serviço de
  monitoramento roda. O serviço só roda nos dias de restrição.
- Os widgets e a detecção são nativos em cada plataforma.
- Publicação: conta Apple Developer (US$ 99 por ano) e Google Play (US$ 25, pagos uma vez).

## Abordagens consideradas

1. **Só aviso (escolhida):** Atalhos no iOS e "Acesso ao uso" no Android. Não precisa de
   aprovação especial da Apple e não tem senha. Por outro lado, a pessoa pode desligar o aviso
   quando quiser.
2. **Bloqueio real com senha pessoal:** usa o Tempo de Uso (iOS) e uma sobreposição na tela
   (Android). É a opção mais forte, mas depende da aprovação da Apple, que pode levar semanas.
3. **Aviso agora e bloqueio depois.** Foi descartada pelo usuário.

O usuário escolheu a abordagem 1 para lançar logo, sem depender de aprovações.

## Como funciona

### Arquivo de regras

O arquivo `regras/regras.json` fica neste repositório, que é público. O app baixa o arquivo
pelo endereço `raw.githubusercontent.com` ao abrir e uma vez por dia, e guarda a última versão
que funcionou. Se o arquivo vier inválido, o app ignora o novo e continua com o que tinha
guardado. Uma cópia do arquivo vai dentro do app para a primeira vez que ele é aberto.

Formato (exemplo de 2027):

```json
{
  "ano": 2027,
  "penitencias": [
    { "id": "redes", "titulo": "Sem redes sociais", "tipo": "dias_semana", "dias": [4],
      "avisoApps": true, "notificacao": { "hora": "07:00", "texto": "Hoje é quinta: sem redes sociais, pelas almas." } },
    { "id": "doces", "titulo": "Doces e refrigerante só em festas e solenidades", "tipo": "exceto_festas",
      "textoLiberado": "Hoje é {festa}: doces e refrigerante permitidos.",
      "notificacaoVespera": { "hora": "20:00", "texto": "Amanhã é {festa}: doces permitidos." } },
    { "id": "chao", "titulo": "Dormir no chão", "tipo": "dias_semana", "dias": [5],
      "notificacao": { "hora": "21:00", "texto": "Hoje é noite de dormir no chão." } },
    { "id": "chocolate", "titulo": "Nenhum chocolate — oferte a uma criança pobre", "tipo": "sempre",
      "notificacao": { "diasSemana": [0], "hora": "10:00", "texto": "Recebeu chocolate? Oferte a uma criança pobre." } }
  ],
  "festasExtras": [],
  "festasRemovidas": []
}
```

Os dias da semana seguem o padrão 0 = domingo até 6 = sábado. Tipos de penitência: `sempre`,
`dias_semana` e `exceto_festas`. Esses três tipos cobrem as penitências de 2027. Se um ano
precisar de um tipo novo, ele entra numa atualização do app.

### Festas e solenidades

Liberam doces e refrigerante as solenidades e as festas (grau "festa", por exemplo os apóstolos e a
Transfiguração), cerca de 45 dias por ano. Domingos comuns e os dias das oitavas não entram, a não
ser que o dia seja ele mesmo uma festa ou solenidade. Isso foi decidido pelo usuário.

O app calcula as datas sozinho a partir da Páscoa, seguindo o calendário litúrgico do Brasil,
com as transferências para o domingo (Epifania, Ascensão, São Pedro e São Paulo, Assunção e
Todos os Santos). Também entram as datas fixas, como Nossa Senhora Aparecida em 12 de outubro.
A coordenação pode acrescentar datas em `festasExtras` (por exemplo, a festa do padroeiro local)
e tirar datas em `festasRemovidas`.

### Aviso ao abrir um app

- **Android:** a pessoa escolhe os apps numa lista dos apps instalados no celular. Nos dias em
  que alguma regra tem `avisoApps`, um serviço com notificação fixa verifica o app que está na
  tela a cada poucos segundos. Quando um app escolhido aparece, o serviço envia a notificação
  "Hoje é quinta: penitência pelas almas" (no máximo uma vez a cada 10 minutos por app). Nos
  outros dias, o serviço não roda.
- **iOS:** o app oferece a ação "Avisar penitência" no Atalhos, por meio de App Intents. A
  pessoa cria uma automação "Quando [app] for aberto → Avisar penitência", com a opção
  "Executar imediatamente". A ação verifica as regras do dia: se for dia de restrição, mostra o
  aviso; se não for, não faz nada.

### Instruções no app

Uma tela "Configurar avisos" com o passo a passo de cada sistema. No iOS, o texto mostra cada
toque no app Atalhos e um botão que abre o Atalhos. No Android, um botão abre a tela de "Acesso
ao uso" e a tela também mostra a lista para escolher os apps.

### Telas

- **Hoje:** a data, a festa ou solenidade do dia (quando houver) e a lista das penitências que
  valem hoje.
- **Configurar avisos:** as instruções e, no Android, a escolha dos apps.
- **Sobre:** o ano das regras em vigor e a data em que foram atualizadas.

### Widget

Mostra o mesmo conteúdo da tela "Hoje": a data, a festa (quando houver) e até 4 penitências. Ele
se atualiza à meia-noite e sempre que o app baixa regras novas.

## Escolhas técnicas (decididas por mim)

- Expo (React Native, TypeScript) para as telas, as regras, o calendário e as notificações, com
  módulos nativos locais: o widget e a ação do Atalhos em Swift (iOS); o widget e o serviço de
  monitoramento em Kotlin (Android). Os dados do dia passam para a parte nativa por App Group
  (iOS) e SharedPreferences (Android).
- Notificações locais com expo-notifications, reagendadas sempre que as regras mudam.
- O cálculo das regras e do calendário fica numa função pura, `penitenciasDoDia(data, regras)`,
  coberta por testes.

## A decidir por quem for construir

- Visual e ícone, em tom sóbrio e católico.
- O intervalo exato da verificação no Android, equilibrando bateria e rapidez do aviso.

## Missões (acréscimo de 18/12/2026)

Cada pessoa escolhe a sua missão. A lista de missões vem do arquivo de regras, e também existe
a opção "Nenhuma (só regras gerais)". A escolha fica na tela "Sobre", e a tela "Hoje" pede essa
escolha enquanto ela não foi feita. Cada missão **só acrescenta** às regras gerais: festas extras
(como a da padroeira), festas removidas e penitências próprias. Ela não pode tirar nem mudar as
penitências gerais. O arquivo continua um só e é editado pela coordenação geral. Se a missão
escolhida sair do arquivo, o app volta a usar só as regras gerais.

```json
"missoes": [
  { "id": "sao-paulo", "nome": "Missão São Paulo",
    "festasExtras": [{ "data": "2027-08-15", "nome": "Festa da Padroeira" }],
    "festasRemovidas": [], "penitencias": [] }
]
```

## Tipos de usuário e planilhas do Google (acréscimo de 18/12/2026)

Existem três tipos de usuário. Quem pode editar o quê é controlado pelo compartilhamento do
Google, não pelo app. O app não tem login.

- **Macro:** é dono da planilha **Geral** e edita as penitências gerais, as festas gerais e a
  lista de missões.
- **Coordenação:** é editora da planilha **da própria missão** e edita as festas e as
  penitências que a missão acrescenta.
- **Servo:** só usa o app (escolhe a missão e recebe os lembretes).

Abordagem escolhida pelo usuário: planilhas do Google em vez de login no app com banco de dados
(Firebase). O motivo é ter pouco código, nenhum custo e nenhum servidor. O custo é que a
edição acontece fora do app.

### Planilha Geral (Macro)

Abas:
- `Penitencias`: as penitências gerais.
- `Festas`: festas a incluir ou remover.
- `Missoes`: o nome de cada missão e o link da sua planilha publicada.

### Planilha de cada missão (Coordenação)

Abas: `Penitencias` e `Festas`, com as mesmas colunas da Geral. Elas só acrescentam às regras
gerais.

### Colunas

`Penitencias`:

| titulo | tipo | dias | aviso_apps | hora | texto | dias_lembrete | texto_festa | hora_vespera | texto_vespera |
|---|---|---|---|---|---|---|---|---|---|
| Sem redes sociais | dias da semana | quinta | sim | 07:00 | Hoje é quinta: sem redes sociais, pelas almas. | | | | |
| Doces e refrigerante só em festas e solenidades | exceto festas | | | | | | Hoje é {festa}: doces e refrigerante permitidos. | 20:00 | Amanhã é {festa}: doces permitidos. |

- `tipo` aceita `sempre`, `dias da semana` ou `exceto festas`.
- `dias` e `dias_lembrete` recebem nomes de dias separados por vírgula, por exemplo
  `quinta, sexta`.

`Festas`:

| data | nome | acao |
|---|---|---|
| 20/09/2027 | Festa da Padroeira | incluir |

- `data` vai no formato dia/mês/ano.
- `acao` é `incluir` ou `remover`.

`Missoes`:

| nome | link |
|---|---|
| Missão São Paulo | (link da planilha da missão, compartilhada como "Qualquer pessoa com o link: Leitor") |

### Como o app usa as planilhas

- O ID da planilha Geral fica fixo no app (`src/config.ts`). Cada aba é baixada pelo nome, em
  CSV. As planilhas não precisam de "Publicar na Web", só de "Qualquer pessoa com o link: Leitor".
- O app baixa a Geral e **só a planilha da missão escolhida**. Cada uma é validada e guardada
  separadamente.
- Uma planilha com erro (data, dia ou tipo inválido) é ignorada inteira, e o app continua com a
  última versão boa **dela**. Um erro na planilha de uma missão não atrapalha as outras missões
  nem as regras gerais.
- O arquivo `regras/regras.json` deixa de ser baixado do GitHub. Ele continua embutido no app
  para o primeiro uso sem internet.
- A missão é identificada pelo nome. Se ela sumir da lista ou mudar de nome, o app pede a
  escolha de novo.

### Entregáveis extras

- Modelos das abas em CSV, em `regras/modelos/`, para importar no Google Planilhas.
- Um guia curto em `regras/COMO-EDITAR.md` para o Macro e para a Coordenação: como criar,
  compartilhar e publicar as planilhas.
