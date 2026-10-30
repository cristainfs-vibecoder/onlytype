# Painel lateral de estilos · refinamento de 26/10/2026

Proposta solicitada para avaliação no Figma. Não altera a aplicação. A biblioteca existente é `qVq7OzPrIS97ITDx0TVAfg`; a nova área chama-se **04 · Painel lateral de estilos**. Os IDs confirmados e a situação das verificações ficam em `figma-ids.json`.

## Referência e objetivo

Inspeção atual no navegador interno da amostra fictícia `Heranca-e-tipos.docx`, em localhost:4351, SDK 10.0.0-169. Captura: `antes-2026-10-26.png`. O painel mostrado tem cerca de 400 px de largura; cartões repetem o tipo em uma segunda linha e apresentam alturas dependentes da prévia. A captura mostra aproximadamente quatro estilos na região visível.

Conferidos `StylePanel.jsx`, `panel.css`, `panel-model.js` e `native-style-menu.js`. O CSS do painel é igual em produção e testes. A diferença localizada entre as duas versões de StylePanel é a abertura de janela customizada do diálogo; não afeta este refinamento.

## Proposta visual

- Largura sugerida: 320 px; amostra de redução para 280 px. Dimensões propostas, não limite já certificado no aplicativo.
- Linha de estilo: 52 px; tipo20 px e opções32 px na direita. Intervalo interno8 px, margens12 px, intervalo entre cartões6 px. Grupo44 px com nome, chevron e opções dentro da mesma borda. Estilos recuados8 px; opções na mesma coluna dos grupos.
- Tipo por ícone Fluent UI original: parágrafo, caractere, tabela e numeração. A linha não repete esses nomes. Tipo e nome completo ficam na ajuda contextual e no nome acessível.
- Prévia tipográfica em uma linha, limitada visualmente a 22 px. Essa escala não altera o tamanho no documento. Preservar cor e demais características pela superfície do cartão inteiro, incluindo ícones e ações. Evitar bloco de fundo ou hover independente atrás do nome.
- Estilo em uso por fundo, contorno, marca e faixa lateral3 px. Sem frase No parágrafo atual e sem resumo fixo adicional. Foco sobreposto, sem deslocar o conteúdo; hover cobre o cartão inteiro. Estado baseado no retorno do motor, não no último clique.
- Cabeçalho e busca fixos; rolagem apenas no conteúdo. Grupos recolhíveis e lista preservados. Ordenação aparece somente em Lista; criação de grupo somente em Grupos.
- Novo estilo no cabeçalho. Botão de opções permanece encontrável em cada linha; não depende de hover para existir.

## Matriz funcional do recorte

| Elemento/contexto | Evidência e estado | Decisão e comportamento |
| --- | --- | --- |
| Tipo do estilo | Mapeamento paragraph/character/table/numbering já existente em StylePanel; produção/testes | Trocar somente a representação. INSTANCE_SWAP para tipo no componente; preservar o identificador real. Tooltip por ponteiro/foco e nome acessível. |
| Nome e prévia | sp-preview e panel-model; existente | Nome com reticências; texto integral acessível. Não usar abreviação como identificador. Cor original com superfície de contraste. |
| Tamanho herdado do parágrafo | fontSizeInherited em estilos de caractere; existente | Informação na ajuda contextual, sem segunda linha permanente. Herança não é indisponibilidade. |
| Aplicar e selecionar | apply(style), aria-pressed e asc_onParaStyleName; existente | Clique aplica pelo fluxo atual; marca reflete retorno do motor. Botão ⋯ abre ações sem aplicar. |
| Busca, grupos, lista e ordem | displayStyles/panel-organization e controles atuais; existente | Reorganização visual. Preservar busca por nome, expansão, ordem e persistência existentes. |
| Ações por tipo/permissões | native-style-menu.js e menuEditable; existente e condicional | Editar, atualizar da seleção, excluir/restaurar somente quando o contrato atual permitir. A amostra de menu não amplia permissões nem cria novo comando. |

## Biblioteca e alcance

