# Site de Apostas Esportivas Mobile

Projeto local com dois servidores:

- `api-esportiva`: API que fornece jogos de futebol e basquete.
- `backend`: site de apostas simuladas com login, painel admin, carteira e historico.

## Como rodar

Em um terminal:

```bash
cd api-esportiva
npm install
npm start
```

Em outro terminal:

```bash
cd backend
npm install
npm start
```

Acesse `http://localhost:3000`.

Login inicial:

- Usuario: `admin`
- Senha: `admin123`

## Observacoes

- A carteira e as apostas sao simuladas.
- A API esportiva funciona com dados de teste por padrao.
- O arquivo `robots.txt` e o header `X-Robots-Tag` bloqueiam indexacao.
