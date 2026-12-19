# Início rápido

Você precisa do [Node.js](https://nodejs.org/) 24 e de uma cópia do repositório.

## Experimentar com dados de demonstração

```sh
npm ci
npm run sample-data
npm run dev
```

O app fica em <http://localhost:5173>. Nenhum token é necessário. `sample-data` nunca sobrescreve resultados reais.

## Avaliar projetos reais

1. Crie um token do GitHub e salve-o no arquivo `.env` como `token=…`. O [guia do token](/docs/GITHUB-TOKEN) (em inglês) mostra as permissões necessárias. No macOS, `npm run token -- set github` guarda o token no Keychain.
2. Gere o app e inicie o servidor local com um único comando:

   ```sh
   npm start
   ```

3. Abra <http://127.0.0.1:5174>, adicione um projeto pela URL ou importe um `package.json` e inicie um teste.

Para avaliar todos os projetos sem o app, use `npm run evaluate`.

## Publicar os resultados

O repositório contém os workflows do GitHub. Eles precisam de duas configurações:

1. Em **Settings → Pages**, selecione **GitHub Actions** como fonte.
2. Adicione o secret `EVAL_GITHUB_TOKEN` ao repositório e, para projetos no GitLab, também `EVAL_GITLAB_TOKEN`.

Depois disso, cada push para `main` publica este site com o app. Uma execução semanal avalia todos os projetos e publica os novos resultados.