Família nova **ONLYOFFICE / Item de estilo lateral**, com 12 variantes (seis estados em dois temas), propriedades Nome e Tipo e instâncias dos botões/ícones existentes. Ícones de tipo e ações faltantes são vetores Fluent UI importados da dependência instalada. Cores, raios, gaps e textos usam os fundamentos locais pertinentes. Componentes anteriores não foram modificados; as novas instâncias pertencem ao recorte do painel.

É uma proposta em avaliação. Não substitui a janela de edição de estilos de 1040 × 704, nem amplia o escopo dessa janela.

## Critérios para eventual aplicação

Verificar nomes longos, prévias com cores claras/escuras, estilos importados e tamanhos extremos; nome e ícone não devem deslocar o botão ⋯. Confirmar 280/320 px, dois temas, zoom do navegador e rolagem com cabeçalho fixo. Conferir teclado, foco visível, tooltip no ponteiro e foco, leitor de tela e contraste calculado; rodar axe-core na implementação. Não anunciar conformidade pela aparência do Figma.

Preservar aplicação, menu condicionado, ordenação, grupos, busca, renomeação e arraste existentes. Verificar que o menu não aplica estilo ao abrir. Para ações documentais existentes, testar desfazer/refazer e salvar/reabrir; para Novo/Editar estilo, conservar Aplicar/Cancelar e formatação não editada. Não criar novo estado concorrente de documento, seleção ou histórico.

As telas Figma demonstram composição e estados. Testes DOM, tecnologia assistiva e persistência documental pertencem à etapa de implementação.

## Entrega anterior conferida · capturas superadas

[Prancha principal no Figma](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=496-3) e [estados e ações](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=496-557). Capturas finais `proposta-2026-10-26.png` e `estados-2026-10-26.png` inspecionadas após os ajustes. Desenho com texto, vetores e instâncias editáveis, sem imagem completa da interface como camada. Conferidos visualmente dois temas, larguras 320/280 px, quatro tipos, nome longo, seleção por marca/contorno, foco e indisponibilidade. Tooltips e interações são especificações para aplicação, sem protótipo funcional completo. Captura `proposta-inicial-2026-10-26.png` é histórica, anterior às correções.

## Revisão 2 · hierarquia e seleção

A pedido do usuário: grupo mais marcado, estilo em cinza mais suave e recuado; chevron à direita do nome; tipo ao lado das opções; todos os ⋯ dentro da borda e na mesma coluna. Removida a frase No parágrafo atual, preservando seleção por fundo/contorno/marca/faixa. As capturas dessa revisão são proposta-revisao2-2026-10-26.png e estados-revisao2-2026-10-26.png; foram superadas pela revisão3.

Criada a família Cabeçalho de grupo lateral, quatro variantes em dois temas, e atualizada a família de itens existente. O resumo fixo experimental não foi adotado; seu componente foi removido. Componentes anteriores e aplicativo preservados.

Conferência estrutural: oito cabeçalhos com opções dentro da borda e a mesma coordenada horizontal de seus estilos. Nenhum texto No parágrafo atual nem imagem completa da interface como camada. Conferência visual em dois temas, incluindo largura de280 px. Hover configurado no componente, sem recertificação de todo o percurso da apresentação.

O callback atual asc_onParaStyleName informa estilo de parágrafo. O desenho não comprova rastreamento independente de caractere; requer contrato próprio antes de implementação. Formatação direta não deve alterar a indicação por inferência visual.

## Revisão 3 · posição do chevron e luminosidade

Chevron imediatamente após o texto do grupo, com6px de intervalo; espaço flexível antes das opções, que permanecem internas na coluna255. No tema claro: grupos#e8e8e8 e cartões normais#f5f5f5. No escuro: grupos#333333, cartões normais#505050 e hover#404040. A seleção azul permanece própria. Superfícies de contraste para cores do documento preservadas.

Componentes e instâncias atualizados. Oito grupos conferidos estruturalmente e capturas dos dois temas inspecionadas. Capturas vigentes: proposta-revisao3-2026-10-26.png e estados-revisao3-2026-10-26.png. Sem alteração do aplicativo ou do contrato documental.


