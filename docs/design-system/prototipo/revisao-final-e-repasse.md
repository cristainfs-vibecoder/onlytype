# Editor de estilos — revisão e repasse

Este é o ponto de entrada atual. O desenho válido é a janela fixa **1040×704**, nos temas Claro/Escuro, com prévia lateral. Os arquivos da versão compacta são históricos e estão fora do escopo. Esta revisão alterou Figma e documentação; não implementou o aplicativo.

## Fontes atuais

- Figma: https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg
- Matriz: `matriz-cobertura.json` e seu espelho CSV, com os mesmos 475 IDs do inventário.
- Biblioteca: `../../design-system.md` e `../figma-assets-v1.json`.
- Contratos por recorte: `geral-refino-ids.json`, `paragrafo-conferencia-final.json`, `tabulacoes-conferencia-final.json`, `fonte-escritas-fixo-conferencia.json`, `fonte-cores-fixo-conferencia.json`, `fonte-recursos-fixos-conferencia.json`, `idiomas-escritas-conferencia-final.json`, `bordas-fundo-fixo-conferencia.json` e `numeracao-refino-fixo-conferencia.json`.
- Último complemento: `refino-contextual-2026-10-24.json` e `estado.json.contextualRefinement`. O registro final desta revisão prevalece sobre descrições antigas de pendências já resolvidas.

| Tela | Claro | Escuro |
|---|---|---|
| Geral | 59:425 | 59:2201 |
| Fonte — Básico | 47:3 | 59:1795 |
| Fonte — Recursos | 59:755 | 59:2529 |
| Parágrafo | 59:242 | 59:2018 |
| Tabulações | 59:951 | 59:2723 |
| Bordas e fundo | 59:1169 | 59:2930 |
| Numeração | 59:1406 | 59:3157 |
| Idioma | 59:1610 | 59:3353 |

Os números do Figma são IDs de nós, não versões de código. Para abrir um nó, acrescente `?node-id=59-3157`, por exemplo, à URL do arquivo.

## Cobertura e limites

O inventário completo não corresponde a 475 controles independentes nem a 475 funções homologadas. Há 292 entradas relacionadas aos painéis atuais e à gestão do painel; várias compartilham controles ou dependem de contexto. As outras entradas continuam classificadas, sem serem descartadas:

| Recorte | Entradas | Encaminhamento |
|---|---:|---|
| Tabela, linha, célula e 13 regiões condicionais | 88 | Exigem desenho próprio por dono. Não estão representadas integralmente pelas sete abas atuais; não declarar sua implementação concluída ao aplicar este conceito. Preservar o suporte existente. |
| Capitulares e molduras | 16 | Investigação contextual; criação de capitular combina edição de conteúdo e métricas. Não equivale a um simples setter de estilo. |
| Documento e seção | 19 | Pertencem à configuração do documento/seção. |
| Conteúdo e visualização | 25 | Comandos do editor, fora da formatação do estilo. |
| Campos internos | 22 | Dados técnicos/contêineres, sem controle próprio. |
| Referências de diagramação sem contrato demonstrado | 13 | Preservar dados; não oferecer controles ativos por semelhança com InDesign/Affinity. |

Em cada entrada, separar capacidade de leitura, escrita, remoção/herança, consumidor e persistência. Valor importado, getter ou enum não comprovam uma função completa. As entradas ainda classificadas como parciais mantêm suas limitações explícitas na matriz/contrato; a aplicação não pode transformá-las em funcionalidades falsas.

Percentuais antes/depois têm consumidor em texto de formas/caixas, baseado nas métricas da primeira/última linha (`common/Drawings/Format/Shape.js:4210–4220`). O ramo Word de espaçamento não demonstrou esse efeito. Alinhamento distribuído também não recebeu um ícone ativo sem prova desse contexto. As notas e campos fictícios de “Compatibilidade preservada” foram retirados dos painéis fixos; os dados permanecem no estudo.

`Paragraph.GetFramePr` usa o FramePr compilado; portanto molduras não devem ser chamadas de exclusivamente diretas. Entretanto `Set_FramePr(...FromDropCapMenu)` também ajusta espaçamento e formatação/métricas de caracteres. As 16 entradas de capitular/moldura permanecem com contrato contextual incompleto, sem promessa de simples editor equivalente de estilo.

