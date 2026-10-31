# Menu de parágrafo — design no Figma

23/10/2026 · ONLYOFFICE 10.0.0-169 · **design, sem implementação**.

**Situação atual:** menu montado no arquivo existente pelo navegador interno, sem usar o MCP do Figma nem executar o script de composição. Os dois frames contêm textos, formas e instâncias editáveis da biblioteca local. O bloqueio anterior de cota foi contornado usando a interface normal do editor; nenhum plano ou permissão foi alterado.

- [Parágrafo · Claro](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=16-345), frame `16:345`.
- [Parágrafo · Escuro](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=16-726), frame `16:726`.
- Página `02 · Exemplos e herança`, ID `3:112`; ambos os diálogos têm **1040 × 704 px**.
- Capturas reais do editor: [claro](figma-claro.png) e [escuro](figma-escuro.png).
- [Matriz funcional de 26 entradas](matriz.json), confrontada com produção e testes.

Cada tema usa **30 instâncias**: seis campos numéricos, quatro seletores, seis interruptores, sete abas, três botões de ação e quatro botões de ícone (com ícones aninhados). A composição adiciona formas e frames para seções, separadores e prévia; a seleção pertence à variante do botão. As seis famílias foram conferidas por seleção no editor ao aplicar as variantes escuras (4 + 3 + 7 + 6 + 4 + 6); não houve comando de destacar instância. Os componentes inseridos foram duplicados mantendo seus vínculos locais. As unidades da entrelinha foram revistas: múltiplos usa **×**, não pt. Os controles numéricos mantêm o componente aprovado de 96 × 32 px.

**Revisão da skill durante a tarefa:** removidas da interface a explicação da regra própria, a legenda redundante da prévia e a nota sobre a futura implementação da prévia. A remoção já feita pelo usuário foi preservada. Justificativas de design, API, persistência e orientação complementar pertencem a esta especificação; ajuda breve futura deve usar tooltip acessível por foco e ponteiro. Rótulos, valores, resumo e estado do rascunho permanecem visíveis.

As imagens `proposta.png`/`proposta.svg` e `compor-no-figma.js` são **rascunhos anteriores arquivados**. O script não foi executado; esses arquivos não representam a revisão atual e não devem substituir os frames ou as capturas reais acima.

Não houve alteração de código do aplicativo, dependências, bundles, motor, serviços ou produção.

## Base conferida

O [estudo](../../plano-estilos.md) é o ponto de partida, não uma fotografia atual da produção. As cinco fontes relevantes de produção e testes têm SHA-256 iguais; hashes completos na matriz. Produção: `/Users/cristianscopel/Developer/Aplicativos/ONLYOFFICE`. Testes: `/Users/cristianscopel/Developer/Aplicativos/ONLYOFFICE-testes/app`.

| Evidência atual | Recorte |
| --- | --- |
| `extensions/style-editor/ui/src/App.jsx:232` | Conteúdo da aba Parágrafo; alinhar/recuos, espaços, fluxo e estrutura |
| `extensions/style-editor/plugin/commands.js:11` | Leitura dos valores de parágrafo |
| `extensions/style-editor/plugin/commands.js:35` | Origens detalhadas atuais limitadas aos campos de caractere |
| `extensions/style-editor/plugin/commands.js:144` | Lista permitida de setters e limites da integração |
| `extensions/style-editor/plugin/commands.js:282` | Validação da entrelinha |
| `extensions/style-editor/plugin/commands.js:289` | Regra própria de recuo contextual |
| `extensions/contextual-indent/engine.js:7` | Persistência versionada e projeção de recuo |
| `docs/integracao-arquivos.md:568` em produção | Registro da promoção da candidata; evidência histórica, não novo teste nesta etapa |
| `validation/sources/sdkjs/word/apiBuilder.js` | Contratos locais da versão arquivada; linhas indicadas abaixo |

A análise é estática. Não reabrimos um documento nem iniciamos o editor. Os testes registrados na promoção não foram executados novamente. A prévia de texto no desenho é ilustrativa, sem paginação calculada pelo motor.

## Composição proposta

