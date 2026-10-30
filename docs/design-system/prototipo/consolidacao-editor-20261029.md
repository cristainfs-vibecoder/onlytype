# Consolidação do editor de estilos · 29/10/2026

Entrega de Figma concluída, aguardando aprovação visual. Nenhuma alteração do aplicativo ou promoção para produção.

## Destinos definitivos

Arquivo principal qVq7OzPrIS97ITDx0TVAfg, página 47:2 — 03 · Protótipo de estilos. Entrada única Editor de estilos em Geral claro 59:425. Documento e estilos do documento conserva a entrada 81:1072. Painel lateral e Notas mantêm seus fluxos anteriores.

| Conteúdo | Claro | Escuro |
|---|---|---|
| Geral | 59:425 | 59:2201 |
| Fonte | 47:3 | 59:1795 |
| Parágrafo | 59:242 | 59:2018 |
| Tabulações | 59:951 | 59:2723 |
| Bordas e fundo | 59:1169 | 59:2930 |
| Numeração | 903:12915 | 903:14285 |
| Idioma | 59:1610 | 59:3353 |
| Tabela | 605:383 | 605:1096 |

Fonte conserva as cinco ilhas de 29/10, sem Escritas, subabas ou herança. Os dez botões de Formato/Posição têm raio de 6 px. Parágrafo preserva Não hifenizar, opções especiais, separador, alinhamento superior e Estrutura horizontal.

Numeração reutiliza Aba lateral 843:31250, com rótulo de largura preenchida e altura automática. A família duplicada foi removida após trocar 146 instâncias. O conjunto 903:15870 mantém 42 painéis de 524 px, nos dois temas; a prévia 903:15691 tem 252 px. Escritas, herança e opções avançadas próprias de Numeração foram preservadas. O seletor compartilhado 923:7929 reúne Corpo de texto, Lista editorial, Lista de títulos e Tabela editorial.

A duplicação visual apontada em Sequência e posição foi corrigida nos três estados internos dos dois temas: Sequência e Posição e tabulação agora usam a aba horizontal existente 7:77, no topo do conteúdo. A lateral desse contexto conserva apenas as três divisões principais. Abas de 260 × 40, intervalo 4, em (200,144); painéis em (200,196); paginação em (200,600), terminando em 632, acima do rodapé. Foram reposicionados 30 menus, preservando as ações dos 12 controles.

## Estado e limpeza

A colagem emitida antes da interrupção terminou com atraso, recebendo 237 objetos. Não foi repetida. O usuário autorizou aproveitar somente o necessário. Foram retirados lançadores, propostas isoladas e duplicatas e, após auditoria de alcance, outros 654 quadros sem uso. Os componentes e 639 menus/etapas referenciados ficaram agrupados na própria página, nas seções 948:6307 e 948:6306, sem pontos de início técnicos.

As etapas de Tabela permaneceram com os quadros existentes. Foram recompostos os destinos necessários após a mudança de página; padrão, exceções de área e seus valores foram mantidos. O cabeçalho antigo sobreposto e Voltar foram removidos; o botão de tema existente foi tornado visível.

As 2.531 variáveis da origem estão locais nas coleções 917:226, 917:227 e 917:228, incluindo vínculos em descendentes invisíveis. A auditoria de destinos encontrou zero destinos quebrados, zero ações URL e zero referências de variáveis remotas. A conferência de 7.719 instâncias identificou duas referências importadas com chaves idênticas às da biblioteca local. A troca de 611 itens de menu para o componente local 7:115 eliminou também a referência importada do ícone; a reconferência retornou zero componentes remotos.

A entrada em Numeração vai diretamente para 903:12915/903:14285 nas 12 abas, preservando as outras 126 ações. As 1.015 ações derivadas existentes são executadas na própria janela em nove reações temporizadas independentes (0,01 a 0,21 s; máximo de 120 ações por bloco), sem navegação nem escrita nos valores aplicados ou rascunhos. Isso evita os nove quadros vazios na entrada. As antigas etapas 903:16591/903:16646 continuam referenciadas somente pelas operações internas existentes. As cinco abas de saída anteriormente restritas foram ativadas nos dois temas com as mesmas ações de Geral, sem alterar o layout. O tema atual é registrado ao abrir os seletores. Os grupos 966:1577/966:3154 ocultam o conteúdo de Numeração em Geral; coordenadas absolutas, vínculos e ações dos 260 filhos de cada grupo foram comparados e preservados.

