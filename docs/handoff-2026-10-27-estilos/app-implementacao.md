# Aplicação no ONLYOFFICE de testes e auditoria final

Executar em Meta, GPT-6.1 Sol/extra alto/rápido. Ler README. Somente esta conversa altera código do app. Criar a própria Meta sem orçamento: acompanhar entrega Figma e aplicar/validar o conceito aprovado, ao menos Numeração e o cabeçalho/navegação comuns; concluir Tabela quando a respectiva referência estiver conferida, preservando os conceitos de estilos e notas existentes; executar a auditoria técnica final planejada. Nunca promover para produção sem autorização explícita.

## Dependência do Figma

Antes de implementar a nova navegação, aguardar a conversa de conceito e `design-ready.json` com `READY_FOR_IMPLEMENTATION`, nós/revisão e evidências atuais. O usuário mandou corrigir primeiro no Figma, depois aplicar. Enquanto isso, conferir baseline/instalação, preparar testes e investigar lacunas independentes; não redesenhar por conta própria. Acompanhar com `wait_threads` em intervalos limitados, confirmando estado real da conversa. A limpeza Figma é independente e não bloqueia automaticamente o restante.

Regra humana: Numeração não substitui as abas principais; suas três opções são subabas. Tema segue o programa, sem botão local. No lugar desse botão, seletor de estilos no cabeçalho; preservar rascunhos pendentes e catálogo real. App.jsx hoje contém a causa: renderiza alternativamente a faixa global ou a faixa de Numeração, e ainda tem botão Claro/Escuro.

## Ambiente preservado

Instância completa existente em localhost4351/8102; saúde fora do sandbox respondeu ready:true. Não iniciar outra. SDK10.0.0-169; tag nativa `bc5ffa8222cd7410`; fontes revisão `331454842ad4d52dcfd11d5c0adb24c4b63840ce93241374332cb2e511ce9233`. Diálogo instalado `8ce9d03568fe8e54`, extensão style-editor `55f121f695db9c97`, painel `4d5a29b0a2e8e693`; conferir bytes atuais antes de instalar.

Sessão própria sintética: `931ebe04-2d63-4872-970e-e4a156b4a5c0`, URL http://localhost:4351/?document=931ebe04-2d63-4872-970e-e4a156b4a5c0, arquivo `fixtures/all-style-concepts-20261026/Candidata sintética.docx`. O modal foi fechado sem rascunhos e o viewport emulado foi removido. Preservar sessão preexistente do usuário `f13c3521-cf92-46aa-b561-5821e1b6de33`: contém texto real, não usar como fixture. O arquivo antigo “Candidata conceitos de estilos.docx” tinha material jurídico, não usar.

## Implementação instalada de Numeração

Três grupos, fonte do marcador com origem Do texto, B/I/U, menu Formato sempre visível, sem correntes. Avançados com Formatação em duas páginas, Escritas e cinco categorias de Recursos por face. Prévia nativa do nível selecionado em Source Serif 4 10 pt e Inter14 pt, com amostra de glifos; sem registrar estilos nem histórico paralelo. Ensaio real salvou negrito próprio false e liga=1 somente no nível1; outros oito preservados. Cancelar descartou itálico pendente. Prévia é do motor, não reconstruir em CSS.

Parágrafo/Caractere e notas vieram da conversa `01a178fd-aa53-7970-bd05-c862158f4ecb`, “Aplicar estilos e notas na instância…”. Preservar. Regressões pertinentes entram na auditoria; não reabrir suas decisões sem problema concreto.

## Base de Tabela somente nos fontes

commands.js lê/escreve/restaura 13 áreas por setters nativos e cópias; seis grupos: background, textColor, fontFamily, bold, margins, borders. Snapshot `nativeTable.regions` distingue own/values/inherited. Prévia-scene aplica prepared.table em cópias. **Ainda faltam TablePanel, merge de draft por área, desenho por CTable nativo e ensaios integrados. Não houve build/sync de tabela.**

Correções anteriores: contexto compilado nativo preserva trama/cor/medidas herdadas e padrão geral alterado junto à região independentemente da ordem. Revisão independente substituiu Claude com autorização humana. Terceira e última rodada fechou P2 de cópia tabela→tabela com base omitida: preserva BasedOn no compilador e no setter; base:null continua remoção explícita; pai ausente recusa antes da criação. Produto mudou cinco linhas nessa última rodada.

Hashes atuais no pacote `validation/all-style-concepts-20261026/table-native-review-3-manifest.json`: commands.js `591dfd6a1edd85c1ede15dae684f2626d201cdf9709f97c882de19a93c208e21`; table-style-regions.test.mjs `8708be60ed8863d60519d80b6ae697951ae4acb861dff7b197dd0c35f2a63350`. 44/44 testes direcionados passaram (14 de tabela), confirmados pelo revisor; logs table-copy-base-red.log/green.log e relato table-independent-review-3.md. Antes da última correção, suíte completa549/549 (26,4s). **Não confundir 44 direcionados com suíte completa atual ou auditoria final.**

Para TablePreview: AscWord.CTable/DrawingDocument/owner nativos no mesmo documento transitório já utilizado. CTable.Set_TableStyle e Set_TableLook; cell.GetPageBounds para geometria de contorno/seleção; desenhar tabela inteira pelo Draw, não parágrafos isolados. Não usar novo CStyle registrável. Amostra seis linhas/três colunas conforme Figma. Conferir aplicação das condições de faixa/primeira/última coluna no TableLook real para não simular regiões erradas.

Lacunas: cores/margens/bordas e origem real nos controles; medidas não zero; história integrada de tabela; copiar tabela herdada e salvar/reabrir; todas as variantes e janela menor. O teste de Caractere ainda usa prévia10/12 em native-preview-scene, enquanto referência10/14 deve ser conferida ao finalizar variantes.

## Auditoria obrigatória após implementação

Plano `docs/superpowers/plans/2026-10-26-auditoria-tecnica-final.md`, revisado e com oráculos/limites prévios. Plano de implementação `2026-10-26-all-style-concepts.md`. Registro canônico `docs/integracao-arquivos.md`. Evidências em `validation/all-style-concepts-20261026/`; auditoria final deve ir em `validation/technical-audit-20261026/` conforme plano.

Executar debugging/causa raiz; análise estática e lint disponível; segurança das customizações; integridade da engine/integracões; persistência/histórico/DOCX com leitor independente zipfile+ElementTree; desempenho/CPU/memória/render/chamadas redundantes; estabilidade/concorrência/recuperação; regressões e correções/retestes. Segurança Standard ainda não iniciada: seguir skill codex-security:security-scan, preservar scanId/token e não criar scans substitutos após falha.

Não há linter configurado nem executável identificado; relatar honestamente, não chamar esbuild de lint. Sandbox bloqueou portas e capacidades nativas de arquivo em execuções anteriores; a suíte completa passou fora dele. Não atribuir negativas do sandbox a regressão.

Respeitar limites de carga e sessões do plano. Não interromper rede/disco/engine global para testar recuperação com documentos alheios abertos. Não declarar ausência de regressão sem baseline comparável. Só concluir Meta com requisitos verificados e relatório final; pendência crítica/evidência insuficiente implica **NÃO APROVADA PARA PRODUÇÃO**. Build/testes não autorizam deploy.