Diálogo de referência **1040 × 704**, preservando as sete abas atuais. Cabeçalho, identidade do estilo, abas e ações fixos; corpo com rolagem própria. Área esquerda de 720 px em duas colunas de 328 px e intervalo de 16 px; prévia lateral de 320 px. Insets de 24 px no corpo, 12 px nos grupos. Campos com altura 32 px; linhas de aproximadamente 40 px; divisões funcionais sem cartões grandes para propriedades isoladas. Estrutura permanece compacta numa linha.

1. **Alinhamento e recuos:** quatro alinhamentos, recuos esquerdo/direito/primeira linha e suspensão pelo valor negativo; a orientação complementar fica no tooltip previsto na especificação.
2. **Espaçamento:** Antes e Depois, cada um com modo Manual/Automático e medida; regra e medida de entrelinha; espaçamento contextual.
3. **Quebras e fluxo:** manter com o próximo, manter linhas juntas, viúvas/órfãs, quebra antes.
4. **Estrutura:** nível estrutural; leitura de corpo e origem sem prometer reset não integrado.
5. **Parágrafo seguinte:** extensão própria de supressão do recuo no próximo parágrafo, com o alcance expresso no próprio rótulo, sem descrição repetida abaixo do controle.

A composição em duas colunas é uma proposta para revisão, não uma decisão já aprovada pelo usuário. Em largura insuficiente, os grupos viram uma coluna na ordem acima, a prévia passa para baixo e o corpo rola verticalmente; cabeçalho/ações não sobrepõem campos ou erro. As abas preservam sua navegação horizontal existente. Conferir desenho de 760 × 640 no Figma na continuação, além do tamanho principal.

**Reaproveitamento:** Campo numérico (`5:137`), Seletor (`5:226`), Interruptor (`7:64`), Aba (`7:77`), Botão (`5:87`) e ícones de alinhamento (`5:22`), por instâncias. Cores semânticas e estilos de texto vêm do [manifesto](../figma-assets-v1.json). O stepper segue a decisão aprovada: **96 × 32**, número alinhado à direita, intervalos de 4 px para unidade e incrementos, coluna de incrementos de 20 px até a borda direita. Largura do seletor depende do conteúdo; não impor 96 px aos seletores.

A família Propriedade oferece linguagem visual para origem, mas sua variante de caractere não comprova reset de parágrafo. Os desenhos futuros de origem precisarão de variante apropriada. Não criar controle ativo de herança enquanto esse contrato estiver incompleto.

## Cobertura do estudo, conferida agora

As 23 entradas de “Parágrafo e fluxo” e três da extensão própria estão abaixo. Algumas entradas são subpropriedades ou requisitos automáticos, não controles extras.