## Protótipo de interações · 26/10/2026

[Experimentar tema claro](https://www.figma.com/proto/qVq7OzPrIS97ITDx0TVAfg?node-id=536-28165&starting-point-node-id=536%3A28165&page-id=496%3A2&scaling=scale-down&content-scaling=fixed), [tema escuro](https://www.figma.com/proto/qVq7OzPrIS97ITDx0TVAfg?node-id=536-28340&starting-point-node-id=536%3A28340&page-id=496%3A2&scaling=scale-down&content-scaling=fixed) e [estados dos controles](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=559-4521).

Entregues hover do cartão inteiro, pressionado, foco e indisponibilidade em dois temas; seleção continua marcada durante hover/press. Grupos expandem/recolhem com recomposição vertical, sem alterar seleção; o chevron acompanha o estado. O ⋯ é uma ação independente e não aplica estilo nem recolhe o grupo. Menu de estilo abre ancorado à linha mesmo após recolhimentos; clique fora fecha, Esc fecha e devolve foco ao ⋯. Setas percorrem as ações habilitadas. Itens indisponíveis absorvem clique sem executar ação nem fechar o menu. O ⋯ de grupo demonstra edição do nome sem expandir/recolher; Enter/Esc encerram esse estado. Fechar/Reabrir e troca Grupos/Lista preservam as variáveis da demonstração.

Biblioteca: Item de estilo lateral agora18 variantes; Cabeçalho de grupo lateral16. Acrescentadas famílias locais Painel/Botão (16), Painel/Botão de ícone (10) e Painel/Item de menu (10), preservando os componentes anteriores usados nas outras páginas. Foco persistente é independente do hover; propriedades de texto e ícone permanecem ligadas entre variantes. Registro: `prototipo-interacoes-ids.json`; scripts de autoria em `interacoes/` são históricos, não idempotentes.

Verificação na apresentação do navegador interno: seleção e hover no claro; pressionado temporário; abrir/recolher grupos nos dois temas; menu reposicionado após recolher Títulos no escuro; clique fora; Esc e foco persistente com ponteiro fora; item Excluir indisponível sem fechar; seta para Atualizar da seleção; edição de grupo sem recolher; fechamento/reabertura; grupo vazio expandido. Capturas em `interacoes/01…08` e `estados-interativos-2026-10-26.png`. Reparadas referências de nomes/tipos perdidas na clonagem das variantes; conferida preservação de Caractere/Notas após interação.

Limites: busca e renomeação exibem estados, sem digitação livre; Novo estilo/Criar grupo demonstram estados do botão, sem novos formulários. Editar/Atualizar demonstram ativação e fechamento do menu, sem operação documental. Ordenação e arraste não foram ampliados. A lista de ações indisponíveis desta amostra é uma fixture; a implementação deve usar permissões e contratos nativos. Variáveis do Figma não são arquitetura de seleção do aplicativo. O callback de parágrafo continua sendo a fonte existente; rastreamento independente de caractere exige contrato verificado. Navegação DOM completa, Tab, leitor de tela, tooltips, contraste calculado, axe-core e efeitos documentais serão validados na implementação. Aplicativo, motor e produção não foram alterados.


## Candidata no aplicativo · 26/10/2026

Conceito e interações aplicados na instância única de testes. [Verificação manual e visual](../../../validation/style-panel-20261026/verificacao.md), [hashes e resultados](../../../validation/style-panel-20261026/fontes.json). Painelc599f016bd9780f5;509/509 testes; axe do iframe sem violações nem inconclusivos nos dois temas. Cabeçalho e largura usam extensão/divisor nativos, sem patch de motor. Produção não promovida. O registro do Figma acima permanece referência de design; a implementação utiliza os contratos nativos, sem variáveis da simulação.


Revisão final: nome, marca e tipo compartilham a área de aplicação/hover; ⋯ permanece independente. Clique real no ícone e desfazer conferidos numa cópia fictícia separada, preservando a amostra que estava em uso. [Abrir a candidata validada](http://localhost:4351/?document=a667deb5-6fe3-40f7-b53e-96eb21d02fdb).