## Refinamentos finais

Fonte mantém família/face, B/I/U juntos, efeitos por ícones, medidas e cores, fontes/temas por escrita e consulta OpenType. Idioma distingue escrita latina, asiática e complexa. Herdado aparece na origem/tooltip/⋯; a superfície principal mostra o valor efetivo. A proteção do par vinculado da integração vigente não é ausência de SetTextPr: não liberar uma edição que altere apenas metade do par.

Parágrafo reúne alinhamento/recuos, direção, espaçamento, fluxo, estrutura e a regra própria do próximo parágrafo. Auto é uma única alternância; ativado, desabilita a medida. Zero explícito, falso explícito, Nenhum, Automática e ausência/herança são estados distintos.

Tabulações compartilham preenchimentos e operações sobre paradas herdadas. Uma lista própria vazia não cancela paradas da base; remoção efetiva pode exigir Clear por posição. Tabulação padrão pertence ao documento.

Bordas separam lado em edição de lado ativo, cor RGB/tema, medida, espaço e origem por lado. O caminho conferido de parágrafo oferece None/Single; enum de traço amplo não comprova renderização decorativa. O teto de 6 pt é regra da integração atual, não limite demonstrado do motor.

O componente `390:17157` foi reutilizado para fundo do parágrafo, caractere e marcador, com título contextual, duas cores e 25 densidades distintas: 0, 5, 10, 12, 15, 20, 25, 30, 35, 37, 40, 45, 50, 55, 60, 62, 65, 70, 75, 80, 85, 87, 90, 95 e 100%. Sem fundo é diferente de densidade zero. As tramas conferidas são misturas de cor, não texturas decorativas. O título é a propriedade `Título#441:0`; exemplos dos dois novos contextos estão no nó `472:22398`.

| Uso | Claro | Escuro |
|---|---|---|
| Fundo do caractere | 451:16436 | 451:16901 |
| Fundo do marcador | 451:17402 | 451:17833 |
| Cor do marcador — tema/luminosidade | 442:17013 | 442:17919 |
| Parágrafo do nível — composição inline | 456:17669 | 456:19492 |
| Sem estilo vinculado — opção do nível | 456:19486 | 456:21309 |

`TextPr.Shd` tem consumidor em caracteres comuns e no marcador (`highlight-draw-state.js:417–442/463–506`). O primeiro usa GetAlpha; o marcador não. Isso não comprova escrita/persistência DOCX de transparência. Não foi acrescentado um slider de opacidade. Cores e modificadores não editados devem ser preservados no objeto nativo.

Numeração contém os nove níveis, estilo vinculado por nível, conflito/reassociação/desvinculação, formatos, texto/níveis inseridos, sequência, reinício, fonte completa do marcador, posição/tabulação e parágrafo contextual do nível. Início do nível (Start) e início específico da instância (StartOverride) são separados; -1 retira apenas o último. O controle compartilhado de início é `423:17845`, com oito variantes.

O bloco contextual de nível reutiliza Parágrafo, Tabulações, Bordas e Fundo na própria aba. A regra própria “próximo parágrafo sem recuo” pertence ao estilo e foi excluída desse bloco. O ParaPr do nível precede as propriedades próprias do estilo que estabelece NumPr; com NumPr direto, o nível é mesclado depois do estilo e antes da formatação direta. A prévia/origem precisa respeitar essa precedência.

## Aplicação na instância de testes

A implementação usará exclusivamente `/Users/cristianscopel/Developer/Aplicativos/ONLYOFFICE-testes/app`, após verificar ocupação, base e alterações concorrentes. A instalação de produção fica em `/Users/cristianscopel/Developer/Aplicativos/ONLYOFFICE`. Não criar outro ambiente, serviços ou cópias do aplicativo. Não promover produção sem aprovação explícita da candidata verificada.

Aplicar `onlyoffice-nativo-e-leve`, `karpathy-guidelines`, `testes-de-software` e as demais skills pertinentes. Revalidar o que já existe em produção/testes e implementar somente a diferença. Reutilizar Base UI e axe-core quando adequados e já instalados. O motor continua dono do documento, seleção, paginação, estilos e histórico.

