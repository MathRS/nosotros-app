# CRM Automação Residencial

CRM próprio (quadros Vendas e Obra, clientes, Hoje, Horas e usuários). Roda em um servidor caseiro e só é acessível pela sua rede Tailscale. Um único processo Node, banco SQLite em um arquivo.

## Antes de começar

Você precisa de um computador Linux ligado o tempo todo (Ubuntu, Debian ou Raspberry Pi OS) e de uma conta gratuita em <https://tailscale.com>. Os comandos abaixo usam `sudo`.

## 1. Instalar o Node 24

```bash
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
sudo apt-get install -y nodejs
node -v   # deve mostrar v24.x (mínimo aceito: 22.13)
```

O programa precisa ficar em `/usr/bin/node` (é o que o instalador acima faz). Confira com `which node`.

## 2. Copiar o programa e instalar

Copie a pasta `crm/` deste projeto para o servidor como `/opt/crm` (por exemplo com `scp -r crm usuario@servidor:/tmp/crm` e depois `sudo mv /tmp/crm /opt/crm`). Então:

```bash
cd /opt/crm
sudo npm ci --omit=dev
```

## 3. Criar o usuário do sistema e as pastas

```bash
sudo useradd --system --home /var/lib/crm --shell /usr/sbin/nologin crm
sudo mkdir -p /var/lib/crm /var/backups/crm
sudo chown crm:crm /var/lib/crm /var/backups/crm
sudo chmod 700 /var/backups/crm   # os backups têm dados de clientes e hashes de senha
```

`/var/lib/crm` guarda o banco (`crm.db`). `/var/backups/crm` guarda os backups. **Recomendado:** colocar os backups em outro disco (um HD externo ou pendrive). Monte o disco, por exemplo em `/mnt/backup`, crie `/mnt/backup/crm` com dono `crm` e troque `/var/backups/crm` por esse caminho **só** em `deploy/crm-backup.service` (duas vezes: `ReadWritePaths` e `--pasta`) e use `chmod 700` nele, antes do passo 6. O `crm.service` não precisa do caminho: assim o CRM sobe mesmo que o disco de backup esteja desconectado (só o backup falha).

**Fuso horário:** os dois serviços usam `Environment=TZ=America/Sao_Paulo` (define o "hoje" do CRM e os nomes dos backups). Para outro fuso, troque essa linha nos dois arquivos `.service` (lista: `timedatectl list-timezones`).

## 4. Instalar o Tailscale e publicar o CRM

```bash
curl -fsSL https://tailscale.com/install.sh | sh
sudo tailscale up
sudo tailscale serve --bg 3000
tailscale serve status
```

