# Postal de Parabéns 🐴

Um postal de parabéns que várias pessoas podem assinar à mão (com o dedo ou o rato). No fim, o organizador envia a versão final ao aniversariante.

## Como funciona

1. **Criar** – abre o site, escreve o nome do aniversariante, a idade e uma mensagem, e escolhe a foto da capa: um dos 5 cavalos incluídos ou uma foto tua. A foto ganha um efeito de aguarela com flores silvestres.
2. **Convidar** – no painel do organizador, copia o link de assinatura ou envia-o por WhatsApp.
3. **Assinar** – cada pessoa escreve o nome e uma mensagem e desenha a assinatura.
4. **Enviar** – fecha as assinaturas e envia o link do postal final por email ou WhatsApp. O aniversariante recebe um envelope com selo de lacre, abre-o, vê o postal com todas as mensagens e pode descarregá-lo como imagem PNG ou guardá-lo em PDF.

As fotos incluídas vêm do Unsplash (licença de uso livre). Para mudar as opções, edita a lista `FOTOS` no início do script em `public/index.html`.

O link de organizador (`?c=…&k=…`) é a chave para gerir o postal: serve para apagar assinaturas, fechar o postal e enviá-lo. Não o partilhes.

## Estrutura

```
public/index.html                 Página (criar, assinar, painel e postal final)
public/cavalo.svg                 Ilustração do cavalo
netlify/functions/postal.mjs      API (/api/postais/...) com Netlify Blobs
netlify.toml                      Configuração do Netlify
package.json                      Dependência @netlify/blobs
```

Os dados ficam no Netlify Blobs (store `postais`), sem base de dados externa e sem chaves de API.

## Publicar no Netlify

O site tem uma função serverless. Por isso, publica-o pelo Git ou pela CLI. O "drag & drop" não inclui as funções.

### Opção A: GitHub (recomendado)

Corre estes comandos no terminal, dentro da pasta do projeto:

```bash
git init
git add .
git commit -m "Postal de parabéns"
git branch -M main
git remote add origin git@github.com:<o-teu-utilizador>/postal-parabens.git
git push -u origin main
```

Depois, no Netlify, escolhe **Add new project → Import an existing project**, seleciona o repositório e clica em **Deploy**. Não precisas de mudar nada nas definições, porque o `netlify.toml` já as indica.

### Opção B: Netlify CLI

Também no terminal, dentro da pasta do projeto:

```bash
npm install
npx netlify-cli login
npx netlify-cli deploy --prod
```

Na primeira vez, a CLI pergunta se queres criar um projeto novo. Escolhe **Create & configure a new project**.

## Testar localmente

```bash
npm install
npx netlify-cli dev
```

Depois abre http://localhost:8888.

## Limites

- Até 300 assinaturas por postal.
- Mensagens até 300 caracteres. Cada assinatura desenhada é guardada como PNG (~180 KB no máximo).
- Os postais não expiram. Podes apagá-los no painel do Netlify, em **Data & Storage → Blobs**.
