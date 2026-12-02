# Site dos vídeos — Cortes do Jogo

Site pequeno (Node 20, sem dependências), no mesmo visual da página de replays do Estúdio ao Vivo. Lê a pasta do
Google Drive escolhida no app e mostra:

- **`/` — master**: todos os projetos, do mais recente para o mais antigo, com quantos vídeos de cada tipo.
- **`/p/<projeto>` — um projeto**: vídeo mais novo em destaque, filtro Jogo completo / Cestas / Jogadas, busca,
  assistir, **Baixar** e Compartilhar. `<projeto>` pode ser o nome da pasta (é assim que
  o app abre) ou o id dela.

Fica no ar mesmo com o celular desligado. O Drive é consultado no máximo a cada 15 s (cache), não a cada visitante.

## Configuração (uma vez)

1. **No app** — Configurações › Google Drive:
   - *Escolher pasta no Drive*: a pasta onde o app cria uma pasta por projeto.
   - *Abrir para o site*: deixa a pasta como "Qualquer pessoa com o link: leitor" (o site só lê o que é público).
   - *Copiar id da pasta*: é o `DRIVE_FOLDER_ID` abaixo.
2. **Google Cloud** (mesmo projeto do login do Drive) — APIs e serviços › Credenciais › Criar credenciais ›
   **Chave de API**. Restrinja a chave à **Google Drive API**. Ela só lê o que é público.
3. **Easypanel** — novo serviço *App* (ex.: `cortes`):
   - Origem: GitHub `sandrorod/mbtransmissao`, branch `main`, **Build Path `/cortes-site`**, construção Nixpacks.
   - Ambiente: `DRIVE_FOLDER_ID=<id da pasta>`, `GOOGLE_API_KEY=<chave>` e, se quiser, `SITE_NAME=<nome no topo>`.
   - Domínio `cortes.maisbasquete.com.br`, HTTPS ligado, porta **80**.
4. **Cloudflare** — DNS: `CNAME cortes → <endereço .easypanel.host do serviço>`, nuvem **cinza** (DNS only).
5. **No app** — o endereço já vem preenchido (`https://cortes.maisbasquete.com.br`). A tela inicial mostra o cartão
   da master e a tela Vídeos o botão da página do projeto aberto.

## Rotas

| Rota | O quê |
|---|---|
| `/` | página master |
| `/p/<nome ou id>` | página do projeto |
| `/api/projetos` | projetos com contagens por categoria, tamanho e capa |
| `/api/projeto?p=<nome ou id>` | categorias e vídeos de um projeto |
| `/d/<id>` | vídeo (com Range). Só vídeos das pastas listadas |
| `/api/renomear` | POST `{id, nome}` com o cabeçalho `X-Senha` (ver abaixo) |
| `/saude` | verificação |

Teste local: `DRIVE_FOLDER_ID=… GOOGLE_API_KEY=… PORT=8080 node server.mjs`. Testes: `npm test` (Drive falso; o arquivo é server.check.mjs para o vitest do obs não pegar).

## Renomear vídeos pelo site (opcional)

O site só lê o Drive. Para o lápis ✏️ aparecer e o nome mudar no próprio Drive:

1. **Google Cloud** (mesmo projeto da chave de API) › IAM e administrador › **Contas de serviço** › Criar conta de
   serviço (qualquer nome, sem papéis). Na conta criada: **Chaves › Adicionar chave › JSON** — baixa um arquivo.
2. **Google Drive** — na pasta principal do site: Compartilhar com o e-mail da conta de serviço
   (`…@….iam.gserviceaccount.com`) como **Editor**.
3. **Easypanel** — no serviço, Ambiente:
   - `GOOGLE_SERVICE_ACCOUNT=<o conteúdo inteiro do arquivo JSON>` (ou ele em base64)
   - `EDIT_PASSWORD=<uma senha>` — o site pede essa senha na primeira vez que alguém renomeia (fica guardada naquele navegador).
   Depois, **Deploy**.

Sem essas duas variáveis o site continua só de leitura. Renomear muda só o arquivo no Drive: o nome no app/Estúdio
continua o antigo.
