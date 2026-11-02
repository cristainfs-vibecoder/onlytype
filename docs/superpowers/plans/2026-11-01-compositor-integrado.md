# Compositor global com justificação óptica integrada — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Somente a sessão principal edita; revisões são de leitura.

**Goal:** Consolidar a base de produção e o experimento 813c79e em um PR revisável, com controle único e influência óptica real nas quebras.

**Architecture:** Manter o DP e suas podas/envoltórias. Reutilizar o seletor limitado de até quatro composições, avaliadas pelo refinamento combinado, e aplicar os deltas somente pelo alinhamento nativo. Um módulo mantido contém a qualidade/refinamento e o adaptador; protótipos antigos servem somente de oráculos em fixtures de teste.

**Tech Stack:** ONLYOFFICE 10.0.0-169, SDK3679e037, core76af764f, JavaScript/C++, instalador transacional existente, Node test e navegador interno.

**Spec:** Pedido escrito do usuário “Consolidação final — Compositor global com justificação óptica integrada”, seção de decisões correspondente em docs/integracao-arquivos.md. O usuário delegou a escolha da arquitetura, preferindo a híbrida; builder check independente não encontrou questão material em aberto.

## Global Constraints

- Base limpa origin/main1c50ec5; produção nunca é alvo de escrita. Instância única ONLYOFFICE-testes/app.
- ParagraphComposer é o único controle de composição/redistribuição; OpticalMarginAlignment permanece independente. Nenhuma geometria persistida ou novo interruptor.
- Preservar os801 testes anteriores, conteúdo, links/notas, histórico, cursor e seleção; fallback explícito por contexto inelegível.
- Limites existentes:16,7ms mediana adicional,33,4ms p95 adicional,100ms p95 ligado; PDF0,03pt; interrupção preventiva1GiB/ação1s/recálculo60s. Não apagar falhas antigas.
- Imagens A/B300dpi, páginas e ampliações, sem diagnóstico sobreposto. Originais protegidos; somente cópias autorizadas e fixtures fictícias.
- Não fechar PRs7/8 antes de conferir completude; não fazer merge ou promoção. PR pronto depende de evidências válidas.

## Review Focus

- Composição desligada e margem óptica ligada devem preservar a independência do recurso de margem, sem redistribuição.
- Primeiro layout, recálculo completo e Undo não podem depender de geometria antiga de Pages ou zoom.
- Mudança de fonte, ligatura ou espaço não ASCII deve invalidar corretamente o plano ou cair no caminho seguro.
- Instalação/rollback precisam aceitar o tuple anterior, sem substituir biblioteca PDF desconhecida nem perder os bytes originais.
- Alternativas projetadas que cruzem páginas ou usem métricas indisponíveis não podem ser tratadas como medições ópticas exatas.

## Task1 — Núcleo óptico único e oráculos