| ID | Propriedade | Estado conferido | Grupo e decisão |
| --- | --- | --- | --- |
| 07-001 | Alinhamento horizontal | existente | Alinhamento e recuos: Quatro botões exclusivos com ícones e nomes acessíveis; direção não altera alinhamento. |
| 07-002 | Recuo à esquerda | parcial | Alinhamento e recuos: Stepper 96 × 32; pt; propor intervalo −1584 a 1584, após verificar layout e roundtrip; atual UI −100 a 1584. |
| 07-003 | Recuo à direita | parcial | Alinhamento e recuos: Mesmo contrato do recuo esquerdo, com valor próprio independente. |
| 07-004 | Recuo da primeira linha | existente | Alinhamento e recuos: Valor assinado: positivo recua, negativo suspende, zero alinha; não criar segunda propriedade de suspensão. |
| 07-005 | Espaço antes em pontos | parcial | Espaçamento: Linha Antes: seletor Manual/Automático e medida em pt; Herdar somente após completar contrato. |
| 07-006 | Espaço depois em pontos | parcial | Espaçamento: Linha Depois: mesma composição; preservar valor manual ao alternar o rascunho. |
| 07-007 | Espaço antes automático | ausente no painel; escrita pública | Espaçamento: Automático no seletor Antes. Campo numérico indisponível com valor visual —; não exibir zero. Leitura do flag ainda precisa de integração. |
| 07-008 | Espaço depois automático | ausente no painel; escrita pública | Espaçamento: Automático no seletor Depois. Não confundir com não espaçar mesmo estilo. |
| 07-009 | Regra de entrelinha | existente | Espaçamento: Seletor Múltiplos / Exatamente / Pelo menos; regra e valor formam uma unidade de edição. |
| 07-010 | Valor da entrelinha | existente | Espaçamento: Múltiplos: 0,05–132, passo 0,05, unidade ×. Exatamente/Pelo menos: 0,05–1584 pt, passo 0,5. Valor convertido sem tratar a troca de unidade como edição implícita. |
| 07-011 | Não espaçar parágrafos do mesmo estilo | existente | Espaçamento: Interruptor Não espaçar parágrafos do mesmo estilo; ajuda descreve só espaçamento contextual. |
| 07-012 | Manter linhas juntas | existente | Quebras e fluxo: Interruptor Manter linhas juntas. |
| 07-013 | Manter com o próximo | existente | Quebras e fluxo: Interruptor Manter com o próximo; afeta paginação, não estilo seguinte. |
| 07-014 | Controle de viúvas e órfãs | existente | Quebras e fluxo: Interruptor Controlar viúvas e órfãs; não oferecer quantidade livre de linhas. |
| 07-015 | Quebra de página antes | existente | Quebras e fluxo: Interruptor Quebra de página antes; não inserir quebra manual no conteúdo. |
| 07-016 | Nível estrutural | parcial | Estrutura: Nível 1–9; mostrar origem. Usar valor da base é remoção da definição, não Corpo do texto explícito. Corpo explícito fica pendente de contrato. |
| 07-017 | Direção do parágrafo | investigação; integração interna | Avançado / reservado: Projetar futuro seletor Direção: Esquerda para direita / Direita para esquerda. Não ativar sem leitura, escrita, herança e persistência de estilo validadas. |
| 07-018 | Alinhamento distribuído | investigação; não ofertar ativo | Alinhamento / reservado: Nenhum quinto botão no menu principal; codec isolado não prova suporte de edição e renderização. |
| 07-019 | Suprimir números de linha | investigação; integração interna | Quebras e fluxo / reservado: Futuro interruptor Suprimir números de linha; contexto depende de numeração do documento. Não confundir com lista. |
| 07-020 | Espaço antes em linhas | escopo não demonstrado | Fora da proposta ativa: Não criar outra unidade Antes em linhas até provar contrato no estilo DOCX. |
| 07-021 | Espaço depois em linhas | escopo não demonstrado | Fora da proposta ativa: Mesmo critério; não equivale ao valor da entrelinha. |
| 07-022 | Espaço antes percentual | ramo de desenho; não demonstrado em DOCX | Fora da proposta ativa: Não oferecer percentual de espaço antes em estilo de parágrafo DOCX. |
| 07-023 | Espaço depois percentual | ramo de desenho; não demonstrado em DOCX | Fora da proposta ativa: Não oferecer percentual de espaço depois em estilo de parágrafo DOCX. |
| 08-001 | Próximo parágrafo sem recuo na primeira linha | existente; extensão própria | Parágrafo seguinte: Interruptor Próximo parágrafo sem recuo na primeira linha; mostrar em duas linhas, sem abreviar seu alcance. |
| 08-002 | Persistência da regra contextual | existente; automático | Requisito de persistência: Sem controle adicional. Preservar propriedade personalizada versionada ScopelNoIndentAfterStyles; outros editores podem ignorá-la. |
| 08-003 | Conservação do recuo original | existente; automático | Requisito de preservação: Sem controle adicional. A regra projeta FirstLine=0 no próximo; não apagar recuo definido originalmente. |

## Contratos e unidades

