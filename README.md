# PaceMind

Aplicação web para acompanhamento de treinos em esteira com:

- autenticação Firebase;
- histórico de treinos e chat no Firestore;
- geração de treinos com Gemini;
- execução guiada por blocos e registro de conclusão.

## Requisitos

- Node.js 20+
- npm 10+

## Executar localmente

1. Instale as dependências:

```bash
npm install
```

2. Crie o arquivo de ambiente com base no exemplo:

```bash
cp .env.example .env.local
```

3. Preencha as variáveis necessárias no `.env.local`.

4. Suba o projeto:

```bash
npm run dev
```

## Variáveis de ambiente

Use as mesmas chaves listadas em `.env.example`:

- `NEXT_PUBLIC_FIREBASE_API_KEY`
- `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
- `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
- `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`
- `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
- `NEXT_PUBLIC_FIREBASE_APP_ID`
- `FIREBASE_PROJECT_ID`
- `FIREBASE_CLIENT_EMAIL`
- `FIREBASE_PRIVATE_KEY`
- `GEMINI_API_KEY`

### Observação importante sobre `FIREBASE_PRIVATE_KEY`

No Vercel, informe a chave privada mantendo `\n` no valor (sem quebrar linha manualmente). O projeto já converte automaticamente `\n` para quebras reais em runtime.

## Publicação no Vercel

1. Acesse `vercel.com/new` e importe o repositório.
2. Confirme o framework como **Next.js**.
3. Em **Environment Variables**, adicione todas as variáveis do `.env.example`.
4. Faça o deploy.

## Comandos úteis

```bash
npm run lint
npm run build
npm run start
```