Os scripts numerados desta pasta são autoria do Figma. **Não executá-los no aplicativo nem copiar suas variáveis, estágios, ações sequenciais, recortes de checkbox ou amostras finitas como arquitetura.** A composição contextual copiada no protótipo é referência visual, sem edição por nível nesses controles. O aplicativo precisa de controles reais, dados nativos do dono correto, paletas completas e prévia efetiva.

Ordem recomendada: confirmar a base e os contratos; compor os controles/tokens; integrar por dono; verificar as alterações documentais; revisar fidelidade e acessibilidade. Manter escopos pequenos e evitar uma reescrita geral ou um estado concorrente do motor.

### Pré-condições que exigem reprodução integrada

1. `CRFonts.Merge` ignora Hint=0 por teste de truthiness: conferir Automática sobre base EastAsia e corrigir a origem se reproduzido.
2. `CParaTab.IsEqual` não compara Leader; `CStyle.Set_ParaPr` pode descartar uma alteração isolada do preenchimento. Corrigir a comparação e verificar desfazer/refazer/persistência, sem escrever uma propriedade intermediária.
3. Nil de Shd sobre base em `CParaPr.Merge` precisa de verificação. Não generalizar esse problema ao `CTextPr.Merge`, que copia Shd inclusive Nil.
4. A validação da ponte rejeita StartOverride=-1. Cópias nativas podem perder overrides contendo somente StartOverride, e a ponte pode congelar um nível completo ao confundir esse caso com GetLvl(). Preservar o escopo real, sem transformar o reset em ClearAllLvlOverride.
5. Vincular/desvincular requer conciliar PStyle do nível e NumPr do estilo na mesma transação, preservando outros níveis e overrides. `CNum.LinkWithStyle(undefined)` não é reset seguro: limpa NumPr anterior e retorna sem limpar PStyle. Conferir o alcance compartilhado de AbstractNum e limpar o vínculo recíproco apenas se ainda corresponder ao alvo.
6. Codecs/getters simplificados omitem folhas/modificadores, incluindo Bidi, BeforeLines/AfterLines e luminosidade. Editar cópia nativa com diferenças explícitas; não regravar todo o estilo a partir de um getter simplificado.

Esses pontos são contratos de integração e testes, não autorização para corrigir hipóteses sem reprodução ou criar workarounds de interface.

## Critérios de entrega da candidata

- Fidelidade às telas e componentes finais, dois temas, dimensões fixas, rolagem e prévia lateral.
- Valores próprios/herdados, falso/zero/Nenhum/Automática, dependências e resets com alcance correto; propriedades não editadas preservadas.
- Aplicar/OK/Cancelar/reabrir no aplicativo, desfazer/refazer e exportar/reabrir DOCX fictício nos caminhos pertinentes; nove níveis e vínculo recíproco incluídos.
- Teclado, foco, nomes acessíveis, tooltip por ponteiro/foco, contraste e axe-core. Não usar só a cor para seleção.
- Evidências e limitações concretas. Build, estrutura do Figma e capturas não comprovam funcionamento documental.

Acompanhar o resultado pela conversa principal, sem edições concorrentes do aplicativo. O registro de criação/configuração/monitoramento fica em `estado.json.implementationHandoffRequest`.

## Conferência final — 25/10/2026

Matriz JSON/CSV conferida nos 475 IDs e em todos os valores. Componentes/exemplos gravados; a última interrupção do transporte foi resolvida. No percurso final de Numeração, Aplicar confirmou B=false próprio; uma alteração posterior foi cancelada, e a reabertura preservou o falso aplicado. Cor laranja de tema com +25% também permaneceu ao alternar níveis. Há capturas numeracao-aplicar-final-runtime.png, numeracao-cancelar-reabrir-final-runtime.png e numeracao-cor-tema-variacao-runtime.png.

A captura numeracao-paragrafo-contextual-runtime.png antecede a exclusão da regra própria do próximo parágrafo: foi substituída pelos nós corrigidos 456:17731/456:19554, cuja remoção dos oito elementos está registrada em finalExamples/styleOnlyRuleExcludedFromLevel no contrato/estado. Não reproduzir essa regra como ParaPr do nível.

A revisão do conceito atual está encerrada com os limites de cobertura acima; não afirma que cada recurso esteja implementado ou homologado. A aplicação autorizada começa pela comparação com a candidata atual e deve cumprir os aceites nativos.
