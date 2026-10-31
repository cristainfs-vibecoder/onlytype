# Numeração e tabela · protótipo consolidado · 29/10/2026

**Referência vigente — 29/10/2026:** Numeração e Tabela foram reunidas no arquivo principal, página 03, no fluxo único Editor de estilos. O auxiliar foi movido para a lixeira após conferir dependências. Os registros anteriores abaixo são históricos. A entrega atual está concluída no Figma e aguarda aprovação visual; não autoriza implementação nem promoção para produção.

[Protótipo atual](https://www.figma.com/proto/nN4rn1IfcuDneUfxdqdUQ0?node-id=18-7353&starting-point-node-id=18%3A7353&scaling=min-zoom&content-scaling=fixed&hide-ui=1) · [Prancha clara](https://www.figma.com/design/nN4rn1IfcuDneUfxdqdUQ0?node-id=18-4672) · [Prancha escura](https://www.figma.com/design/nN4rn1IfcuDneUfxdqdUQ0?node-id=18-6012) · [Arquivo histórico preservado](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=602-2)

Proposta para avaliação humana. Não altera o aplicativo nem substitui os conceitos de parágrafo e caractere já encaminhados à aplicação.

## Decisões

Numeração: o dono das escolhas é o nível de lista. Formato e início têm edição comum. Família, tamanho, cor e negrito do marcador podem acompanhar o texto ou ter valor próprio, independentemente. “Do texto” não é zero, branco nem desligado. Duas amostras (Source Serif 4 10 pt e Inter 14 pt) mostram esse comportamento. O menu de negrito fica sempre visível e alinhado à direita do grupo; abre 4 px abaixo, com bordas direitas coincidentes. Seletores recebem a opção “Do texto” em sua própria lista.

Tabela: o padrão pertence à tabela inteira; exceções pertencem a cada área. São representadas as 13 regiões condicionais nativas. A área escolhida recebe contorno na prévia. Editar o padrão não apaga exceções. “Padrão da tabela” remove somente a exceção da propriedade selecionada. “Restaurar área” remove as seis exceções daquela área; restaurar o padrão geral preserva as exceções das outras áreas.

O recorte usa fundo, cor do texto, família, negrito, margens laterais da célula e bordas. É representativo, não um editor completo de todas as propriedades de tabela. A sobreposição da prévia segue a ordem nativa: faixas de linhas, faixas de colunas, última/primeira coluna, última/primeira linha e cantos. Formatação direta de células do documento não é simulada.

## Interação

Rascunho e aplicado separados por tipo de estilo. Aplicar confirma e mantém o diálogo; OK confirma e retorna à entrada; Cancelar/Voltar descartam somente as alterações posteriores ao último Aplicar. Trocar o tema conserva o rascunho. Reiniciar demonstração restaura os exemplos. Clique fora fecha menus; listas extensas têm rolagem.

O protótipo usa escolhas finitas (duas famílias, quatro tamanhos, cores de exemplo, inícios 1–3 e quatro formatos). Não são limites de produto. Campos livres, stepper completo, teclado, foco, leitor de tela, contraste calculado e persistência em DOCX pertencem à futura implementação.

## Cobertura e capacidade

| Recorte | Evidência nativa / estado |
| --- | --- |
| Nove níveis e atributos do marcador | Conceito por nível; implementação existente de numeração não equivale a editor completo de fonte do marcador. |
| Treze áreas condicionais | GetConditionalTableStyle em validation/sources/sdkjs/word/apiBuilder.js; cascata em word/Editor/Table/TableCell.js. |
| Leitura, escrita e remoção de exceções | Modelo do protótipo conferido. Remoção e preservação documental exigem validação na candidata antes de aplicar. |
| Componentes e temas | Seletores, botões, menus e cabeçalho existentes por instâncias. Nova célula ilustrativa local 605:3. Mestres anteriores preservados. |

A matriz geral do projeto não foi promovida integralmente: este recorte não resolve todas as entradas de tabela/numeração. Validação do aplicativo, acessibilidade e ida/volta documental seguem pendentes.

IDs e evidências: figma-ids.json. Capturas e fontes de composição em /Users/cristianscopel/Documents/Codex/Protótipos de numeração e tabela 2026-10-26/.


## Verificação de entrega

### Lacunas de cobertura confirmadas após avaliação humana

O usuário apontou que o conceito de numeração permanece incompleto, especialmente nas opções especiais da fonte. Conferência de 26/10/2026 entre o frame 605:9 e os fontes atuais da instância de testes: o protótipo representa apenas o recorte básico e não deve substituir a interface completa existente.

| Recorte ausente ou parcial no protótipo | Existente nos fontes atuais de testes |
| --- | --- |
| Itálico e sublinhado do marcador | MarkerFontBasic.jsx, junto de família, tamanho, negrito e cor. |
| Fonte avançada do marcador | FontPanel.jsx em contexto marker: Formatação, Escritas e Recursos; tachado simples, caixa/versaletes, posição normal/sobrescrito/subscrito, realce, fundo e idioma. Tachado duplo importado é preservado, sem nova autoria no contexto do marcador. |
| Recursos específicos da face | Ligaturas, ajuste entre pares, numerais, frações, alternativas de glifos e outros recursos latinos oferecidos pela fonte; catálogo filtrado pelas regras vigentes de brazil-authoring.js. Não oferecer indiscriminadamente tags ocultas/preservadas. |
| Composição e símbolo do marcador | NumberingPatternFields.jsx oferece texto editável e inserção de números de níveis anteriores. Não foi encontrado seletor de símbolos dentro de ListEditor; texto Unicode e recurso OpenType são decisões distintas. |
| Configuração completa da lista | ListEditor.jsx inclui reinício, sequência, alinhamento, posições, separador, tabulação e parágrafo contextual do nível; brazil-authoring.js oferece 22 formatos, frente a quatro exemplos no protótipo. |

Estado: lacunas confirmadas por inspeção dos fontes e captura atual do Figma; não houve nova verificação de execução do aplicativo nem alteração do desenho nesta conferência. Próxima revisão visual deve preservar essas capacidades e completar o acesso às opções avançadas, mantendo o dono por nível. A escolha de um caractere/símbolo pede confirmação do ponto de entrada nativo antes de especificar um seletor novo.

Percursos reais na apresentação: numeração com cor própria e tamanhos dos dois textos preservados; nível independente; tamanho e negrito próprios; Aplicar/Cancelar/reabrir; troca de tema. Tabela com mudança do padrão sem apagar exceções, seleção pela prévia, restauração do cabeçalho, Cancelar/reabrir, tema escuro, rolagem e canto inferior direito. Grade final de 104 × 42 px. O player apresentou limite de pilha na atualização integral; corrigido com quadros auxiliares em etapas de 120 ações, fora das telas do produto. Capturas anteriores à correção foram substituídas pelos registros finais.

## Complementação posterior · em validação

A revisão seguinte ampliou o desenho para 116 campos por nível: fonte básica e avançada, 38 recursos latinos condicionados à face, 22 formatos, sequência, posição e parágrafo contextual (recuos, espaçamento, fluxo, tabulações, bordas e fundo). A organização usa Lista e fonte / Sequência e posição / Parágrafo do nível. Escritas e Recursos ficam na fonte avançada; não foi criada uma galeria de símbolos ausente no ListEditor atual.

Foram gravados 21 painéis por tema, reunidos no componente 646:2827, e a prévia reutilizável 641:1295. As telas 605:9 e 605:760 permanecem como pontos de entrada. Foram confirmadas 995 conexões de controles no claro e 994 no escuro, incluindo menus, navegação e Aplicar/Cancelar. O modelo passou por 12 verificações de face, disponibilidade, preservação por nível, tabulação e unidades.

**A entrega ainda está em validação.** A escala de opacidade foi corrigida e confirmada nos 18 quadros de sincronização (1.926 ajustes), com controles de Recursos legíveis nos dois temas. A escala inicial dessas variáveis no editor Figma permanece por conferir. Os botões de nível ainda aparecem todos preenchidos. Também restam alinhamentos dos seletores compactos (categoria, consulta da escrita e criação de lista) e a correção de Restaurar esta borda para remover somente o lado selecionado. O código desses ajustes foi preservado; as últimas chamadas de edição expiraram, sem confirmação de gravação. Não considerar o protótipo completo aprovado para implementação.

O player passou por 14 percursos: abertura, itálico próprio, fonte avançada e recursos nos dois temas, seleção de ligatura e de glifo alternativo, Aplicar, Cancelar/reabrir preservando o último aplicado, parágrafo contextual, tabulações, borda na prévia, dependências do primeiro nível, independência do segundo e retorno ao primeiro com suas edições. A correção final de seleção/menu/restauração ainda precisa ser gravada e conferida. O desenho e as reações salvas não comprovam renderização nativa ou persistência em DOCX.

Os controles usam exemplos finitos de valores. Texto/Unicode são demonstrados por padrões selecionáveis, sem digitação livre no player. O catálogo OpenType foi conferido em tabelas locais de Source Serif 4, Minion 3 e Arial (quatro faces). A prévia Figma usa fontes substitutas quando necessário e amostras OpenType ilustrativas.

Registro recuperável: `figma-complementacao-ids.json`. Código, configuração, perfis e modelo corrigido: `/Users/cristianscopel/Documents/Codex/Protótipos de numeração e tabela 2026-10-26/`. Somente Figma e documentação; aplicativo e produção não foram alterados nesta complementação.


## Retomada de 27/10 · revisão em andamento

A direção atual mantém as abas principais acima das três subabas de Numeração. As faixas `726:31300` e `726:31329` usam o padrão existente e as subabas são `646:2466` e `647:2489`. A captura do player claro confirmou a disposição, mas as abas principais ainda não têm conexões válidas nesta página e não constituem uma navegação funcional pronta. O aumento do quadro para 752 px deixou parte do rodapé fora da janela de 1280 × 720; falta resolver e verificar a adaptação.

O cabeçalho recebe o seletor de estilos, em lugar de uma troca local de tema. Os seletores são `605:23`, `726:31285`, `726:31290` e `726:31295`. A lista e a navegação entre estilos, inclusive a preservação dos rascunhos, ainda estão pendentes. O programa controla o tema.

Nos dois temas foram criados os indicadores `726:1553` e `726:1572`, deslocados os menus compactos e alteradas as ações de restauração de borda para condicionar ao nível e ao lado. No player claro foi possível selecionar o nível 2 com destaque único e abrir Sequência e posição e o menu Criar lista alinhado. A restauração de borda, o tema escuro e os demais percursos ainda requerem execução e conferência. Essas alterações não representam aprovação final nem liberação para implementação.

## Separação para recuperar o acesso · 27/10/2026

Arquivo de trabalho: [ONLYOFFICE — Numeração · trabalho](https://www.figma.com/design/nN4rn1IfcuDneUfxdqdUQ0). Página atual `15:406`; pranchas [Claro](https://www.figma.com/design/nN4rn1IfcuDneUfxdqdUQ0?node-id=18-4672) (`18:4672`) e [Escuro](https://www.figma.com/design/nN4rn1IfcuDneUfxdqdUQ0?node-id=18-6012) (`18:6012`), ambas atualmente com 1040 × 704 px. O arquivo original permanece preservado e recebeu uma versão nomeada antes da organização.

**A tela ainda não está liberada para implementação.** A primeira transferência de dois frames isolados não trouxe os quadros auxiliares externos. Foi substituída por uma transferência conjunta dos 166 objetos da página original, incluindo 136 quadros auxiliares e o conjunto de 42 painéis. A abertura pela entrada e a seleção única do nível 2 funcionaram no player. Os destinos amostrados de Cancelar, Aplicar e OK apontam para os auxiliares transferidos. Uma varredura ampla de todas as reações expirou; isso não demonstra validação integral dos percursos.

A medição da cópia isolada clara encontrou 1.369 descendentes, 39 componentes de origem e cerca de 37,5 MB de dados de reações. Um ensaio sem gravação identificou sequências idênticas em 120 reações e estimou eliminar 25,8 MB de repetição. A gravação dessa transformação foi rejeitada pela revisão automática de aprovação por ser uma mudança funcional ampla; nenhum fluxo compartilhado ou variável de roteamento foi criado. A proposta foi descartada em favor da separação integral, que recuperou o acesso sem reescrever essas reações.

Após salvar a versão **Transferência integral preservada · 27/10/2026**, foram removidas apenas a página de referência criada nesta tarefa e suas duas cópias isoladas (`4:3546` e `9:233`). O arquivo de trabalho ficou com uma única página, com os 166 objetos preservados. A consulta mínima pelo MCP respondeu em 20,6 segundos; o protótipo foi aberto no navegador interno pela [entrada transferida](https://www.figma.com/proto/nN4rn1IfcuDneUfxdqdUQ0?node-id=18-7353&starting-point-node-id=18%3A7353&scaling=min-zoom&content-scaling=fixed&hide-ui=1).

Harness, ensaio e evidências: `/Users/cristianscopel/Documents/Codex/Figma-otimizacao-2026-10-27/`. A conclusão da tela e a criação da conversa de aplicação continuam pendentes; não usar este registro como aprovação de implementação.

Conferência no player de 1280 × 720: a subaba Sequência e posição abriu; a aba principal Geral não alterou o conteúdo; parte do rodapé permanece fora da janela. A comparação das capturas da transferência integral encontrou pixels idênticos no tema escuro e uma diferença de 526 pixels na legenda da fonte do claro (região x440–562, y246–257), ainda em investigação. Esses resultados não homologam os demais percursos.

Contrato atual do aplicativo, conferido em `extensions/style-editor/ui/src/App.jsx`: o tipo de estilo Numeração admite Geral e Numeração; Fonte, Parágrafo, Tabulações, Bordas e fundo e Idioma pertencem ao estilo de parágrafo ou aos controles contextuais de cada nível. A direção visual já registrada mantém as sete abas principais. A finalização precisa explicitar esse alcance sem confundir propriedades do estilo com propriedades do nível; não foi feita alteração de código para resolver essa diferença nesta etapa.


## Finalização visual na cópia acessível · 27/10/2026

As duas pranchas de Numeração foram ajustadas para 1040 × 704 px. No player de 1280 × 720, o rodapé fica inteiro, preservando controles de 32 px. A navegação mantém sete abas em posições fixas: Geral e Numeração funcionam; as cinco abas contextuais aparecem indisponíveis. As propriedades do marcador e do parágrafo continuam nos três grupos de Numeração. O painel Geral reutiliza as instâncias existentes de campo, seletor, caixa de seleção e número; sua composição é visual, sem simular edição livre ou persistência dos metadados.

Geral: `37:1638` (claro) e `37:1720` (escuro). Menus de estilo: `37:1701` e `37:1783`. O subtítulo de Geral é contextual. A conferência corrigiu recortes nos campos e deslocamento de abas causado pela ocultação de instâncias no auto layout.

Percursos conferidos no navegador interno: Geral e retorno à Numeração; nível 2 com destaque único; acesso à fonte avançada; categoria Numerais com seis controles e paginação; menu compacto ancorado ao seletor; aviso de alterações pendentes ao abrir a lista de estilos; restauração da borda superior mantendo a inferior com traço Contínuo. Geral e o enquadramento foram vistos também no tema escuro. Isso não equivale à validação de todos os valores e percursos. A Tabela clara, fora do escopo da finalização, foi comparada com a origem e tem pixels RGBA idênticos.

**Permanece pendente a troca funcional entre estilos.** O menu abre, fecha por clique fora e protege o rascunho com aviso, mas Lista de títulos está indisponível. A proposta de preservar os 1.260 campos por estilo através de 26 quadros auxiliares foi rejeitada pela revisão automática de aprovação por ampliar o fluxo funcional; não foi aplicada. Foi solicitada autorização específica ao usuário. A coleção de preparação contém 2.520 entradas, ainda sem ligação funcional. Essa proposta é distinta da deduplicação de 120 reações, já descartada.

Os registros anteriores descrevem etapas históricas. O enquadramento e Geral já foram corrigidos; a troca de estilos, a diferença de 526 pixels na legenda clara da transferência inicial e a conferência final seguem abertas. A nova conversa de implementação só deve ser criada depois da conclusão da tela, conforme pedido do usuário. Nenhum código de execução do aplicativo foi alterado.


### Legenda clara restaurada

A diferença de 526 pixels foi isolada: a forma e a transparência eram idênticas, mas a origem renderizava `#666` e a cópia `#333`. A leitura do preenchimento no editor Arc confirmou a origem como `ui-text` com valor `#666`; os metadados MCP devolviam `#333` para os dois arquivos. As oito legendas claras da cópia foram religadas ao token já existente `ui-text-muted` (`#666`), sem alterar a biblioteca, as fontes ou o tema escuro. A captura isolada e a região composta ficaram idênticas à origem em RGBA. Evidência: `legenda-corrigida.json`. O harness agora verifica o restante da transferência histórica e essa restauração separadamente da geometria posteriormente ajustada por autorização. A troca funcional entre estilos e a conversa de implementação continuam pendentes.


## Otimização das interações autorizada posteriormente · 27/10/2026

O usuário autorizou expressamente a substituição das 120 reações repetidas por fluxos compartilhados, com validação no player e preservação da aparência e do arquivo original. A transformação foi aplicada somente à prancha clara da cópia de trabalho. A nova leitura dos dados persistidos reconstruiu as 120 sequências e não encontrou divergências em relação às assinaturas anteriores. A captura RGBA da prancha clara ficou idêntica à anterior à otimização.

O recorte das reações passou de 27.854.363 para 1.137.981 caracteres serializados, redução de aproximadamente 96%. Isso mede os dados dessas reações, não o tamanho físico total do arquivo. Foram criados 68 quadros técnicos fora da interface: oito quadros para cinco prefixos compartilhados, 31 continuações e 29 decisões binárias. O total atual da página é 234 objetos; os 166 objetos da transferência permanecem. A criação de quadros pequenos substitui repetição de grandes listas de ações.

O ensaio isolado comprovou duas limitações desta API: condições não podem ser aninhadas como ações dentro de condições, e uma ação condicional persiste somente dois blocos, IF e ELSE. O roteamento foi ajustado a decisões binárias com ELSE explícito; o harness exercitou 151 rotas, incluindo o cenário de 106 alternativas. Tentativas anteriores foram revertidas. A versão recuperável **Antes dos fluxos compartilhados · 27/10/2026** foi confirmada no histórico antes da transformação.

Evidências em `Figma-otimizacao-2026-10-27`: `otimizacao-aplicada-v3.json`, `otimizacao-verificada.json`, `preservacao-pos-otimizacao.json` e `harness-roteamento-result.json`. A validação no player está em andamento. A autorização para essa otimização é distinta da ligação funcional da troca entre Lista editorial e Lista de títulos, que permanece pendente; a nova conversa de implementação ainda não foi criada.


## Entrega vigente de Numeração · 27/10/2026

A tela está concluída no arquivo `nN4rn1IfcuDneUfxdqdUQ0`, página `15:406`, pranchas `18:4672` e `18:6012`, em 1040 × 704 px. Foram reutilizadas as instâncias existentes do design system. As sete abas principais mantêm posição fixa: Geral e Numeração ativas; cinco contextuais indisponíveis para esse tipo de estilo. Os três grupos de Numeração e os controles por nível permanecem acessíveis. Geral contém a composição existente de identificação, galeria e prioridade; a edição livre desses metadados não é simulada no player.

O seletor troca entre os exemplos Lista editorial e Lista de títulos, com 1.260 campos independentes por estilo. Salvar/carregar usa 26 quadros e 5.040 cópias de campo, conferidos em leitura nova. O rascunho precisa ser aplicado ou cancelado antes da troca. A seleção de nível e da aba principal é contexto de navegação, sem alterar a propriedade dos valores por estilo e por nível. Cabeçalhos e nome de Geral acompanham o estilo ativo nos dois temas.

No player: Lista editorial manteve itálico no nível 1 e sublinhado no nível 2 ao ir para Lista de títulos e voltar. Lista de títulos manteve romanos, início 3 e cor azul, inclusive após mudança para o escuro. Foram conferidos aviso de rascunho, Geral, Aplicar/Cancelar após o último aplicado, OK, fonte avançada, restauração de recursos e cinco grupos de fluxos otimizados. A restauração da borda superior preservou a inferior. Isso não equivale a 120 cliques individuais: as 120 sequências foram reconstruídas e comparadas estruturalmente, e a mecânica foi exercitada no player.

O teste de reinício detectou que a cadeia antiga não limpava os caches novos. O botão `18:7364` agora usa uma ação URL nativa para reiniciar a entrada deste mesmo protótipo com `openInNewTab=false`. O reinício dos dois estilos e da navegação foi observado na mesma aba. Os 26 quadros antigos, vazios e sem referências externas, foram removidos após auditoria de 12.762 nós e 210.628 ações; a versão recuperável **Fluxos compartilhados validados · 27/10/2026** foi confirmada antes da alteração. Esse reinício é recurso da demonstração e não deve virar recarga de navegador no aplicativo.

O arquivo final tem uma página e 234 objetos: 140 objetos da transferência inicial retidos e 94 quadros técnicos novos, que substituem repetição de dados e viabilizam os dois estilos. O arquivo original permanece intacto. A comparação RGBA final confirmou a mesma aparência da tela anterior à finalização funcional.

Harness e evidências finais: `/Users/cristianscopel/Documents/Codex/Figma-otimizacao-2026-10-27/`. Entradas principais: `harness.json`, `harness.py`, `otimizacao-verificada.json`, `troca-estilos-verificada.json`, `validacao-player-final.json`, `verificacao-final-mcp.json`, `preservacao-visual-final.json` e `numeracao-final-claro.png`. O harness lê as evidências salvas; as leituras MCP e a interação no player foram executadas nesta conversa.

### Contrato para a aplicação

Aplicar somente Numeração na instância completa `/Users/cristianscopel/Developer/Aplicativos/ONLYOFFICE-testes/app`, respeitando `onlyoffice-nativo-e-leve`, `karpathy-guidelines` e as mudanças concorrentes. Usar o motor para documento, seleção, histórico e estilos; os caches, quadros técnicos, nomes de estilos fictícios e valores finitos são mecanismos do protótipo, não arquitetura nem limites de produto. Preservar recursos avançados e importados, as condições por família/face, herança independente, nove níveis, formatos e parágrafo contextual. Não ampliar esta etapa para Tabela.

Conferir a candidata no fluxo integrado, incluindo valores próprios/herdados por propriedade e nível, troca de estilos com rascunho, Aplicar/OK/Cancelar, temas, altura útil real da janela, teclado/foco e acessibilidade. Se a alteração alcançar propriedades documentais, verificar também desfazer/refazer e exportar/reabrir DOCX. Persistência, digitação livre, fidelidade tipográfica nativa e acessibilidade do produto não são comprovadas pelo Figma e precisam dessa validação na candidata. A promoção para produção depende de aprovação explícita da candidata verificada, conforme a skill nativa.


### Conversa de aplicação criada

Após a conclusão e a conferência do design, foi criada a conversa `01a17de0-273f-7773-a705-023cd6014256`, no projeto Aplicativos e ambiente local. O início do primeiro turno foi confirmado; a tarefa reconheceu as skills nativas, a preservação da sessão do usuário no Arc e da instalação principal. A aplicação pertence à candidata única de testes, e não foi declarada concluída nesta entrega de Figma. Prompt e confirmação: `handoff-thread.json` no diretório do harness.

### Proposta de abas laterais · 28/10/2026 · pendente de aprovação

Foi criada e conferida visualmente uma cópia isolada do estado básico claro, `107:1579`, no mesmo arquivo de trabalho. Os componentes exclusivos dessa proposta são `107:2849` (abas laterais) e `107:3057` (prévia menor). A proposta usa navegação lateral de 140 px, conteúdo central de 524 px e prévia de 252 px. Ela é uma demonstração visual estática; os valores exibidos são exemplos e não alteram propriedades dos documentos. Captura: `/Users/cristianscopel/Documents/Codex/numeracao-lateral-proposta-20261028.png`.

A revisão automática de aprovação recusou a alteração em lote dos 42 painéis originais, nos dois temas, incluindo a remoção dos controles visuais de herança, por exigir confirmação explícita desse alcance. Os painéis e componentes originais não receberam essa transformação. A confirmação foi solicitada ao usuário. O script `abas-laterais-20261028.js` é uma proposta de autoria ainda não aplicada nem validada; não é uma migração pronta para execução. A aplicação de Numeração na instância de testes continua pendente da aprovação, da conclusão do design completo e de sua conferência funcional.

Fonte e Parágrafo foram tratados separadamente na nova conversa `01a1842a-244e-7f63-981c-403bef281c12`: implementados na candidata única, revisão `c10e1f46a25220c6`, com 632 testes aprovados. As evidências em `validation/font-paragraph-revision-20261028/` foram conferidas nesta conversa; os oito arquivos registrados coincidem com seus hashes. Isso não representa aplicação do novo conceito de Numeração nem promoção para produção.

## Consolidação vigente · 29/10/2026

[Entrada do editor](https://www.figma.com/proto/qVq7OzPrIS97ITDx0TVAfg/ONLYOFFICE?node-id=59-425&starting-point-node-id=59%3A425&scaling=min-zoom&content-scaling=fixed&hide-ui=1). Numeração: `903:12915` / `903:14285`; Tabela: `605:383` / `605:1096`; conjunto de 42 painéis: `903:15870`. Todos pertencem à página `47:2` do arquivo principal. Tabela é acessível pela seleção de estilo, sem lançador ou mudança de arquivo.

Lista e fonte, Sequência e posição e Parágrafo do nível usam a navegação lateral compartilhada. No contexto de Sequência, as opções internas Sequência e Posição e tabulação ficam horizontalmente no topo do conteúdo, eliminando a segunda navegação na lateral. Conferidos os dois temas, paginação e menus. Recursos avançados e herança próprios de Numeração foram mantidos.

A conferência final passou por Aplicar, troca de estilos, Cancelar com restauração do aplicado, OK, reabertura e tema; Tabela passou por padrão e exceções de área. Os 42 painéis foram conferidos estruturalmente. Ver [registro completo](../prototipo/consolidacao-editor-20261029.md), [auditoria](../prototipo/editor-unico-auditoria-20261029.json) e `editorConsolidation20261029` no manifesto. Valores finitos, caches e etapas internas não são arquitetura do aplicativo nem limites do produto. As autorias JS desta pasta registram etapas de migração; não reexecutar sem confrontar o estado vigente.

A correção posterior da navegação ativou as cinco abas de saída e fez as 12 entradas abrirem diretamente a Numeração, nos dois temas. A atualização derivada ocorre em blocos curtos na própria janela; não há quadros vazios no percurso de entrada. Rascunho do nível 2 preservado ao navegar e mudar o tema; Cancelar e reabrir conferidos. Ver as evidências `editor-unico-numeracao-*` em `../prototipo/`.

A troca entre as três divisões e a navegação interna de Sequência e Parágrafo do nível agora ocorre localmente. As condições de salvamento foram mantidas, com equivalência entre temas e auditoria de 88 controles sem destinos de navegação. Percursos representativos nos dois temas e rascunho do nível 2 conferidos.

## Prévia dinâmica por nível — 30/10/2026

Atualizados os quadros Claro 903:12915 e Escuro 903:14285 e o componente compartilhado ONLYOFFICE / Prévia de estilo (conjunto 1092:8267, variantes 1083:6111 e 1092:8268). A propriedade Exibir numeração habilita nove linhas independentes; nas duas instâncias de Numeração o Conteúdo está vazio para retirar a amostra fixa. As outras doze abas conservam seu conteúdo e mantêm essa propriedade desligada.

Cada linha liga o número ao formato, início e composição do respectivo nível, e o nome ao vínculo real d/<nível>/style. Número e nome do estilo têm família, tamanho, negrito/itálico e cor independentes. Fonte própria do marcador afeta somente o número; valores herdados acompanham o estilo vinculado. O seletor simplificado de formato foi corrigido nos dois temas para usar os códigos já existentes: Decimal=0, Letras minúsculas=2, Romanos maiúsculos=5 e Marcador=6. O controle atual de início oferece 1, 2 e 3. As escolhas de formato, início e composição conservam suas ações e acionam a sincronização existente antes de retornar à mesma aba/tema; Formato ganhou esse acionamento, que estava ausente, para atualizar a folha imediatamente. As sete composições disponíveis são preservadas; composições com dois ou três níveis usam os contadores configurados dos níveis anteriores, sem prefixos fictícios fixos.

A coleção Protótipo · Prévia dinâmica da numeração, 1120:6278, contém os dados derivados de visualização e os perfis de estilo do protótipo. Corpo do texto usa a formatação atual. Título 1 e Título 2 partem dos defaults nativos em validation/sources/sdkjs/word/Editor/Styles/default-styles.js: 20 pt e 16 pt, cor #0F4761. Quando o estilo correspondente está em edição, seu perfil acompanha família, tamanho, negrito/itálico e cor atuais. O Figma desta sessão disponibiliza Inter e Source Serif 4: Arial e Minion 3 mantêm as substituições Inter e Source Serif 4, respectivamente. Não se afirma reprodução do motor, OpenType, decoração ou métricas documentais completas.

A abertura de Formato foi reconectada ao menu atual (variável 605:73), em vez do menu antigo ausente (646:2532), nos controles 903:12949 e 1093:10024. Os dez popups retidos de cada tema passaram à frente dos controles; posições e tamanhos foram preservados. A atualização derivada ocorre na própria janela após as ações existentes de sincronização, em blocos de até 120 ações. As escolhas usam condições independentes: múltiplos conditionalBlocks não conservam semântica de else-if neste caminho do MCP. Fontes do número e do estilo usam variáveis separadas; o diálogo Fonte da numeração não foi alterado.

Verificação: 14 cenários por simulação das ações gravadas, todos aprovados, incluindo os quatro formatos nos nove níveis em ambos os temas, hierarquia com letras/romanos, tamanho/família/cor/negrito exclusivos do número e mudança da formatação do estilo vinculado. Conferidos estruturalmente os 14 quadros principais: janela 1040 × 704, prévia 352 × 492, conteúdo de numeração habilitado somente nas duas abas de Numeração. Folha 328 × 440 branca, de cantos quadrados; margens de 24 px e rolagem interna para conteúdo que ultrapasse a área útil. Nenhuma altura de janela foi alterada. A navegação interativa confirmou mudança do nome e da aparência no player; a captura atual está em ../prototipo/numeracao-previa-dinamica-escuro-20261030.png.

Esta entrega altera o Figma e sua especificação, sem implementação no aplicativo. Integração futura deve vincular IDs reais de estilos e suas propriedades efetivas, conservar herança, aplicar/cancelar e persistência, e renderizar a amostra pelo motor do editor. As amostras e painéis antigos citados nas seções anteriores são históricos.

## Linha Lista e estados de Numeração — 30/10/2026

A versão vigente usa Lista → Nenhuma / Simples / Hierárquica abaixo de Configurações do Nível. Os estados mudam na mesma janela e reaproveitam a janela, as abas, o rodapé, os controles e a prévia compartilhados. Simples mantém um nível e exemplifica três itens; Hierárquica compõe os nove níveis. As composições padrão agora vão até o nono nível. A janela continua 1040×704 e a folha continua branca.

O seletor compartilhado é 1166:2743, com instâncias nos quadros 903:12915 e 903:14285. [Contrato, IDs, capturas e limitações](../prototipo/numeracao-lista-select-20261030.md). Conferidos os três estados, nível 2 mantendo o escuro, Cancelar, o layout claro e Aplicar sem lista. Fonte do número continua independente; não houve alteração no diálogo Fonte da numeração nem no aplicativo.