**Files:** extensions/paragraph-composer/optical.js; tests/paragraph-optical.test.mjs; tests/fixtures/optical/legacy/*; testes ópticos existentes.
**Interfaces:** API ParagraphOptical com select(input,model,paragraph,baseline,solve), cacheRecord/restoreRecord e snapshot; qualidade/refinamento privados. Sem configure público/modos por documento.

- [x] Recuperar kernels de813c79e e manter cópias antigas exclusivamente como fixtures de regressão; preservar todos os casos anteriores.
- [x] Red: testar equivalência dos deltas/custos congelados, influência real em fixture nativa, ausência de configurações extras, rejeição de alternativa pior e fallback de links/referências.
- [x] Consolidar somente funções utilizadas pela variante combinada, com mesmos custos/limites. Separar métricas derivadas de decisões sobre autoria.
- [x] Green: testes focados e comparação integral de decisão nativa congelada.

## Task2 — Composição e adaptação nativas

**Files:** extensions/paragraph-composer/engine.js e sdkjs.patch; optical.js; testes de composição/integridade.
**Interfaces:** engine consulta ParagraphOptical somente com ParagraphComposer=true; origem física atual vem de wrap, não de Pages antigo. Adaptador mede e repete somente alinhamento de linhas ajustadas+final, com invariantes quantizados.

- [x] Red: desligado não seleciona/refina; ligado seleciona candidatos; margem independente; determinismo e cache por entradas completas.
- [x] Integrar módulo ao fluxo real, preservando solver e suportePR6. Documentar limites de projeção, paginação e conteúdo; usar fallback seguro onde não houver geometria suficiente.
- [x] Green: solver versus enumeração, contração assinada, custos admissíveis, herança/metadadosv1/v2, Undo e invalidação.

## Task3 — Build, PDF e atualização reversível

**Files:** extensions/font-features/build-sdk.mjs, build-native.mjs, install.mjs/install-core.mjs/assets/manifest.json; paragraph-composer/core.patch; SDKs distribuídos e libPdfFile.so; testes nativos/instalador.
**Interfaces:** mesma transação cobre SDK e biblioteca PDF; adição reconhecida do asset usa hash baseline fixado e blob original, inclusive com snapshots antigos. Fontes/pins/proveniência e revisão atualizados juntos.

- [x] Red: tupla antiga+asset novo, biblioteca desconhecida, rollback interrompido e restauração de snapshot anterior.
- [x] Incorporar patchCTextWord::Add já validado; incluir módulo óptico no SDK e conversor/headless, sem carregamento manual.
- [x] Build na instância existente, validar hashes/ABI, instalar com todos os documentos fechados; smoke e reversão real.
- [x] Green: instalador, teste C++ e suíte completa com pelo menos801 casos.

## Task4 — Diagnóstico de pintura e desempenho

**Files:** fixtures de benchmark/registro, evidências novas em validation/compositor-integrado-20261101/.
**Interfaces:** referência globalPR6 versus integrada, mais uniforme quando necessário. Sem manter objetos de módulos antigos para rollback; recarregar o frame restaura.

- [x] Fixar cenários/amostras/limites antes da coleta. Preservar séries antigas18,9ms e confirmações próximas10ms.
- [x] Instrumentar fase de entrada, execução, callbacksRAF e pintura nativa com/sem sonda. Controle contrafactual com atraso conhecido separa arredondamento por frame de trabalho óptico real.
- [x] Executar cinco corpora,60amostras/braço/cenário, ordem contrabalançada, originais e fases equilibradas. Sem builds/profiler/revisão concorrentes na coleta formal.
- [x] Atribuir divergência por evidências; não substituir reprovação por uma repetição verde. Memória/recálculo medidos à parte, capturas em lotes.

## Task5 — DOCX, geometria, headless e imagens

**Files:** fixtures e verificadores existentes; evidências locais e PNGs de entrega em Documents/Codex.

- [x] Testar início/meio/fim, links e notas, Undo/Redo, clique/seleção, incremental=completo, edição que propaga paginação, salvar/reabrir e metadados anteriores.
- [x] Exportar PDF pela API pública e caminho headless; casar todas as chamadas de glifos, incluindo controles negativos0,5pt; limite0,03pt.
- [x] Capturar páginas A/B300dpi e recortes das quebras alteradas; registrar fronteira/custo antes/depois e irregularidades, sem alegar ganho perceptual por métrica.
- [x] Suíte completa final e revisão independente do diff real; corrigir somente defeitos reproduzidos.

## Task6 — PR consolidado

**Files:** docs/integracao-arquivos.md e uma evidência agregada sanitizada; commits seletivos.

- [x] Conferir bytes/configuração local que realmente entraram na verificação, conta/autoria/remoto e CI/CD.
- [x] Publicar nova branch/PR contra main somente com critérios críticos demonstrados; se não cumprir, apresentar alternativa validada e impedimento, sem forçar aprovação.
- [x] Descrever arquitetura, dependências6/7/8/813c79e, descartes, limites, métricas e rollback. ManterPRs anteriores abertos e não promover.

Entrega: PR #9, https://github.com/cristainfs-vibecoder/onlyoffice/pull/9, contra main1c50ec5. Candidata815/815, SHA do código37296f9; dados/hash de runtime em docs/evidencias/compositor-integrado-20261101.json. Sem merge/promoção.
