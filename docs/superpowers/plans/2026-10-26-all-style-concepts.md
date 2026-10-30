# Aplicação dos conceitos de estilos · plano de execução

> Execução nesta conversa, na instância única existente. As decisões visuais e a autorização já constam da conversa e do objetivo ativo.

**Objetivo:** finalizar/revisar o conceito, aplicar todas as novas apresentações de configuração de estilos e comprovar fidelidade visual e usabilidade no aplicativo completo.
**Arquitetura:** reutilizar React 19.2, Base UI 1.7, Fluent, tokens e comandos nativos existentes; manter o motor responsável por estilos, histórico, composição e DOCX.
**Referências:** Figma qVq7OzPrIS97ITDx0TVAfg; docs/design-system.md; docs/design-system/numeracao-tabela/README.md; revisão aprovada de Parágrafo/Caractere e notas já registrada em docs/integracao-arquivos.md.

## Restrições e decisões

- Somente ONLYOFFICE-testes/app; produção e sessão preexistente f13c3521 preservadas.
- Diretório sem Git. Baseline de 71 fontes em validation/all-style-concepts-20261026/before e source-baseline.json; sem novo repositório ou instância.
- Sem dependências novas ou alterações do motor para uma lacuna apenas de interface.
- Sem reduzir formatos, recursos de fonte, valores livres ou preservação de dados importados aos exemplos finitos do protótipo.
- Valores próprios false/zero, exceções por nível/região e características ocultas precisam permanecer distintos da ausência.
- A cópia histórica de notas tinha conteúdo jurídico; não é a fixture de validação. Gerar documento sintético limpo.
- O Figma voltou a expirar na consulta atual. Não reiniciar operações de resultado desconhecido sem inspecionar o arquivo. Continuar trabalhos independentes do app; o fechamento do objetivo continua condicionado à revisão do conceito e à comparação visual.

## 1. Estado e referência

- [x] Conferir processos, conversas e implementação atual. Outra conversa de implementação está ociosa; ponte de testes ativa.
- [x] Preservar fontes anteriores e criar pasta de evidências.
- [x] Gerar/abrir fixture sintética e capturar os diálogos atuais.
- [ ] Reconferir no Figma seleção única, alinhamentos e restauração do lado de borda; salvar revisão confirmada.
- [ ] Registrar matriz de todas as apresentações aprovadas e diferenças reais para o app, incluindo Tabela.

## 2. Numeração

Arquivos: ListEditor.jsx, MarkerFontBasic.jsx, App.jsx, dialog.css; FontPanel.jsx e controles compartilhados somente onde o contexto exige.
- [x] Reorganizar a interface em Lista e fonte / Sequência e posição / Parágrafo do nível, com navegação e foco; preservar preparação das tabulações antes de sair.
- [x] Aplicar composição e origem “Do texto” no marcador, B/I/U e menu de Formato persistente/alinhado; manter todos os 22 formatos e limites nativos.
- [ ] Completar paginação/categorias de Fonte avançada, Escritas e Recursos conforme o desenho, com disponibilidade real por face, sem apagar dados latentes.
- [ ] Testar comportamento de nível, false/zero, abas com edição pendente, Aplicar/Cancelar e restaurar atributo sem apagar os outros.

Verificação: testes direcionados em node --test, build:styles, ensaios do aplicativo completo e comparação Figma/app nos dois temas.

## 3. Tabela e demais apresentações

Arquivos a confirmar pela inspeção: App.jsx, plugin/commands.js, NativePreview.jsx e painel/modelo contextual de tabela.
- [ ] Confirmar leitura/escrita/remoção nativas das 13 regiões e dos seis atributos desenhados; distinguir padrão geral de exceções.
- [ ] Implementar a composição e a prévia com componentes e capacidades existentes; restaurar propriedade/área deve preservar outras regiões.
- [ ] Conferir as apresentações de Geral, Parágrafo, Caractere, Fonte, Tabulações, Bordas/Fundo, Idioma e painel lateral contra a revisão atual; corrigir divergências do escopo.
- [ ] Notas já foram aplicadas em outra conversa; preservar e verificar somente regressões da integração de estilos.

