# Novidades do Estúdio ao Vivo

Padrão de versão: **maior.menor.correção** (Versionamento Semântico) + número de build por instalador.
Para subir a versão antes de gerar o instalador: `npm run versao:correcao`, `npm run versao:recurso` ou `npm run versao:grande`.

## 1.2.0
- Cenas: as fontes aparecem dentro da cena; clicar na cena esconde/mostra as fontes dela.
- Áreas: ao rolar, o título fica parado no topo e só o conteúdo rola.
- Mídias (e demais fontes): alças de corte por dentro da imagem, fáceis de pegar mesmo em tela cheia.
- Celular pelo link: "Ouvir transmissão" sempre começa ligado; ao voltar para a tela do link, a câmera e a tela acesa se recuperam sozinhas, e o Estúdio registra quando o celular sai da tela.

## 1.1.1
- Celular pelo link público que fechava/caía e abria o link de novo ficava em "Aguardando o Estúdio" e não voltava a aparecer: agora entra de novo na hora.

## 1.1.0
- Google Drive: exportar e importar as chaves (e a conta conectada) num arquivo com senha.
- Celulares: botão "Renovar link" ao lado do Copiar; o link anterior para de funcionar na hora e os celulares dele são avisados para abrir o novo.
- Túnel fixo: o campo do token avisa que ele está guardado e vai junto ao exportar.

## 1.0.0
- Configurações › Sobre mostra a versão e o build.
- Celulares: qualidade até 16 Mbps, 1080p no iPhone, reconexão sozinha no 5G, reserva de imagem que se adapta à rede, caminho da conexão no (i).
- Link fixo no domínio próprio (túnel Cloudflare) e servidor próprio; exportar/importar a conexão para outro computador.
- Dispositivo master e sobreposição; master cobre câmera travada e devolve quando ela volta.
- Troca de câmera sem tela preta; chroma dos widgets sem fundo verde; remover no mixer; replay na tecla R.
