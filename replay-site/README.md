# Página pública dos replays — replay.maisbasquete.com.br

Site pequeno (Node 20, sem dependências) que mostra os replays enviados pelo Estúdio ao Vivo ao Google Drive.
Abre na transmissão mais recente; no topo dá para escolher as anteriores. Fica no ar mesmo com o Mac desligado.

## Configuração (uma vez)

1. **Google Drive** — na pasta principal dos replays (padrão "Estúdio ao Vivo · Replays"):
   Compartilhar › Acesso geral › **Qualquer pessoa com o link** (Leitor). Copie o id da pasta: o trecho depois de
   `/folders/` no endereço.
2. **Google Cloud** (mesmo projeto do login do Drive/YouTube) — APIs e serviços › Credenciais › Criar credenciais ›
   **Chave de API**. Restrinja a chave à **Google Drive API**. Ela só lê o que é público.
3. **Easypanel** — novo serviço *App* (ex.: `replay`):
   - Origem: GitHub `sandrorod/mbtransmissao`, branch `main`, **Build Path `/replay-site`**, construção Nixpacks.
   - Ambiente: `DRIVE_FOLDER_ID=<id da pasta>` e `GOOGLE_API_KEY=<chave>`.
   - Domínio: `replay.maisbasquete.com.br`, HTTPS ligado, porta **80**.
4. **Cloudflare** (maisbasquete.com.br) — DNS: `CNAME replay → <endereço .easypanel.host do serviço>`, nuvem
   **cinza** (DNS only), para o Easypanel emitir o certificado.

## Acesso

- **Sem link** (`/`): página em branco. Ninguém vê nada.
- **Link de uma pasta** (`/?p=<id>`): só aquela pasta, sem botão de outras e sem editar nada. Vale a pasta
  do projeto (o link que o Estúdio dá, com as subpastas dela) ou uma subpasta.
- **`/todas`** (com senha `ADMIN_PASSWORD`, ou a `EDIT_PASSWORD` se não houver): todas as pastas, cada uma com ⋮ →
  copiar link, renomear, excluir pasta e conteúdo. Excluir manda para a lixeira do Drive; se o Google recusar (a
  conta de serviço não é a dona da pasta), a pasta vira "[excluída] …" no Drive e some do site.

## Rotas

| Rota | O quê |
|---|---|
| `/` | página (transmissão mais recente; botão **Todas** no topo) |
| `/todas` | todas as transmissões: um cartão por pasta, com capa e contagem; abre `/?p=<id>` |
| `/transmissoes` | resumo de cada transmissão (usado por `/todas`) |
| `/projetos` | transmissões (pastas dentro da pasta principal), mais recente primeiro |
| `/drive?p=<id>` | pastas e vídeos de uma transmissão (sem `p`: a mais recente). A página aceita `/?p=<id>` |
| `/d/<id>` | vídeo (com Range); `?baixar=1&nome=…` baixa. Só vídeos das pastas listadas |
| `/renomear` | POST `{id, nome}` com o cabeçalho `X-Senha` (ver abaixo) |
| `/saude` | verificação |

O Drive é consultado no máximo a cada 10 s (cache), não a cada visitante.

Teste local: `DRIVE_FOLDER_ID=… GOOGLE_API_KEY=… PORT=8080 node server.mjs`.

## Renomear e excluir pastas em /todas (opcional)

O site só lê o Drive. Para renomear e excluir pastas em `/todas` (se faltar algo, a página mostra o que é):

1. **Google Cloud** (mesmo projeto da chave de API) › IAM e administrador › **Contas de serviço** › Criar conta de
   serviço (qualquer nome, sem papéis). Na conta criada: **Chaves › Adicionar chave › JSON** — baixa um arquivo.
2. **Google Drive** — na pasta principal do site: Compartilhar com o e-mail da conta de serviço
   (`…@….iam.gserviceaccount.com`) como **Editor**.
3. **Easypanel** — no serviço, Ambiente:
   - `GOOGLE_SERVICE_ACCOUNT=<o conteúdo inteiro do arquivo JSON>` (ou ele em base64)
   - `ADMIN_PASSWORD=<uma senha>` — a senha de `/todas` (a antiga `EDIT_PASSWORD` também vale).
   Depois, **Deploy**.

Sem essas duas variáveis o site continua só de leitura. Renomear muda só o arquivo no Drive: o nome no app/Estúdio
continua o antigo.

## Contador de aberturas em /todas

O 👁 de cada pasta é quantos IPs diferentes já abriram o link dela (ou o do projeto, que também mostra a pasta). Para
não zerar a cada deploy: Easypanel › serviço › **Montagens › Adicionar volume**, nome `dados`, caminho **`/data`**, e Deploy.