Não foi criada prancha nem arquivo de backup. As informações do marco temporário Antes da consolidação do editor de estilos · 29/10/2026 foram excluídas pelo histórico nativo; o histórico automático e o marco anterior de 27/10 foram preservados. O auxiliar nN4rn1IfcuDneUfxdqdUQ0, cuja única página era Numeração e tabela, foi movido para a lixeira do Figma após conferir a consolidação e as dependências.

## Verificação

Percursos conferidos no navegador interno: entrada direta em Geral; Fonte e Parágrafo atuais; sete abas no mesmo arquivo; três divisões de Numeração; níveis e recursos avançados; temas; aviso de rascunho; troca entre Lista editorial e Lista de títulos; Aplicar; Cancelar restaurando o itálico aplicado do nível 2 após troca de estilo e reabertura; OK preservando negrito/itálico após reabrir e mudar o tema. Em Tabela: padrão, exceção de cabeçalho, prévia, Aplicar, Cancelar, OK e temas. Em Sequência: duas páginas, Posição e tabulação e ancoragem de menu nos dois temas.

A conferência dos 42 painéis é estrutural; os percursos do player são representativos. Algumas capturas exigiram atualizar o enquadramento nativo do player para completar o redesenho. Valores finitos e caches são mecanismos do protótipo. Teclado integral, leitor de tela e persistência DOCX pertencem à implementação futura.

Evidências: editor-unico-auditoria-20261029.json, editor-unico-percursos-20261029.json e capturas editor-unico-*.jpg nesta pasta. Os registros anteriores são históricos; os destinos desta tabela e do manifesto são os vigentes.

### Correção da navegação de Numeração · 29/10/2026

As entradas e saídas por Fonte, Parágrafo, Tabulações, Bordas e fundo, Idioma e Geral foram percorridas nos dois temas. Os rastros das entradas tiveram apenas o quadro final de Numeração. O itálico pendente no nível 2 permaneceu depois desses percursos e da mudança de tema. Cancelar retornou a Geral; reabrir exibiu Regular e Sem alterações. Nenhum quadro ou variável adicional foi criado.

A atualização em uma única sequência de 1.015 ações excedia a pilha do player; essa tentativa foi retirada. A versão vigente usa blocos independentes de até 120 ações, sem novos erros observados no percurso final. Algumas capturas exigiram mover o ponteiro para completar o redesenho do player; não foi feita medição quadro a quadro. Evidências: `editor-unico-numeracao-percursos-20261029.json`, `editor-unico-numeracao-auditoria-20261029.json` e `editor-unico-numeracao-navegacao-20261029.jpg`.

### Troca local das divisões de Numeração · 29/10/2026

O defeito também foi reproduzido em Sequência e posição e Parágrafo do nível: os controles claros enviavam um código ao quadro vazio 903:16701, enquanto os escuros navegavam condicionalmente ao início da sincronização. Foram resolvidas as ramificações de cada código e comparadas as ações dos dois temas. As ações resultantes trocam somente a visualização, mantendo as 54 condições de salvamento de tabulações. As variáveis de visualização modificadas não são entradas da sincronização derivada, dispensando essa passagem na troca de painel.

A correção abrange 88 controles: as três divisões (estados normal/selecionado nos dois temas), abas internas e paginação de Sequência e de Parágrafo do nível. Nenhum quadro, variável ou componente foi criado. Auditoria recursiva: zero ações de navegação nesses controles e prefixos de salvamento idênticos aos originais. As etapas técnicas continuam disponíveis para operações de edição que efetivamente precisam delas.

