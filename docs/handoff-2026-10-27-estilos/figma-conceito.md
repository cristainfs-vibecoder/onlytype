# Finalização do conceito de Numeração e Tabela

Executar em Meta, GPT-6.1 Terra/alto/rápido. Ler README. Criar a própria Meta sem orçamento de tokens: concluir a revisão visual/funcional do conceito e protótipo de Numeração, preservar/completar a consistência de Tabela e entregar referência verificável para implementação. Esta conversa altera somente Figma e documentação de design; não código, bundles, SDK, serviços ou instalação.

## Correção humana prioritária de 27/10

O usuário rejeitou a substituição das abas principais da janela pelas opções de Numeração. Manter navegação principal visível no contexto apropriado ao tipo de estilo; Lista e fonte, Sequência e posição, Parágrafo do nível são **subabas dentro de Numeração**. As subabas locais de sequência/posição e de fonte avançada continuam aninhadas, sem quebrar o fluxo global.

Remover a troca local Claro/Escuro. O tema acompanha o programa; variantes claras/escuras servem como referências do design. No lugar do controle de tema, colocar **seletor de estilos no cabeçalho** para navegar entre estilos, reutilizando componentes/catálogo existentes. Preservar rascunho pendente (não aplicar/descartar silenciosamente); seletor deve ter estados normal, aberto, foco, indisponível e nomes longos. Não duplicar o seletor em Geral sem necessidade. A largura 244 usada no ajuste parcial é escolha de composição, não medida imposta pelo usuário.

## Estado atual e IDs

Página `602:2`; Numeração Claro `605:9`/Escuro `605:760`; Tabela Claro `605:383`/Escuro `605:1096`; entrada `605:1473`. Protótipo: https://www.figma.com/proto/qVq7OzPrIS97ITDx0TVAfg?node-id=605-1473&page-id=602%3A2&starting-point-node-id=605%3A1473&scaling=min-zoom&content-scaling=fixed&hide-ui=1.

A página 03 contém a navegação anterior completa por abas. Exemplo `59:1406` (“Protótipo · Numeração · Claro”), faixa `81:1341` (“Navegação de abas”), x24/y88/664×40. Reutilizar o padrão/componentes, sem copiar ligações cegamente entre páginas: Figma limita o fluxo de protótipo à mesma página. Fonte de referência oficial: https://www.figma.com/best-practices/five-ways-to-improve-your-prototyping-workflow/.

Faixa nova `646:2466` (“XGlobalNav”) está errada: x24/y88/592×32, contém apenas as três opções internas. Componentes de Seletor existentes: família `5:226`, variante normal Clara `5:218`, Escura `5:219`.

**Alterações manuais parciais já gravadas e confirmadas por UI/metadata:** somente no Claro, `605:23` foi trocado de Botão para Seletor existente, x772/y20/244×32, Rótulo Lista editorial. A interação Clique→Numeração Escuro foi removida pelo painel Protótipo. `605:21` Voltar foi ocultado para liberar o espaço; permanece desbloqueado. O seletor ainda não possui menu funcional. As abas/subabas ainda não foram corrigidas; os outros três roots ainda têm controles antigos. Captura parcial: `validation/all-style-concepts-20261026/figma-header-partial-20261027.png`. Não declarar a revisão pronta.

## Trabalho anterior que precisa continuar íntegro

Complementação desenhada: 116 campos por nível, 22 formatos brasileiros, 38 recursos latinos condicionados à face; 21 painéis por tema em `646:2827`; prévia `641:1295`. Fonte básica, Formatação em duas páginas, Escritas/Recursos, sequência, posição e parágrafo contextual (recuos, espaçamento, fluxo, tabulações, bordas/fundo). Não criar galeria de símbolos inexistente no app: texto Unicode e recurso OpenType são conceitos diferentes.

Três ajustes finais antigos ainda sem confirmação: seleção visual única do nível (os nove aparecem azuis), alinhamento dos seletores compactos de categoria/consulta/Criar lista, Restaurar esta borda removendo só o lado escolhido. Escala inicial de opacidade no editor também pendente; player recebeu 1.926 correções e passou por 14 percursos. Script recuperável `numeração-completa-acabamento-recuperável.js` na pasta de protótipos citada no README; **inspecionar estado antes de reaplicar**, pois a execução anterior não teve confirmação.

Tabela representa as 13 áreas nativas e seis grupos: fundo, cor de texto, família, negrito, margens laterais e bordas. Padrão geral não apaga exceções; Padrão da tabela remove só a exceção do campo; Restaurar área remove os seis grupos somente da área. Não inventar editor de todas as propriedades de tabela. Conceitos de Parágrafo sem herança por campo e Caractere com origens continuam válidos; principais frames de Caractere `581:17667`/`581:18005`, cabeçalho de propriedade `588:2517`.

## Encerramento e dependência

Coordenar com limpeza sem esperar sua conclusão: ela não pode apagar nós ativos; informar novos IDs e quais legados foram substituídos. Manter integridade de Aplicar/OK/Cancelar, rascunho por nível, temas e recursos condicionados. Validar capturas e percursos nos dois temas, menus alinhados, nomes longos, rolagem/janela menor e navegação global/aninhada. Figma não prova DOM, teclado completo nem persistência DOCX.

Só publicar `design-ready.json` com status `READY_FOR_IMPLEMENTATION` após desenho e protótipo conferidos. Incluir IDs reais, capturas, comportamentos e limitações. Comunicar a entrega à conversa de código, que só então aplica a nova navegação. A Meta não termina com tentativas de edição ou capturas antigas.
