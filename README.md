# Assistente de Vendas

Sistema web para administrar uma loja que vende na **Shopee**, no **Mercado Livre** e no **TikTok Shop** produtos fabricados em gráfica (adesivos, faixas, banners e impressos).

Ele organiza insumos, produtos e kits, calcula o custo real e o preço de venda em cada marketplace, importa pedidos, dá baixa no estoque e compara a taxa prevista com a taxa realmente cobrada em cada pedido.

**Regra principal:** o lucro nunca é calculado com taxa desatualizada. O sistema:

1. usa as taxas oficiais (API do Mercado Livre e tabelas versionadas da Shopee e do TikTok);
2. compara a taxa prevista com a cobrada em cada pedido;
3. avisa quando há diferença ou quando uma tabela está há mais de 30 dias sem conferência.

---

## Sumário

1. [Tecnologias](#1-tecnologias)
2. [Instalação local](#2-instalação-local)
3. [Variáveis de ambiente](#3-variáveis-de-ambiente)
4. [Acesso: administrador e tokens](#4-acesso-administrador-e-tokens)
5. [Como os cálculos funcionam](#5-como-os-cálculos-funcionam)
6. [Credenciais das APIs dos marketplaces](#6-credenciais-das-apis-dos-marketplaces)
7. [Chave do assistente de IA (gratuita)](#7-chave-do-assistente-de-ia-gratuita)
8. [Publicação (Vercel + Neon)](#8-publicação-vercel--neon)
9. [Rotina recomendada](#9-rotina-recomendada)
10. [Segurança](#10-segurança)
11. [Comandos](#11-comandos)

---

## 1. Tecnologias

- **Next.js 16** (App Router, React 19) e **Tailwind CSS 4**: interface responsiva, funciona no celular.
- **PostgreSQL no Neon**: banco de dados. Todo acesso ao banco acontece no servidor.
- **Login próprio**: senha com scrypt e cookie de sessão assinado (HMAC-SHA256).
- Os **tokens das integrações** ficam criptografados no banco (AES-256-GCM) e nunca vão para o navegador.
- **Vitest**: testes do motor de taxas, da precificação, da conciliação, da importação e das integrações.

## 2. Instalação local

Pré-requisitos: **Node.js 20 ou mais novo** e um banco **PostgreSQL** (recomendado: projeto gratuito no [Neon](https://neon.tech)).

```bash
git clone https://github.com/oguguca/assistente-vendas.git
cd assistente-vendas
npm install
```

1. Copie `.env.example` para `.env.local` e preencha pelo menos:
   - `DATABASE_URL`: no Neon, em *Connection Details*, use a string **pooled** (o endereço contém `-pooler`). Troque `sslmode=require` por `sslmode=verify-full`.
   - `AUTH_SECRET` e `TOKEN_ENCRYPTION_KEY`: textos aleatórios longos. Para gerar cada um:
     ```bash
     node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
     ```
   - `APP_URL=http://localhost:3000`
2. Crie as tabelas, as taxas iniciais e os dados de exemplo:
   ```bash
   npm run db:migrate -- --seed
   ```
   Sem `--seed` são criadas só as tabelas e as taxas. Os dados de exemplo são a cartela A5, o kit de 3 e os insumos, todos marcados como "exemplo".
3. Rode o sistema:
   ```bash
   npm run dev
   ```
   Abra http://localhost:3000. No primeiro acesso aparece **Criar conta**: essa conta será a do administrador.

## 3. Variáveis de ambiente

Todas ficam **só no servidor**: em `.env.local` no seu computador e nas *Environment Variables* da Vercel em produção. Nunca faça commit desses valores.

| Variável | Para quê |
|---|---|
| `DATABASE_URL` | Conexão com o PostgreSQL (Neon, string *pooled*). |
| `AUTH_SECRET` | Assina o cookie de login (32+ caracteres). |
| `TOKEN_ENCRYPTION_KEY` | Criptografa os tokens das integrações (32+ caracteres). **Não troque depois de conectar** as integrações; se trocar, reconecte todas. |
| `CRON_SECRET` | Protege a rota de sincronização automática (`/api/cron/sync`). |
| `APP_URL` | Endereço público do sistema (ex.: `https://sua-loja.vercel.app`), usado nos retornos de OAuth. |
| `ML_CLIENT_ID`, `ML_CLIENT_SECRET` | App do Mercado Livre Developers. |
| `SHOPEE_PARTNER_ID`, `SHOPEE_PARTNER_KEY`, `SHOPEE_API_HOST` | App da Shopee Open Platform. Host de produção: `https://partner.shopeemobile.com`. |
| `TIKTOK_APP_KEY`, `TIKTOK_APP_SECRET`, `TIKTOK_SERVICE_ID` | App do TikTok Shop Partner Center. |
| `AI_PROVIDER` | `gemini` ou `groq` (opcional; sem ela, usa a chave que existir). |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Google Gemini. Modelo padrão: `gemini-3.5-flash-lite` (se estiver indisponível, o sistema tenta outros automaticamente). |
| `GROQ_API_KEY`, `GROQ_MODEL` | Groq. Modelo padrão: `llama-3.3-70b-versatile`. |

## 4. Acesso: administrador e tokens

- **Administrador:** a primeira conta é criada na tela de login (e-mail e senha). Depois que ela existe, o cadastro aberto fecha. Para criar outro administrador ou trocar a senha:
  ```bash
  npm run criar-usuario -- email@exemplo.com "Nome"
  ```
- **Tokens de acesso:** na aba **Admin**, gere um token com o nome da pessoa e envie a ela. Na tela de login, ela usa a aba **Token de acesso**.
  - O token precisa ser usado em até **2 horas** depois de gerado. Se não for, expira.
  - Depois do primeiro uso, vale **30 dias**.
  - Pode ser **revogado** a qualquer momento, e o acesso cai na hora.
  - O token aparece uma única vez. No banco fica só o hash dele.
  - Quem entra por token usa todo o sistema, menos a aba Admin.

## 5. Como os cálculos funcionam

**Custo unitário** = insumos da ficha técnica + mão de obra (minutos × valor da hora) + % de perda sobre esses dois.
Kits somam o custo de produção das unidades e usam **uma única embalagem**.

**Preço** (testado em cada faixa de taxa; o menor preço válido é escolhido):

```
Preço = (custo + embalagem + custo fixo rateado + reserva de devoluções + imposto fixo (MEI) + taxa fixa da faixa + frete pago pelo vendedor)
        ÷ (1 − comissão − taxas adicionais − imposto % − margem desejada − margem de segurança)
```

- O preço sugerido é arredondado para cima (,90 ou ,99) e **conferido de novo pelo motor de taxas** no valor final. Se o arredondamento empurrar o preço para uma faixa mais cara, a conta é refeita.
- O **preço mínimo** é o de lucro zero.
- Se o denominador for zero ou negativo, o produto aparece como **inviável** naquele marketplace.
- O sistema avisa quando o preço está logo acima de uma mudança de faixa (ex.: na Shopee, R$ 80,00 paga bem mais que R$ 79,90).
- Também sugere kit quando a taxa fixa e a embalagem pesam demais no preço.

**Tabelas de taxas versionadas** (menu *Tabelas de taxas*):
- Nenhuma taxa é editada: cada mudança vira uma **nova versão**, com data de vigência, link oficial e data de conferência. O banco bloqueia a alteração de faixas já publicadas.
- Cada pedido usa a versão vigente **na data da venda**.
- Se a última conferência passar de 30 dias, o painel mostra o alerta vermelho **"Confira as taxas"** com os links oficiais.
- **Mercado Livre:** com a API conectada, a taxa vem de `GET /sites/MLB/listing_prices`, sempre com `logistic_type` e `shipping_mode`. A resposta fica guardada com data e hora. O frete pago pelo vendedor vem da API de envio, a partir do peso e das dimensões. Sem API, é usada a tabela marcada como **"ESTIMATIVA — confirme no simulador do Mercado Livre"**.

**Conciliação** (menu *Conciliação*):
- Para cada pedido importado ou sincronizado, o sistema compara a taxa prevista com a cobrada.
- Se a diferença passar de **R$ 0,10 ou 1%** (ajustável em Configurações), o pedido fica em vermelho e aparece a sugestão de nova versão da tabela, calculada a partir das taxas reais.
- O menu *Relatórios* mostra o lucro previsto × o lucro real do mês, por marketplace.

**Estoque:** ao marcar um pedido como *produzido*, os insumos são baixados e o estoque do produto aumenta. Ao marcar como *enviado* ou *entregue*, o estoque do produto e a embalagem são baixados.

## 6. Credenciais das APIs dos marketplaces

Depois de preencher as variáveis do marketplace, entre como administrador em **Integrações → Conectar** e autorize com a conta da loja. O endereço de retorno (redirect) de cada app é:

```
{APP_URL}/api/integracoes/callback/mercadolivre
{APP_URL}/api/integracoes/callback/shopee
{APP_URL}/api/integracoes/callback/tiktok
```

> Os marketplaces exigem endereço **https** público. Conecte as integrações pelo sistema já publicado (seção 8), não pelo `localhost`.

### Mercado Livre

1. Acesse https://developers.mercadolivre.com.br e entre com a conta da loja.
2. Em **Minhas aplicações / Devcenter**, clique em **Criar aplicação**.
3. Preencha nome, descrição e **URI de redirect**: `https://SEU-DOMINIO/api/integracoes/callback/mercadolivre`.
4. Em escopos, marque **leitura** (read) e **offline_access** (para renovar o token sozinho). Nos tópicos, marque **Orders** e **Shipments** se quiser.
5. Copie o **App ID** para `ML_CLIENT_ID` e a **Secret Key** para `ML_CLIENT_SECRET`.
6. No sistema: **Integrações → Mercado Livre → Conectar**.
7. Nos produtos, cadastre a **categoria do Mercado Livre** (ex.: `MLB1234`), o tipo de anúncio (Clássico ou Premium), a logística e o modo de envio.

### Shopee (Shopee Open Platform)

1. Acesse https://open.shopee.com e cadastre-se como desenvolvedor.
2. Crie um app do tipo **Seller In House System**, para a sua própria loja.
3. Aguarde a aprovação. Você recebe o **Partner ID** e a **Partner Key** de produção.
4. Cadastre o domínio de retorno (`https://SEU-DOMINIO`) e habilite as permissões de **Order** e **Payment** (necessária para `get_escrow_detail`).
5. Preencha `SHOPEE_PARTNER_ID`, `SHOPEE_PARTNER_KEY` e `SHOPEE_API_HOST=https://partner.shopeemobile.com`.
   - Para testar no sandbox, use `https://partner.test-stable.shopeemobile.com` com as credenciais de teste.
6. No sistema: **Integrações → Shopee → Conectar** e autorize a loja.
   - O acesso da loja dura cerca de 1 ano: depois disso, clique em **Reconectar**.
   - O sistema renova o token de 4 horas sozinho.

### TikTok Shop (Partner Center)

1. Acesse https://partner.tiktokshop.com e crie uma conta de parceiro, ou use a conta de vendedor.
2. Crie um **app** (custom / in-house) para o mercado **Brasil**.
3. Em **Redirect URL**, informe `https://SEU-DOMINIO/api/integracoes/callback/tiktok`.
4. Solicite os escopos de **Authorization (shops)**, **Order** e **Finance**.
5. Copie o **App Key** e o **App Secret**. O **Service ID** aparece no link de autorização do app.
6. Preencha `TIKTOK_APP_KEY`, `TIKTOK_APP_SECRET` e `TIKTOK_SERVICE_ID`.
7. No sistema: **Integrações → TikTok Shop → Conectar**.

> As taxas reais do TikTok vêm do extrato (*statement*), que só existe depois da liquidação do pedido. Até lá, o pedido aparece sem taxa real.

### Plano B: planilha

Sem API, baixe o **relatório de pedidos** ou o **relatório financeiro/extrato** (CSV ou Excel) na central de cada marketplace e importe em **Pedidos → Importar planilha**.

- O sistema reconhece as colunas mais comuns, e você pode corrigir o mapeamento antes de importar.
- Com o relatório financeiro, a conciliação compara a taxa cobrada com a prevista.
- Os pedidos são ligados aos produtos pelo **SKU**. Use o mesmo SKU no cadastro e no anúncio.

## 7. Chave do assistente de IA (gratuita)

Escolha um dos dois:

- **Google Gemini:** crie a chave em https://aistudio.google.com/apikey e defina `GEMINI_API_KEY` (e, se quiser, `AI_PROVIDER=gemini`).
- **Groq:** crie a chave em https://console.groq.com/keys e defina `GROQ_API_KEY` (e `AI_PROVIDER=groq`).

Como o assistente se comporta:
- Ele **nunca calcula taxas**: usa os preços e lucros calculados pelo motor do sistema.
- Ele sugere apenas produtos de arte própria ou genérica e alerta quando o texto cita marcas ou personagens.
- Ele **não pesquisa preços em tempo real**: confira sempre as sugestões.

## 8. Publicação (Vercel + Neon)

1. **Banco:** no Neon, use o mesmo banco do desenvolvimento ou crie um novo e rode as migrations nele:
   ```bash
   npm run db:migrate
   ```
   Com o `DATABASE_URL` de produção no `.env.local`, ou definido só para esse comando.
2. **Vercel:** em https://vercel.com, clique em **Add New → Project** e importe o repositório `oguguca/assistente-vendas` do GitHub. O framework é detectado (Next.js).
3. Em **Settings → Environment Variables**, cadastre todas as variáveis da seção 3. O `APP_URL` deve ser o endereço final (ex.: `https://assistente-vendas.vercel.app` ou o seu domínio).
4. Clique em **Deploy**. Cada push na branch `main` publica uma nova versão automaticamente.
5. Abra o endereço publicado e crie a conta de administrador, se ainda não existir.
6. Cadastre os endereços de retorno (seção 6) em cada app de marketplace e conecte as integrações.
7. **Sincronização automática:** o `vercel.json` agenda `/api/cron/sync` uma vez por dia. A Vercel envia o `CRON_SECRET` sozinha. No plano gratuito (Hobby) o limite é 1 execução por dia; use **Sincronizar pedidos agora** em Integrações quando quiser antes disso.

## 8.1 App no computador e no iPhone

- **Windows (app em C#):** `npm run app:desktop` gera `desktop/dist/Vendas.exe` (precisa do .NET 10 e do WebView2, que já vem no Windows 11).
  - O app abre o sistema em janela própria, sem navegador.
  - Se o sistema não estiver rodando neste computador, ele liga o servidor sozinho (usa `npm run start` se já houver `npm run build`, senão `npm run dev`) e desliga ao fechar.
  - Configuração em `%AppData%\AssistenteVendas\config.json` (campo `Url`). Para usar o sistema publicado, troque para o endereço da Vercel pelo botão **Mudar endereço** da tela de erro, ou edite o arquivo.
- **iPhone:** abra o endereço publicado no **Safari** → Compartilhar → **Adicionar à Tela de Início**. O sistema abre em tela cheia, com ícone próprio.

## 9. Rotina recomendada

- **A cada 30 dias:** em *Tabelas de taxas*, abra os links oficiais.
  - Se nada mudou, clique em **Conferi hoje, sem mudanças**.
  - Se mudou, use **Taxa mudou: criar nova versão**.
- **Toda semana:** veja a *Conciliação*. Pedidos em vermelho indicam taxa diferente da prevista.
- **Ao comprar insumos:** use **Registrar compra** no insumo, para atualizar o custo e o estoque.
- Troque os preços de **exemplo** dos insumos pelos valores reais das notas.

## 10. Segurança

- Chaves de API, segredos e tokens ficam só no servidor (variáveis de ambiente e banco criptografado), nunca no navegador.
- Senhas são guardadas com scrypt. Tokens de acesso, só como hash SHA-256.
- O OAuth usa `state` de uso único (15 minutos) contra CSRF. Só administradores conectam integrações.
- Se uma senha ou chave vazar (por exemplo, compartilhada em uma conversa), gere outra no painel do serviço e atualize a variável:
  - banco: Neon → *Roles → Reset password*;
  - apps dos marketplaces: gere uma nova secret no painel do app.

## 11. Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | Sistema em modo de desenvolvimento (http://localhost:3000). |
| `npm run build` / `npm start` | Build e execução de produção. |
| `npm run db:migrate` | Aplica as migrations pendentes (`-- --seed` inclui os dados de exemplo). |
| `npm run db:check` | Mostra a versão do banco e as tabelas existentes. |
| `npm run criar-usuario -- email "Nome"` | Cria ou atualiza uma conta de administrador. |
| `npm test` | Testes automáticos. |
| `npm run test:db` | Teste de integração da conciliação no banco configurado (cria e apaga pedidos `TESTE-*`). |
| `npm run lint` / `npm run typecheck` | Verificações de código. |
| `npm run app:desktop` | Gera o app de computador `desktop/dist/Vendas.exe` (C#). |