Percursos isolados no navegador interno confirmaram trocas locais nos dois temas, com rascunho de itálico no nível 2 preservado. A aba temporária foi fechada. Os testes não esgotam combinações de tabulações pendentes e propriedades. Evidências acrescidas aos JSONs de navegação existentes e captura `editor-unico-paragrafo-nivel-sem-recarga-20261029.jpg`.

### Espaçamento das propriedades de Bordas · 29/10/2026

Separado o seletor de lado dos botões de Traço por 16 px. As quatro linhas foram deslocadas juntas em 16 px, mantendo passo de 48 px, alinhamentos e áreas de interação dos steppers. O grupo de propriedades passou a 260 px e o Fundo resumido a y=272; sua base em 388 coincide com Lados. O estado sobreposto de bordas especiais acompanhou o deslocamento. Conferidos os dois temas por captura do Figma e igualdade das reações antes/depois. Nenhum componente, quadro ou fluxo adicional. Capturas: `editor-unico-bordas-espacamento-claro-20261029.png` e `editor-unico-bordas-espacamento-escuro-20261029.png`.

### Idioma e herança do Fundo · 29/10/2026

Retiradas as linhas Leste asiático e Bidirecional e os três botões de origem/herança de Idioma, nos dois temas. A caixa foi reduzida de 172 para 84 px; o seletor Latino passou a 348 px e suas ações permaneceram idênticas. O seletor foi aberto no player.

O Fundo do parágrafo usa a propriedade compartilhada existente `Exibir origem#898:0` em falso nas instâncias `390:17571`/`390:17955`, com as reações locais do botão retiradas. Sem fundo, cores, densidades e o componente compartilhado foram preservados. Conferidos Fundo claro e escuro no player e capturas de Idioma nos dois temas. Nenhum componente, quadro ou fluxo novo.

Limpeza concluída: excluídos 12 menus exclusivos sem referências nos quatro proprietários identificados pela auditoria do fluxo. Confirmada a ausência das duas linhas, dos seis botões de Idioma e dos botões de origem do Fundo nos dois temas; Sem fundo mantém sua ação. A varredura inicial excedeu o tempo da ferramenta sem aplicar a remoção; a conferência direcionada concluiu a limpeza.

### Bordas e Fundo na mesma tela · 29/10/2026

Retiradas as subabas dos quadros `59:1169`/`59:2930`. A região de edição existente passou a y=144 e 640 × 488, com rolagem vertical própria. As bordas permanecem no formulário. Opções de fundo revela o componente completo existente em y=404 e leva até ele; Recolher opções retorna ao início. O resumo de Fundo fica oculto enquanto o editor completo está expandido, evitando dois campos de cor base visíveis. Prévia e rodapé continuam fixos.

Reutilizadas as variáveis de visualização `390:15529`/`390:15530` e preservadas as 86 ações existentes de atualização em cada botão. Acrescentadas duas instâncias do botão compartilhado para recolher, sem quadros de tela, componentes principais ou variáveis novos. As antigas faixas de subabas viraram âncoras técnicas de 1 px sem filhos; não têm ponto de início. A âncora permanece disponível porque o destino inicialmente oculto não é aceito como destino estático de rolagem. A rolagem usa a [ação nativa SCROLL_TO](https://developers.figma.com/docs/plugins/api/Action/). O contêiner avançado tem altura mínima da área rolável para permitir alinhá-lo pelo topo sem expor fragmentos cortados das bordas.

Conferidos no player: expandir/recolher nos dois temas sem trocar o quadro, rolar de volta até as bordas mantendo Fundo expandido, mudar de tema preservando posição e editar densidade de 25%, que permaneceu ao recolher/reabrir e mudar o tema. A borda inferior de 0,5 pt permaneceu. Herança continua ausente no Fundo. O rascunho usado na conferência foi descartado com a aba temporária. Permanecem as duas entradas legítimas: Editor de estilos e Documento e estilos do documento. Evidências: arquivos `editor-unico-bordas-progressivo-*`; conferência representativa, sem esgotar combinações de cores e densidades.
