# Fonte — Básico e refinamento de Formato

23/10/2026. Refinamento visual de Formato concluído e conferido nos dois temas. O bloco Fonte completo permanece em andamento: a subaba Recursos da fonte ainda não foi composta. Nenhuma implementação no aplicativo.

- [Básico claro](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=18-895)
- [Básico escuro](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=19-497)
- [Estados de Formato](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=43-702)

## Composição aprovada

Formato reúne B/I/U, sobrescrito e subscrito em uma barra de 276×32. Segmentos56×32, bordas compartilhadas e ícones20×20. O ⋯ fica fora da barra, no cabeçalho. O antigo grupo Posição foi removido. Espaçamento e Deslocamento continuam campos independentes, ao lado de Caixa, com128×32 cada. Os dois diálogos1040×704 têm25 instâncias de primeiro nível vinculadas à biblioteca.

O tooltip de cada ícone mostra valor efetivo e origem, por exemplo “Negrito · Ativado / Herdado de Texto padrão” ou “Itálico · Desativado / Definido neste estilo”. Não há origem inline junto dos botões. O menu ⋯ contém Herdar negrito, Herdar itálico, Herdar sublinhado e Herdar posição. A fixture mostra B herdado ativo, I próprio desligado e os demais herdados desligados; somente o reset de itálico fica disponível nesse exemplo. Valor desligado não implica herança.

B/I/U são independentes. Sobrescrito e subscrito representam uma única propriedade vertAlign: são exclusivos; ambos desligados correspondem à linha de base. Desligar a posição ativa grava baseline explícito. Herdar posição remove vertAlign e volta ao valor da base. O menu de herança remove somente a propriedade escolhida, sem afetar as outras.

## Biblioteca compartilhada

| Família | Conjunto | Variantes | Uso |
| --- | --- | --- | --- |
| Ícone de fonte |18:1228|14|Vetores Fluent editáveis e cores semânticas |
| Origem compacta |18:1261|4|Demais propriedades; removida da barra de Formato |
| Grupo exclusivo |18:1386|6|Caixa e tachado |
| Segmento de formato |21:335|10|Cinco glifos × dois temas; botão de ícone aninhado |
| Barra de formato |28:950|12|Dois temas × sem dica ou uma das cinco dicas |
| Tooltip contextual |30:1032|4|Base/Próprio × tema; superfície escura, texto editável |
| Menu de herança de formato |30:998|2|Quatro ações com itens vinculados e estados herdados |
| Opções de formato |41:904|4|⋯ fechado/aberto × tema |

O botão de ícone genérico18:282 permanece32×32 e mantém seus16 estados. O segmento usa override56×32, sem alterar controles de Parágrafo. Botões fornecem normal, sobrevoo, foco e indisponibilidade com seleção independente. Componentes locais ao arquivo; sem publicação de biblioteca ou Code Connect. Manifesto atualizado:20 conjuntos,170 variantes.

**Protótipo:** os estados visuais estão gravados. Conexões de hover/click foram rejeitadas pelo MCP e as transações revertidas; não há interações conectadas certificadas. O comportamento descrito é contrato para aplicação.

## Evidência e contrato funcional

Produção consultada em FontPanel.jsx, font-features.js e character-inheritance.js. Família/tamanho, B/I/U, strike/doubleStrike, caps/smallCaps, vertAlign, color/highlight e tracking/position já existem. Tracking (Espaçamento) e position (Deslocamento) são medidas distintas, com conversões respectivamente ×20 e ×2 a partir de pt; vertAlign é outra propriedade. A [matriz](matriz.json) registra apenas o recorte alterado nesta revisão.

Herdar caractere remove15 chaves básicas, incluindo idioma, e fontFeatures; preservar o alcance amplo e explicá-lo no tooltip. Herdar recursos remove apenas fontFeatures. Caixa/tachado devem preservar os campos pareados e informar origem parcial. Recursos da fonte deverão usar a lista dinâmica da família/face, sem busca/categorias fixas ou galeria de glifos; nomes do conceito são exemplos. Não tratar a tela ainda ausente como pronta.

Minion3 indisponível no Figma: Source Serif4 Bold representa somente a amostra ilustrativa; a implementação deverá usar a família/face real. A folha da prévia mantém fundo branco e texto escuro nos dois temas. O carregamento da fonte foi necessário à captura escura.

## Conferência e aplicação futura

Capturas atuais conferidas: [claro](figma-basico-claro.png), [escuro](figma-basico-escuro.png) e [tooltip/menu nos dois temas](figma-formato-estados.png). Capturas figma-formatacao-foco.png, figma-barra-formato.png e figma-componentes.png são históricas e não representam esta revisão final.

A skill de implementação deverá verificar: nomes acessíveis e aria-pressed; navegação por teclado, foco e tooltip; Escape e retorno de foco do menu; contraste e axe-core; distinção entre falso/zero e ausência; preservação dos campos não editados; Aplicar/Cancelar, desfazer/refazer e salvar/reabrir. Essas verificações do aplicativo não foram executadas neste trabalho de design. Janela menor e conteúdos longos também permanecem critérios para aplicação.
