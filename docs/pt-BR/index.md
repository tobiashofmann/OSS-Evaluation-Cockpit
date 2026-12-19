---
layout: home

hero:
  name: OSS Evaluation Cockpit
  text: Conheça o código aberto do qual você depende
  tagline: Verifica projetos no GitHub e no GitLab com suas próprias regras e mostra rapidamente quais precisam de atenção.
  actions:
    - theme: brand
      text: Abrir o app
      link: /app/
      target: _self
    - theme: alt
      text: Início rápido
      link: /pt-BR/quickstart
    - theme: alt
      text: Relatórios de qualidade
      link: /pt-BR/quality-reports

features:
  - title: 49 regras incluídas
    details: Licença, política de segurança, mantenedores ativos, releases, CI, vulnerabilidades conhecidas e mais. A prioridade e os limites de cada regra podem ser alterados.
  - title: Um status por projeto
    details: A falha mais grave decide entre vermelho, amarelo, azul e verde. As tags mostram o status de todos os projetos de um produto ou departamento.
  - title: Seus próprios critérios
    details: Variantes mudam regras e tolerâncias para projetos selecionados. Suas próprias regras são adicionadas como módulos JavaScript.
  - title: Sem banco de dados
    details: Configuração e resultados são arquivos no Git. Um workflow semanal do GitHub executa as regras e publica os resultados.
---

## Como funciona

1. Os projetos ficam em `config/repos.json`. Com o servidor local, também é possível importar as dependências de um `package.json`.
2. `npm run evaluate` executa as regras, no seu computador ou toda semana no GitHub Actions.
3. O app mostra os resultados, o histórico de cada projeto e o motivo do seu status.

O app publicado é somente leitura. Para adicionar projetos, iniciar testes ou editar variantes, use o [servidor local](/pt-BR/quickstart).

Os [relatórios de qualidade](/pt-BR/quality-reports) mostram como o próprio cockpit é testado e do que ele é feito.