| Campo | Leitura / escrita existente | Valores e limites para o desenho | Herança / remoção |
| --- | --- | --- | --- |
| Alinhamento | `GetJc` / `SetJc`, SDK:18580 | `left`, `center`, `right`, `both`; botões exclusivos | Não há reset por campo de parágrafo integrado |
| Recuos | `GetIndLeft/Right/FirstLine` / setters correspondentes, SDK:18501–18553 | UI em pt; integração em twips, 20 por pt. Comando admite −31680…31680 twips. UI atual limita negativos a −100 pt; ampliação proposta para −1584 pt exige verificação de layout | Não usar `SetInd*(undefined)` para reset: conversão numérica local gera NaN; requer contrato próprio |
| Antes / Depois | `GetSpacingBefore/After` / `SetSpacingBefore/After`, SDK:18791/18827 | 0…1584 pt; twips = pt × 20. UI atual somente número | Número e flag automático pertencem ao mesmo grupo; remoção de ambos precisa de integração |
| Automático antes/depois | Segundo argumento booleano dos setters; ausência de getter público equivalente no recorte conferido | Manual deve passar `false` explicitamente; automático passa `true`. Nenhuma equivalência com zero | Ler flag próprio e efetivo antes de exibir ou salvar. Não inferir pelo valor numérico |
| Entrelinha | `GetSpacingLineRule/Value`, `SetSpacingLine`, SDK:18697 | `auto`: valor × 240; UI 0,05…132 ×. `exact/atLeast`: pt × 20; UI 0,05…1584 pt. Integração exige >0 e ≤31680 | Regra e valor inseparáveis; chamada sem argumentos não limpa. Origem/reset pendentes |
| Contextual / fluxo | `Get/SetContextualSpacing`, `KeepNext`, `KeepLines`, `WidowControl`, `PageBreakBefore` | Booleanos; false é definição própria válida. Viúvas/órfãs não têm contagem livre neste contrato | Não apagar por coerção de undefined para false; reset de parágrafo ainda não integrado |
| Nível estrutural | `GetOutlineLvl` / `SetOutlineLvl`, SDK:19396 | API 1…9; internamente armazena 0…8. A lista atual só grava 1…9 | API aceita null/undefined para remover valor próprio; ponte ainda bloqueia. Remover pode herdar título da base, portanto não significa Corpo do texto explícito |
| Regra própria | `ApiStyle.Get/SetNoIndentAfter` + engine de recuo contextual | Booleano no estilo anterior. Aplicar apenas se capacidade anunciada pelo snapshot | Contrato próprio, não confundir com propriedades herdáveis de `ParaPr`; não inventar herança dessa regra |