## 4. Validação e encerramento

- [ ] Compilar e sincronizar somente os assets necessários; não reiniciar produção nem a sessão preexistente.
- [ ] Rodar suíte completa e verificadores dos bytes instalados.
- [ ] Comparar imagens lado a lado no mesmo tema, tamanho, conteúdo e estado; incluir menus abertos, foco/teclado, textos longos e janela menor.
- [ ] Exercitar preservar → aplicar → desfazer/refazer → salvar → reabrir DOCX sintético.
- [ ] Revisão final do delta real e correção de achados concretos; registrar design-qa.md, manifesto e links de entrega.
- [ ] Auditar cada requisito do objetivo antes de marcar concluído.


## Registro de progresso · numeração

- Reorganização instalada somente na candidata existente, sem mudanças de SDK ou reinício de serviços. Fonte avançada com Formatação em duas páginas; Escritas preservadas; Recursos com cinco categorias e paginação por disponibilidade real da face.
- Prévia nativa do nível escolhido em Source Serif 4 10 pt e Inter 14 pt. Amostra de glifos/ligaturas adicionada a uma cópia nativa de caractere, sem registrar estilos no documento.
- Baseline de fontes preservada. Suíte completa fora do sandbox: 544/544; a execução no sandbox falhou nas capacidades nativas de arquivo e portas locais, sem atribuir isso a regressão. Depois da amostra tipográfica, 17 testes direcionados passaram.
- Ensaio real: negrito próprio false + liga=1 no nível 1; nível 2 continuou Do texto; Aplicar manteve o diálogo; Salvar original concluiu. XML nativo confirmou os dois atributos somente no nível 1 e os nove níveis preservados. Cancelar descartou itálico pendente. Reabertura e verificação da última revisão ainda em andamento.
- O editor Figma continuou expirando em duas consultas válidas adicionais. A tentativa pelo editor no navegador interno também ficou indisponível; aba temporária encerrada. A apresentação existente continua legível e manipulável. Não declarar as três correções finais gravadas.
- Ainda faltam Tabela, comparação completa nos dois temas, regressões finais, desfazer/refazer e reabertura de uma cópia nova do DOCX salvo.

## Registro de progresso · base de tabela

- commands.js ganhou snapshot das 13 regiões em nativeTable e tableChanges com seis grupos de propriedades: background, textColor, fontFamily, bold, margins e borders. As gravações usam cópias nativas e os setters de histórico existentes. Restaurar campo global também limpa o dono raiz correspondente; preserva as outras áreas e os demais atributos.
- Cópias de estilo de tabela agora levam todas as regiões e propriedades ocultas de linha/célula. Criações simples de outro tipo preservam o caminho existente; tabela criada/copied com edições usa as estruturas nativas vazias do SDK. Nenhum construtor CStyle foi usado para prévia, evitando registro de estilo transitório.
- createNativePreviewScene aplica prepared.table em cópias dos donos. Ainda não existe TablePanel nem desenho nativo de tabela. Esta base não foi compilada/sincronizada no app.
- Cinco testes com classes nativas extraídas da versão instalada verificam false próprio, zero em snapshot, restauração global isolada, preflight/validação antes de escrita e preservação na cópia. 24 testes de leitura/cópia/prévia relacionados passaram após ajustar o caminho de criação simples.
- Antes de disponibilizar a UI, fechar o uso do contexto compilado para cores, sombreamento e bordas quando a região não tem valor próprio (inclusive alterações do padrão geral no mesmo rascunho), e ampliar a cobertura de margens, cores e bordas. Testar criação sem fonte com tableChanges, merge de draft por área e restauração das seis propriedades.
- Próximo trabalho: TablePanel com as 13 áreas e seis campos; native-table-preview por CTable/CTableLook no documento transitório existente; desenho pelo próprio motor, com retângulos nativos de seleção. Mesma pipeline de impressão da prévia atual, sem tabela CSS como simulador.
- Validação numeração final desta etapa: Cancelar/reabrir preservou false+liga e descartou itálico; amostra tipográfica visível. Capturas de tema claro e escuro preservadas. A captura vazia no claro era anterior à composição da imagem; não se reproduziu na observação normal e na captura posterior.
- DeviceMetricsOverride foi removido ao terminar a fase; viewport real atual do navegador interno 2714 × 1596. Modal de teste foi fechado sem rascunho. Abas 6 (protótipo) e 7 (candidata sintética) continuam para a próxima fase; posições de clique antigas de 1440 × 1000 não são válidas após restaurar o viewport.

