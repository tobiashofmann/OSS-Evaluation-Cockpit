<script setup>
import { withBase } from 'vitepress';
</script>

# Relatórios de qualidade

Estes relatórios tratam do próprio cockpit, não dos projetos avaliados. São gerados em cada implantação e estão em inglês.

| Relatório | Conteúdo |
| --- | --- |
| <a :href="withBase('/reports/allure/')" target="_self">Resultados dos testes (Allure)</a> | Cada teste unitário e cada teste visual com resultado e duração, as capturas de tela das páginas e a tendência das últimas 20 implantações |
| <a :href="withBase('/reports/coverage/')" target="_self">Cobertura de código</a> | Linhas, desvios e funções executados pelos testes unitários |
| <a :href="withBase('/reports/sbom/production.html')" target="_self">SBOM: produção</a> | Pacotes e licenças necessários para o app, a linha de comando e o servidor local |
| <a :href="withBase('/reports/sbom/development.html')" target="_self">SBOM: desenvolvimento</a> | O mesmo, com todas as ferramentas de build, teste e documentação |

## Bom saber

- **Testes:** o site só é publicado se todos os testes passarem. Uma captura de cada página é comparada automaticamente, e os detalhes são verificados manualmente, veja a [visão geral dos testes](/docs/test-table) (em inglês).
- **Tendência:** no relatório Allure, abra o menu no canto superior esquerdo e escolha **Graphs**.
- **Cobertura:** abrange a lógica, o servidor e a linha de comando, mas não os componentes Vue. O mínimo exigido é 70 %.
- **SBOM:** um aviso vermelho indica licenças não aprovadas pela OSI e licenças com copyleft forte (GPL, AGPL). Creative Commons (CC0, CC-BY) e PSF-2.0 são aceitas.

## Arquivos SBOM

| Escopo | CycloneDX | SPDX |
| --- | --- | --- |
| Produção | <a :href="withBase('/reports/sbom/sbom-production.cdx.json')" target="_self">sbom-production.cdx.json</a> | <a :href="withBase('/reports/sbom/sbom-production.spdx.json')" target="_self">sbom-production.spdx.json</a> |
| Desenvolvimento | <a :href="withBase('/reports/sbom/sbom-development.cdx.json')" target="_self">sbom-development.cdx.json</a> | <a :href="withBase('/reports/sbom/sbom-development.spdx.json')" target="_self">sbom-development.spdx.json</a> |

## Gerar localmente

`npm run reports` grava os relatórios em `reports/site/`. `npm run site` gera o site completo em `_site/`. Com `npm run docs:dev`, os relatórios não estão disponíveis.