**Divergência documental relevante:** a descrição de `SetSpacingBefore/After` diz que omitir o argumento automático equivale a false, mas a implementação local só atribui o flag quando ele é fornecido. Portanto, o fluxo futuro Manual deve enviá-lo explicitamente. A documentação pública confirma a existência do parâmetro: [SetSpacingBefore](https://api.onlyoffice.com/docs/office-api/usage-api/document-api/ApiParaPr/Methods/SetSpacingBefore/). Para nível estrutural, o [contrato oficial](https://api.onlyoffice.com/docs/office-api/usage-api/document-api/ApiParaPr/Methods/SetOutlineLvl/) e o código local permitem ausência, mas a ponte atual não a oferece.

## Interações e estados

- **Rascunho:** editar não escreve imediatamente no estilo. Aplicar confirma o rascunho sem fechar; OK confirma e fecha; Cancelar descarta somente o que ainda não foi aplicado. Não alterar o significado desses botões nesta etapa.
- **Número:** rótulo persistente, unidade visível, teclado numérico e vírgula pt-BR. Digitação inválida fica no rascunho com erro junto ao campo; não corrigir silenciosamente por clamp. Enter no campo não deve confirmar o diálogo enquanto houver erro. Setas do stepper respeitam limites; segurar não pode executar escrita documental repetida.
- **Modo automático:** Manual mantém o número editável; Automático desabilita só a medida e mostra “—”, com nome acessível do motivo. Alternar no rascunho preserva o último valor manual; o formato salvo deve ser o flag nativo, sem converter automático para zero. A vista principal ilustra Manual; o estado Automático deve ganhar frame próprio na continuação do Figma.
- **Entrelinha:** regra e medida editadas juntas, unidade × para múltiplos e pt para fixa/mínima. Ao trocar regra, conservar um rascunho coerente por modo ou pedir valor novo, sem converter um múltiplo em pontos arbitrariamente. Não gravar valor de uma regra com enum de outra.
- **Nível:** o texto Corpo do texto na ilustração representa a leitura sem nível próprio/efetivo de título. Como na produção, não é promessa de nova opção gravável. A lista de edição oferece 1…9; futura opção Usar valor da base precisa de contrato. Corpo explícito deve aguardar confirmação separada.
- **Origem futura:** Próprio, Base: nome do estilo, Padrão do documento; conteúdo selecionado não é origem de um estilo de parágrafo. Texto e ação distinguem estados, além da cor. Usar valor da base remove apenas o campo/grupo alvo. Zero e desligado nunca viram ausência. Sem botão global Restaurar parágrafo até auditar cada propriedade.
- **Regra própria:** interruptor com rótulo em duas linhas; a projeção e preservação do recuo ficam nesta especificação, sem ajuda redundante no corpo do menu. Mostrar apenas quando `noIndentAfterSupported`. A prévia inclui o parágrafo atual e o seguinte. Desligar não pode zerar o recuo definido pelo usuário no conteúdo.
- **Foco e operações:** navegação por Tab na ordem funcional; setas dentro do grupo de alinhamento/abas; foco visível em ambos os temas. Abrir seleção mantém foco na opção atual; Escape fecha o popup antes do diálogo. Enquanto aplicar, preservar valores, impedir confirmação duplicada e anunciar resultado/erro sem perder foco.
- **Estilo incompatível:** esta aba pertence a estilo de parágrafo; não mostrar controles editáveis num estilo de caractere/numeração. Seleção mista não se aplica à edição deste único estilo.

## Fronteiras e pendências

Tabulações, bordas/fundo, numeração e idioma continuam em suas abas; estilo seguinte e base ficam em Geral. A presença de propriedades de parágrafo no motor não exige duplicar os controles dessas abas aqui. OpenType e faces específicas de fonte permanecem em Fonte e serão preservados por edições deste bloco. Hifenização e capitular dependem de levantamento próprio de contexto; não entram como controles comprovados neste recorte.

Direção RTL e supressão de números de linha têm campos no modelo (`Styles.js`, Bidi e SuppressLineNumbers), mas não um caminho completo de estilo na ponte atual. Reservar sua localização no estudo; **não** lançar controles ativos por haver um setter interno. Alinhamento distribuído, espaços em linhas e percentuais também ficam na matriz, com motivo explícito para não os ofertar. Não excluir silenciosamente essas entradas do levantamento.

**Conferência feita nesta etapa:** composição editável nos dois temas, cores das variantes, números e unidades, estados ligados/desligados exibidos, alinhamento ativo, abas e ações visíveis, ordem das camadas, remoção das explicações e capturas reais. A prévia é conteúdo ilustrativo, não renderização do motor. O arquivo foi mantido aberto na prancha clara para revisão.

**Próximo ciclo de design:** vistas específicas de Automático, origem/reset e janela de 760 × 640 continuam descritas funcionalmente, sem prancha própria nesta entrega. Não se afirma que esses estados foram testados no Figma ou que a tela já tenha comportamento responsivo. A edição documental, teclado, axe-core e persistência serão verificados pela skill de implementação quando essa etapa for solicitada. Nenhuma implementação foi iniciada ou aprovada por este desenho.

## Aceitação para a skill de implementação

1. Preservar todas as funções existentes e a extensão própria; comparar estados antes/depois e propriedades não editadas, inclusive OpenType, listas, tabs, bordas e idioma.
2. Confirmar leitura/escrita/reset de cada campo novo na versão instalada. Bloquear a implementação de herança ou de campos internos sem contrato completo; não completar com lógica paralela de documento.
3. Verificar os limites assinados, zero, false, automático e ausência, base com/sem título, troca de regra de entrelinha e medidas com vírgula. Confirmar erro sem mutação documental parcial.
4. Conferir Aplicar/Cancelar/OK, desfazer/refazer e salvar/reabrir DOCX fictício para as propriedades alteradas; regra própria mantém recuo original e persistência versionada.
5. Conferir teclado, foco, labels e descrição de erro; executar axe-core na instância única de testes. Verificar contraste real dos temas e tamanho efetivo da área de acionamento; o mockup não certifica acessibilidade.
6. Conferir fidelidade com os componentes aprovados, steppers 96 × 32, janelas menores, zoom, rótulos longos e rolagem sem sobreposição. A prévia real deve usar o motor e atualizar só quando suas entradas mudarem.

Estas verificações pertencem à aplicação futura. Nenhuma foi alegada como executada por este desenho.

## Refinamento de selects e alinhamento — 23/10/2026

Corrigidas as oito variantes principais do Seletor (`5:226`): largura fixa 148 × 32, padding horizontal 8 e espaçamento Auto. Rótulo à esquerda, chevron fixo à direita. As oito instâncias deste menu tinham overrides de espaçamento; foram atualizadas explicitamente. Múltiplos passa a x88, igual aos seletores Manual, com largura148 e intervalo8 até o campo numérico em x244. Rótulos curtos e longos foram conferidos nas instâncias Manual, Múltiplos e Corpo do texto.

Criado [Botão de ícone](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=18-282), componente compartilhado 32 ×32, raio6, ícone centralizado, contorno 1 e foco 2. São 16 variantes: normal, selecionado, hover, foco e indisponível nos dois temas, incluindo seleção com hover, foco ou indisponibilidade. Usa tokens existentes; os ícones originais continuam como primitivas. A seleção muda fundo e contorno, além da geometria do glifo que identifica a opção. Na aplicação, manter valor selecionado independente da interação; `radiogroup` exclusivo, nomes Alinhar à esquerda/Centralizar/Alinhar à direita/Justificar, tooltip por ponteiro e foco, setas no grupo e foco visível sem perder seleção. O mockup não executa esses comportamentos.

Substituídos os quatro ícones soltos por instâncias do botão em cada tema. Posições x200/236/272/308, y184, intervalo 4; a borda direita termina em 340, como os campos numéricos. Removidos os fundos de seleção antigos. Preservadas as medidas 96 ×32 e a unidade× da entrelinha. Capturas reais acima substituídas após a revisão; [estados do select](figma-select-estados.png) e [estados do botão](figma-botoes-estados.png) complementam a conferência. IDs no manifesto. Sem implementação.

## Quebras e fluxos, Avançado e Estrutura — 30/10/2026

Reorganização aplicada via MCP nos quadros Claro `59:242` e Escuro `59:2018`. A janela compartilhada permanece em 1040 × 704 e a prévia em 352 × 492, com folha branca de 328 × 440 e cantos quadrados nos dois temas. As capturas anteriores representam a organização histórica.

Na coluna direita, **Quebras e fluxos** conserva Manter com o próximo, Manter linhas juntas, Controlar viúvas e órfãs, Quebra de página antes, Não hifenizar e Suprimir números de linha. O antigo divisor foi removido e as três opções inferiores passaram ao cartão **Avançado**, junto às duas opções propostas: Próximo sem recuo inicial, Não espaçar mesmo estilo, Ignorar espaçamento seguinte, Alinhamento ótico e Composição do parágrafo. O cartão **Estrutura** ocupa apenas a coluna esquerda, abaixo de Espaçamento; preserva o seletor e a ação de origem existentes.

Avançado usa auto-layout e instâncias dos interruptores nativos existentes, sem nova família de componentes. IDs dos cartões: Claro Avançado `1111:6274`, Estrutura `1111:6290`; Escuro Avançado `1111:6292`, Estrutura `1111:6308`. Os rótulos usam Inter; os controles existentes mantêm IDs e ligações ao serem movidos. Conferência estrutural e capturas nativas dos dois quadros confirmaram cinco opções, ausência do divisor antigo e conteúdo de 475,14 px dentro da área de 496 px, sem alterar janela ou prévia.

Alinhamento ótico e Composição do parágrafo são controles visuais propostos, inicialmente desligados e sem ações de protótipo ou integração documental nesta entrega. O estudo de viabilidade de 30/10/2026 em `ONLYOFFICE/docs/integracao-arquivos.md` não comprova implementação desses recursos. Herança por estilo, persistência, Aplicar/Cancelar e impacto no motor continuam dependentes do contrato de implementação; nenhuma alteração no aplicativo foi feita.