Última regressão completa após a base de tabela: 549/549, sem falhas, 26,4 s. Nenhum build/sync de tabela foi feito. Delta de fontes em validation/all-style-concepts-20261026/implementation-source.diff; duas alterações de testes existentes não tinham baseline de bytes e devem ser lidas integralmente na revisão.

## Extensão obrigatória de encerramento · instrução do usuário

Após concluir a implementação, executar a auditoria técnica completa definida em docs/superpowers/plans/2026-10-26-auditoria-tecnica-final.md, incluindo integridade/engine, análise estática/lint disponível, segurança, desempenho/recursos, chamadas redundantes, estabilidade/concorrência/recuperação, correções e retestes. O planejamento precedeu novos testes e correções. Meta só conclui com cobertura aplicável e parecer fundamentado; pendência crítica ou evidência insuficiente implica NÃO APROVADA PARA PRODUÇÃO. Sem deploy.

## Ponto de parada · revisão obrigatória

A composição de contexto de tabela foi corrigida e passou em 39 testes direcionados, incluindo quatro reproduções novas. Continua sem instalação. A tentativa de revisão do pacote imutável pelo Claude CLI foi recusada porque a organização desabilitou o acesso de assinatura ao Claude Code. Conforme AGENTS.md, o ciclo foi interrompido; não houve parecer. Aguardando restabelecimento ou autorização excepcional de revisão independente substituta. Registro completo e hashes: validation/all-style-concepts-20261026/review-access-block.md. A auditoria final ainda depende de concluir a implementação e não foi iniciada; Meta permanece incompleta.

## Retomada autorizada · 27/10/2026

O usuário autorizou excepcionalmente revisão independente aqui em substituição ao Claude. O pacote congelado foi revisado somente em leitura, com hashes atuais iguais: nenhum bug concreto encontrado; 9/9 testes próprios reexecutados pelo revisor. Fechar as lacunas indicadas em validation/all-style-concepts-20261026/table-independent-review-1.md, além da validação integrada já planejada. Essa autorização resolve a dependência de Claude, sem dispensar a revisão independente após mudanças relevantes nem ampliar o limite de três rodadas.

## Correção humana de navegação e cabeçalho · prioridade de 27/10/2026

- Preservar as abas principais ao abrir Numeração. Lista e fonte, Sequência e posição e Parágrafo do nível são subabas dentro de Numeração, sem substituir a navegação principal.
- Remover a troca local Claro/Escuro das janelas de edição. O tema acompanha o programa pelo contrato existente de tema inicial e onThemeChanged; claro/escuro continuam variantes de referência do design.
- Usar a posição direita do cabeçalho para um seletor de estilos disponível nas abas, reutilizando o catálogo e o comando de troca existentes. Preservar rascunhos pendentes ao trocar (bloqueio/aviso existente); não salvar ou descartar silenciosamente.
- Conferir Figma e protótipo primeiro; só então aplicar essa correção no app. Usar componentes de Aba/Seletor existentes e atualizar o padrão reutilizável da biblioteca.
- Verificar as duas linhas de abas, teclado/foco, escolha de estilo, nomes longos, rascunho, tema recebido do programa, janela menor e regressões. A validação da base de tabela pode continuar independentemente.

A ferramenta de edição Figma retornou timeout mesmo na consulta somente da raiz, sem carregar a página grande; a tentativa no navegador interno ficou em carregamento e não completou a leitura. A aba temporária foi encerrada; a candidata sintética foi preservada. A leitura de referência continua disponível. Nenhuma mudança de navegação/cabeçalho foi aplicada ao Figma ou ao app nesta retomada; não considerar o desenho corrigido.
