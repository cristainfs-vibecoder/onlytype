# Prévia compartilhada de parágrafos — 30/10/2026

Componente `ONLYOFFICE / Amostra de parágrafos` (`1145:9740`) com dois parágrafos fixos de Lorem ipsum, aplicado às abas Fonte, Parágrafo, Bordas e fundo e Idioma nos modos Claro e Escuro. As quatro abas usam a mesma amostra e os mesmos dados do rascunho; efeitos de abas diferentes são cumulativos.

O componente é inserido no componente já existente de Prévia pela propriedade `Exibir parágrafos#1145:0`. Os oito overlays antigos de amostra foram removidos. Numeração continua com sua amostra específica, sem o texto de parágrafos. A janela permanece 1040×704; a prévia 352×492; a folha branca de cantos quadrados 328×440. O conteúdo tem margens de 24px e rolagem vertical se necessário.

A amostra acompanha família/face/tamanho, cor, realce e fundo do caractere, sublinhado/tachado, caixa, alinhamento, recuos e primeira linha, espaçamentos e entrelinha. Bordas e preenchimentos usam as variáveis existentes; a configuração continua visível ao trocar de aba. A reação de Idioma é ilustrativa, com marcas sobre o texto latino e exemplos de inglês/espanhol, sem executar o corretor.

As variantes Alinhamento e Caixa e as variáveis de medidas pertencem à amostra compartilhada. A aparência da janela e das abas continua vinculada aos componentes anteriores. Foram completadas as ações de navegação entre as quatro abas nas oito instâncias, mantendo o tema: o Figma não permite destinos NAVIGATE em outra página, onde ficam os masters.

## Conferência

Conferidas estruturalmente as oito telas e as duas telas de Numeração: dimensões mantidas, dois parágrafos nas telas solicitadas e conteúdo de parágrafos oculto em Numeração. Doze cenários de cálculo passaram com valores disponíveis nos controles do protótipo.

No navegador interno: fonte normal/negrito/itálico atualizou imediatamente; centralização e bordas externas persistiram ao percorrer as quatro abas; mudar para inglês atualizou a marca ilustrativa de revisão; a fonte regular persistiu no retorno a Parágrafo. Os dois temas foram conferidos visualmente. Capturas: [claro](previa-paragrafos-compartilhada-claro-20261030.png) e [escuro](previa-paragrafos-compartilhada-escuro-20261030.png).

## Limites do protótipo

A amostra não executa o motor de documentos. Paginação, viúvas/órfãs, composição avançada, alinhamento ótico, recursos OpenType e deslocamento personalizado de linha de base continuam critérios da implementação. O texto permanece Lorem ipsum.

Os controles numéricos de Figma usam valores finitos existentes; valores arbitrários digitados não são um campo nativo. Fonte Minion 3 é representada por Source Serif 4 e Arial por Inter. Bordas respondem a visibilidade, cor, espessura e distância, com traço sólido na amostra; padrões complexos/dobrados não são reproduzidos. Tachado duplo usa uma segunda decoração como aproximação visual.

[IDs, vínculos, simulações e evidências](previa-paragrafos-compartilhada-20261030.json). Somente design e documentação, sem alteração no aplicativo.