O último comando mostra o endereço HTTPS do CRM, no formato `https://<maquina>.<tailnet>.ts.net`. Se pedir, habilite HTTPS e MagicDNS no painel do Tailscale (<https://login.tailscale.com/admin/dns>). **Anote esse endereço.**

## 5. Configurar o endereço e criar o primeiro usuário

Copie os arquivos do systemd e edite o endereço:

```bash
sudo cp /opt/crm/deploy/crm.service /opt/crm/deploy/crm-backup.service /opt/crm/deploy/crm-backup.timer /etc/systemd/system/
sudo nano /etc/systemd/system/crm.service
```

Troque `https://MAQUINA.SEU-TAILNET.ts.net` na linha `Environment=CRM_ORIGEM=` pelo endereço anotado no passo 4. Sem isso, nenhuma alteração é salva (o CRM recusa pedidos de outra origem).

Crie o administrador (o comando pede a senha, mínimo 10 caracteres):

```bash
cd /opt/crm
sudo -u crm CRM_BANCO=/var/lib/crm/crm.db npm run criar-usuario -- --nome "Seu Nome" --email voce@exemplo.com --perfil admin
```

## 6. Ligar o serviço e o backup

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now crm.service crm-backup.timer
systemctl status crm
systemctl list-timers crm-backup.timer
```

Abra o endereço `https://<maquina>.<tailnet>.ts.net` em um aparelho conectado ao seu Tailscale e entre. O backup roda todo dia às 03:00 (se o servidor estava desligado, roda ao ligar) e guarda os 30 mais recentes. Para testar agora: `sudo systemctl start crm-backup.service` e olhe a pasta de backups.

Ver o que o CRM está fazendo: `journalctl -u crm -f` (Ctrl+C para sair). Erros do backup: `journalctl -u crm-backup`.

## Verifique uma vez: IP real nos logins

O bloqueio de login (5 senhas erradas = 15 minutos) vale por e-mail **e** por IP. Como o `tailscale serve` entrega os pedidos ao CRM a partir de `127.0.0.1`, o CRM depende do cabeçalho `X-Forwarded-For` para saber o IP de quem está acessando. Em versões atuais do Tailscale esse cabeçalho é enviado, mas confirme uma vez depois da instalação: erre a senha 5 vezes em um aparelho com um e-mail que não existe e confira que outro aparelho ainda consegue entrar normalmente com seu usuário.

Se o cabeçalho **não** vier, todos parecerão ter o mesmo IP: as 5 senhas erradas de uma pessoa bloqueiam o login de todos por 15 minutos. O bloqueio por e-mail continua funcionando. Se isso acontecer, o bloqueio passa (basta esperar 15 minutos ou reiniciar com `sudo systemctl restart crm`) e vale atualizar o Tailscale.

## Convidar um instalador

1. No painel do Tailscale (<https://login.tailscale.com/admin/machines>), no menu `...` da máquina do servidor, escolha **Share** e envie o convite ao e-mail da pessoa. Ela instala o Tailscale e aceita o convite.
2. No CRM, entre como administrador, abra **Usuários** e crie o usuário com perfil instalador (ou use `npm run criar-usuario` com `--perfil instalador`).
3. Passe a ela o endereço `https://<maquina>.<tailnet>.ts.net` e a senha inicial.

O instalador só vê os negócios em que é responsável ou participante.

Atenção: compartilhar a máquina no Tailscale expõe todas as portas dela ao convidado, a menos que uma ACL restrinja o acesso à porta 443; veja as ACLs do Tailscale (<https://tailscale.com/kb/1018/acls>).

## Restaurar um backup

```bash
sudo systemctl stop crm
sudo cp /var/lib/crm/crm.db /var/lib/crm/crm.db.antes-de-restaurar   # guarda o banco atual, por segurança
ls /var/backups/crm                                  # pasta de backups configurada; escolha o arquivo
sudo cp /var/backups/crm/crm-AAAA-MM-DD-HHMMSS.db /var/lib/crm/crm.db
sudo rm -f /var/lib/crm/crm.db-wal /var/lib/crm/crm.db-shm
sudo chown crm:crm /var/lib/crm/crm.db
sudo systemctl start crm
```

Se você trocou a pasta de backups (passo 3), use a sua no lugar de `/var/backups/crm`. Remover os arquivos `-wal` e `-shm` é importante: eles pertencem ao banco antigo e corrompem o restaurado.

## Atualizar o programa

```bash
sudo systemctl stop crm
# copie a nova pasta crm/ por cima de /opt/crm (o banco fica em /var/lib/crm, não é afetado)
cd /opt/crm && sudo npm ci --omit=dev
sudo cp deploy/crm-backup.service deploy/crm-backup.timer /etc/systemd/system/   # só se mudaram
# se copiar crm.service de novo, refaça a edição do CRM_ORIGEM
sudo systemctl daemon-reload && sudo systemctl start crm
```

Faça um backup antes (`sudo systemctl start crm-backup.service`).

## Para desenvolvedores

- `npm test` roda os testes automáticos; `npm run dev` sobe em `http://127.0.0.1:3000`.
- `npm run e2e` roda o teste com navegador real. Usa o Playwright, que **não** é dependência do programa (nem instalado em `--omit=dev`); só funciona onde ele já estiver instalado.
- Backup manual: `npm run backup -- --pasta /caminho` (usa `CRM_BANCO`, padrão `dados/crm.db`).
