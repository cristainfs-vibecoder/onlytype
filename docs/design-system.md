# Design system do editor de estilos

> **Escopo vigente, corrigido em24/10/2026:** somente a janela fixa1040×704, nos temas claro e escuro, com prévia lateral. Menções e capturas compactas anteriores são histórico fora da entrega vigente. A revisão integral continua aberta; protótipo não equivale a implementação.


Referência inicial criada em 23/10/2026 a partir da candidata em `/Users/cristianscopel/Developer/Aplicativos/ONLYOFFICE-testes/app`.

## Referência vigente · 22/11/2026

A referência visual da interface própria (editor de estilos, painel lateral e diálogos) fica em dois artefatos do Claude, cada um com um papel:

- [ONLYOFFICE · Design System](https://claude.ai/artifact/AttSzFZN8HsrNp66F9zdiw): as **regras**. Tokens de cor claro/escuro, tipografia Inter, espaçamento, raios, alturas, ícones Fluent (Regular, 2.0.343), componentes e as normas de herança, estados e texto. Extraído de `tokens.css`, `dialog.css` e `controls.css` em `2802660`.
- [ONLYOFFICE · Design](https://claude.ai/artifact/LU7RDBmQEFKM4F12rfQknY): as **telas**. Canvas com as pranchas desenhadas a partir dessas regras: Fundamentos, Componentes, Exemplos e herança, Editor de estilos, Painel lateral, Notas, Controles editoriais e Barra de janela.

O **código continua sendo a fonte dos valores**. Os valores efetivos são os de `extensions/style-editor/ui/src/dialog.css`, que sobrescreve parte de `tokens.css`. Se o código e os artefatos divergirem, vale o código, e o artefato deve ser atualizado. A biblioteca no Figma abaixo é histórico e não é mais a referência.

## Biblioteca no Figma

- [Fundamentos](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=8-2): paleta final clara/escura, escala tipográfica, espaçamentos e medidas contextuais.
- [Componentes](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=8-420): catálogo com instâncias e componentes principais reutilizáveis na mesma página, à direita da prancha.
- [Exemplos e herança](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=9-2): próprio, herdado da base e herdado do parágrafo; distinção entre zero, desligado, automático e ausência.

A biblioteca é local a esse arquivo. Os componentes principais aparecem em Assets e podem ser usados por instâncias nos próximos desenhos. Não foi publicada uma biblioteca compartilhada nem configurado Code Connect; alterações no Figma não alteram automaticamente o aplicativo.

## Inventário inicial

| Família | Fonte de implementação | Variantes |
| --- | --- | ---: |
| Botão | `shared/components/ui.jsx`, `controls.css` | 24: primário/secundário/discreto, normal/sobrevoo/foco/indisponível, dois temas |
| Campo de texto | `dialog.css`, `sd-text-input` | 8: normal/foco/inválido/indisponível, dois temas |
| Campo numérico | `InspectorFields.jsx`, `NumericStepper` | 8: normal/sobrevoo/foco/indisponível, dois temas |
| Seletor | `AppSelect`, Base UI Select | 8: normal/aberto/foco/indisponível, dois temas |
| Interruptor compacto | `Toggle`, Base UI Switch | 8: ligado/desligado, normal/indisponível, dois temas |
| Aba | `dialog.css`, `sd-tabs` | 4: selecionada/não selecionada, dois temas |
| Cor | `ColorPicker` genérico | 4: automática/personalizada, dois temas |
| Item de menu | `controls.css`, ações de seleção/herança | 6: normal/realçado/indisponível, dois temas |
| Propriedade | `StyleProperty.jsx` | 6: próprio/base/parágrafo, dois temas |
| Seção | `Island.jsx`, `dialog.css` | 2: dois temas, compostos com instâncias |
| Ícone | `@fluentui/react-icons` 2.0.343 | 20: dez ícones originais, dois temas |

Caminhos de componentes relativos a `extensions/style-editor/ui/src`. O recorte inicial totaliza 11 conjuntos, 98 variantes, 105 variáveis e seis estilos de texto compartilhados. Não representa todos os controles avançados que ainda serão necessários: janela completa de cores, botão tipográfico A, tabelas e controles especializados serão tratados quando seu bloco for desenhado.

## Regras para reaproveitar

1. Antes de um novo bloco, conferir o [inventário e a candidata](plano-estilos.md). Implementado, ausente e verificação pendente são estados separados.
2. Escolher o controle pela decisão e pelo tipo de valor: ícones reconhecíveis para ações frequentes e estados binários; grupos exclusivos para poucas alternativas; seletores para listas; campos numéricos para medidas. Manter rótulo, unidade, origem e ações coerentes. Valor efetivo e herança são informações independentes. Reutilizar instâncias adequadas, preservando o vínculo ao componente principal e aos tokens.
3. Escolher Tema e Estado no componente. Claro e escuro usam coleções separadas de um modo; as variáveis semânticas têm aliases para primitivos e sintaxe dos tokens CSS reais.
4. A paleta do menu é definida pelos valores finais de `dialog.css`, que sobrepõem os tokens gerais. Não copiar a paleta antiga do Quill por semelhança de nome.
5. Preservar medidas contextuais: controle de 32 px; raio de campo de 6 px e botão de 8 px; largura do inspetor de 96 px, diálogo de 148 px, família de 212 px e medidas de fonte de 80/88 px. Não uniformizar automaticamente todos os campos.
6. Zero, desligado e automático são valores explícitos. Herdar é remover a definição própria quando o contrato do motor permite. O exemplo de herança representa o suporte atual de caractere/OpenType; não prova suporte de parágrafo ou tabela.
7. A tipografia da interface é independente da tipografia do documento. Os seis estilos de texto registram a escala atual, sem certificar sua acessibilidade em todos os contextos.
8. Ao implementar, verificar o fluxo na instância completa de testes: interação, teclado/foco, auditoria axe-core e persistência conforme a propriedade. A biblioteca visual não substitui essa verificação.
9. O sistema pode evoluir quando seus padrões prejudicarem clareza, adequação à tarefa ou usabilidade. A evolução adotada deve entrar nos componentes principais, variantes/estados, temas e exemplos pertinentes da biblioteca, com motivo, alcance e IDs confirmados no manifesto. Conferir o impacto nas instâncias existentes e identificar propostas ainda experimentais ou pendentes. Não manter uma exceção local como solução final nem alterar silenciosamente outros usos; mudanças de design não implementam comportamento no aplicativo.

## Evidências e atualização

O [manifesto](design-system/figma-assets-v1.json) registra IDs do arquivo, páginas, pranchas, componentes, variantes, variáveis e hashes das fontes. Antes de atualizar esta biblioteca, comparar os hashes com o código atual e atualizar apenas o que mudou.

Conferência estrutural sem divergências: 11 conjuntos, 98 variantes, 42 variáveis semânticas de cor com aliases/sintaxe CSS, quatro coleções, seis estilos de texto; nenhuma instância destacada e nenhum texto de componente sem estilo compartilhado. Revisão visual das três pranchas concluída; corrigidas a conversão de opacidade e a posição dos rótulos. A variável de opacidade no Figma usa porcentagem: 42 equivale ao fator CSS .42.

Capturas conferidas: [fundamentos](design-system/assets/fundamentos.png), [componentes](design-system/assets/componentes.png), [exemplos](design-system/assets/exemplos.png).

Esta entrega acrescenta artefatos de design e documentação. Não alterou fontes da interface, bundles, motor, serviços ou produção, e não certifica conformidade de acessibilidade do aplicativo.



## Revisão do stepper solicitada pelo usuário — 23/10/2026

A proposta no Figma passa de 148 para **96 × 32 px**. O número fica alinhado à direita, imediatamente antes da unidade; os intervalos número–unidade e unidade–incrementos são de **4 px**. A coluna de incrementos ocupa **20 px** e termina na borda direita, sem padding nem quadro vazio após as setas. Recuo esquerdo de 8 px. A borda de foco não participa do cálculo do layout, evitando deslocar o conteúdo entre os estados.

Alterados os oito componentes principais e as células correspondentes do catálogo, preservando os vínculos das instâncias e os IDs. Todas as variantes retornaram os mesmos limites e intervalos na conferência pela API. Essa revisão é uma decisão de design no Figma; as dimensões da implementação descritas na base continuam sendo o retrato do aplicativo, ainda sem esse ajuste.

A captura final pelo MCP atingiu o limite do plano Starter; as capturas PNG arquivadas acima são anteriores a esta revisão e devem ser atualizadas quando a cota estiver disponível. O manifesto já registra os valores atuais do componente.


## Skill de design dos menus

Criada a skill pessoal `onlyoffice-design-menus` em `/Users/cristianscopel/.codex/skills/onlyoffice-design-menus/SKILL.md`. Consulta o estudo, o estado atual de produção/testes e os contratos da API, reutiliza esta biblioteca e entrega o desenho no Figma com matriz funcional e critérios para aplicação. As decisões visuais aprovadas e o estado de implementação permanecem separados. A skill termina na entrega de design; aplicação no programa pertence ao fluxo de implementação existente.

## Primeiro bloco — Parágrafo (23/10/2026)

[Proposta e contrato de design](design-system/paragrafo/README.md), [prévia local em dois temas](design-system/paragrafo/proposta.png) e [matriz de cobertura](design-system/paragrafo/matriz.json). Conferidos os fontes atuais equivalentes de produção/testes e as 26 entradas pertinentes do estudo. O desenho preserva as funções promovidas e o stepper aprovado; distingue propostas públicas, integrações internas e herança ainda pendente.

A cota MCP Starter impediu a gravação no Figma nesta etapa. O script de composição por instâncias está preparado, mas não foi executado nem validado no Figma. A prévia local é referência de revisão; não substitui camadas/componentes editáveis. A aplicação no programa não foi iniciada.

## Parágrafo no Figma — atualização pelo navegador interno (23/10/2026)

Esta atualização substitui o estado pendente anterior: os frames [Claro](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=16-345) e [Escuro](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=16-726) foram montados pela interface normal do Figma, sem MCP Figma, na página de exemplos. Cada diálogo tem 1040 × 704 e 30 instâncias dos controles locais, além de texto, frames e formas editáveis. Componentes principais preservados.

Aplicada a revisão da skill feita pelo usuário: descrições repetidas e notas de implementação removidas do corpo do menu. As justificativas ficam na [especificação](design-system/paragrafo/README.md). Capturas reais: [claro](design-system/paragrafo/figma-claro.png) e [escuro](design-system/paragrafo/figma-escuro.png). Unidades, variantes, alinhamento ativo e visibilidade conferidos visualmente; estados adicionais e janela menor permanecem para outro ciclo. Aplicação no programa não iniciada.

## Select e botões de alinhamento — 23/10/2026

O Seletor mantém 148 ×32 e seta fixa à direita com padding 8 e espaço Auto nas oito variantes; as oito instâncias de Parágrafo receberam a mesma revisão. Múltiplos alinhado a Manual em x88. Criado [Botão de ícone](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=18-282), 32 ×32, raio6, contorno e 16 variantes que cobrem os dois temas e as combinações de seleção com hover, foco e indisponibilidade. O componente Ícone permanece como primitiva; ações interativas usam o botão. O novo conjunto evita ícones soltos sem área/estado e exceções de fundo locais. O grupo de quatro termina na mesma borda dos campos numéricos, com intervalo 4.

Biblioteca atual: 12 conjuntos e 114 variantes. Conferência pela UI, sem nova varredura API; as contagens do showcase inicial continuam históricas. [Contrato e capturas reais](design-system/paragrafo/README.md#refinamento-de-selects-e-alinhamento--23102026), IDs e alcance no manifesto. Nenhuma alteração no aplicativo.

## Fonte — Formato e herança (23/10/2026)

Aplicada a referência aprovada: B/I/U e sobrescrito/subscrito juntos em276×32; origem individual no tooltip, ⋯ no cabeçalho com quatro resets. Posição deixa de ser um grupo separado; Espaçamento e Deslocamento ocupam a área ao lado de Caixa. Mantidos booleanos independentes e vertAlign exclusivo; baseline explícito difere de ausência/herança.

Atualizados os componentes locais e as instâncias dos temas [Claro](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=18-895) e [Escuro](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=19-497). Novas famílias: Segmento21:335, Barra28:950, Tooltip30:1032, Menu30:998 e Opções41:904. Total do manifesto20 conjuntos/170 variantes. Botão de ícone genérico32×32 e Parágrafo preservados; benefício: formato compacto, origem fora do fluxo e reset individual encontrável.

[Estados em dois temas](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=43-702), [contrato e capturas](design-system/fonte/README.md), [matriz do recorte](design-system/fonte/matriz.json). Conferidas as três capturas atuais e os vínculos. MCP Pro/Dev com leitura/escrita confirmado; conexões interativas rejeitadas e não gravadas. Recursos da fonte ainda pendente; o bloco Fonte completo não está entregue. Nenhuma implementação no aplicativo.

## Ícones de texto, bordas e numeração inline · 24/10/2026

Evolução gravada no Figma: [ícones e estados](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=103-1098). Tachado distingue nenhum/simples/duplo; Caixa distingue normal/maiúsculas/versalete. A barra de bordas contém os cinco lados de parágrafo, Nenhuma e Externas. Estados selecionados incluem marca além da cor. Novas famílias e IDs no manifesto: 24 conjuntos, 210 variantes. [Captura conferida](design-system/prototipo/icones-efeitos-bordas.png). As referências a cota Starter e rejeição de conexões acima são históricas; a sessão atual grava variáveis, condições e navegação.

[Numeração claro](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=59-1406) e [escuro](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=59-3157) agora contêm a configuração na própria aba, por decisão posterior do usuário. Lista, vínculo e nove níveis ficam fixos; o formulário de Formato/Fonte/Posição rola. São 65 formatos nativos conferidos e rascunhos independentes por nível. O seletor de símbolos também está dentro da aba, com confirmação/cancelamento locais. Os 87 glifos demonstrativos foram extraídos dos conjuntos reais de caracteres de Arial e Apple Symbols via CoreText; não equivalem ao catálogo Unicode completo do editor.

O protótipo integral permanece em andamento. [Estado e pendências](design-system/prototipo/estado.json), [catálogo nativo de formatos](design-system/prototipo/formatos-numeracao.json) e [captura inicial](design-system/prototipo/numeracao-claro.png). A captura inicial antecede as correções finais de dependência. Nenhuma mudança no aplicativo, motor, dependências, serviços ou produção.

Verificação em apresentação de 24/10: rascunho por nível, início1→2, prévia, alternância de temas, confirmação de glifo/família, inserção de token sem apagar texto, seleção de ícones e lados de borda. Aplicar/Cancelar foi reconectado em20painéis aos524pares de rascunho/aplicado; o fluxo testado aplicou2, alterou3 e restaurou2 ao cancelar/reabrir. [Evidência](design-system/prototipo/apresentacao-aplicar-cancelar.png), [formulário inferior com B/I corrigido](design-system/prototipo/apresentacao-numeracao-formulario.png). Limitações e itens restantes estão em `prototipo/estado.json`; o protótipo integral ainda não está encerrado.

## Escolhas e ações diretas · 24/10/2026

[Prancha dos dois temas](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=123-10728) e [captura conferida](design-system/prototipo/acoes-diretas-componentes.png). Revisadas as sete abas e as subabas de Fonte: escolhas visuais reconhecíveis usam ícones; poucas alternativas com significado abstrato podem usar texto curto sempre visível; quantidades mantêm campos numéricos e catálogos extensos mantêm listas. Não substituir um controle adequado apenas para uniformizar a aparência.

Traço agora apresenta Nenhum/Contínuo; Alinhamento de Tabulações e Numeração reutiliza três ícones; Antes/Depois usa Manual/Auto; Após o número usa Tab/Espaço/Nada; criar lista oferece três ícones de ação. Cor e Realce abrem paletas de amostras; automático, nenhum e igual ao texto permanecem distintos. Mantidos selects de catálogos, entrelinha, níveis e reinício, cujos significados não ganham clareza com um símbolo isolado. Espessura/distância e demais medidas continuam numéricas.

Seis novas famílias,32variantes, reutilizando Botão de ícone, cores, estilos de texto e espaçamento existentes. Total atual30conjuntos/242variantes, com IDs no manifesto. As instâncias do protótipo e oito instâncias estáticas de Fonte/Parágrafo foram atualizadas. Os controles diretos preservam as ações e limites já investigados; Traço permanece restrito a none/single do lado selecionado. Os novos tooltips fecham ao sair do ícone.

Apresentação conferida: traço/presença e prévia; Auto/medida; alinhamento/adicionar parada; paleta de realce; criação de marcadores; separador e tabulação; seleção no tema escuro. [Formulário de numeração](design-system/prototipo/acoes-diretas-numeracao-apresentacao.png), [paleta](design-system/prototipo/acoes-diretas-paleta-apresentacao.png). [Decisões e limites por contexto](design-system/prototipo/estado.json). Nenhuma implementação no aplicativo. Na aplicação, conferir navegação de teclado, foco, nomes acessíveis, seleção além da cor, contraste e axe-core.

## Percursos, cobertura e janela compacta · 24/10/2026

O [launcher de revisão](https://www.figma.com/proto/qVq7OzPrIS97ITDx0TVAfg?node-id=130-6239&starting-point-node-id=130%3A6239) reúne13fixtures em dois temas: capacidades ausentes, caractere com/sem base, vinculado, importação especial, idioma fora do catálogo, catálogos OpenType distintos/vazio, falha e reinício importado. Essas fixtures são estados de demonstração, não alterações em documentos.

A [matriz de cobertura](design-system/prototipo/matriz-cobertura.csv), com [dados e evidências](design-system/prototipo/matriz-cobertura.json), relaciona os475IDs do estudo a dono, destino, suporte atual, controle, interação e situação de verificação. Preservação e investigação não aparecem como edição ativa. O inventário original mantém seu valor histórico; produção/testes atuais foram conferidos nos recortes pertinentes.

A variação 760×640 tem 22 painéis/estados e 544 popups remapeados (414 iniciais, 126 tooltips/paletas adicionais e quatro paletas de borda/fundo). [Entrada clara](https://www.figma.com/proto/qVq7OzPrIS97ITDx0TVAfg?node-id=135-24584&starting-point-node-id=135%3A24584), [entrada escura](https://www.figma.com/proto/qVq7OzPrIS97ITDx0TVAfg?node-id=135-26660&starting-point-node-id=135%3A26660). Prévia e ações permanecem fixas; a numeração compacta expande o formulário para uma rolagem externa única. Registros em `prototipo/janela-compacta-ids.json`. Capturas compactas anteriores à correção32 não comprovam o contraste atual da prévia escura.

O [percurso de foco](https://www.figma.com/proto/qVq7OzPrIS97ITDx0TVAfg?node-id=140-16912&starting-point-node-id=140%3A16912) demonstrou Tab e Espaço sobre a barra Formato, com anel de foco, marca de seleção e origem por foco. [Evidência](design-system/prototipo/apresentacao-foco-tab-espaco.png). Isso demonstra a transição no Figma; navegação DOM completa, leitor de tela, contraste calculado e axe-core continuam critérios da implementação.

Geral distingue editar/novo/cópia, nome não renomeável por capacidade, bases compatíveis, ciclos bloqueados e conflito de campos incompatíveis. Idioma separa próprio e efetivo: herdar copia o valor de referência apenas para a simulação e remove a intenção própria. Aplicar/Cancelar/reabrir foram percorridos para idioma: [aplicado](design-system/prototipo/apresentacao-idioma-herdado-aplicado.png), [restaurado](design-system/prototipo/apresentacao-idioma-cancelar-restaurado.png). A confirmação considera539pares atuais e erros de contrato/medida/nome/lista.

O executor de apresentação estourou a pilha com sequências extensas de ações. A demonstração usa etapas temporizadas curtas, com790estados conectados em70grupos. Pode aparecer “Atualizando prévia…” entre estados; isso é uma limitação da simulação, não uma proposta de arquitetura do aplicativo. IDs confirmados por leitura posterior em `prototipo/transicoes-ids.json`.

O Dev Mode foi inspecionado na UI: medidas1040×704, tokens e conexões de variáveis do overlay de espaçamento. [Registro](design-system/prototipo/dev-mode-inspecao.png). A revisão adversarial externa foi tentada uma vez; o Claude CLI recusou acesso por política da organização. Não se presume revisão externa aprovada.

Limites gerais: entradas e cores do protótipo são amostras finitas; campos da aplicação devem aceitar o contrato completo. O catálogo OpenType usa dados reais das faces disponíveis, com alternâncias representativas, sem recriar shaping. Símbolos usam87fixtures e formatos numéricos65entradas verificadas; a inserção de tokens é demonstrada no final do campo, sem simular cursor real. Prévia é representativa; não é paginação do motor. Propriedades avançadas de marcador, scripts, temas, tabela/regiões e metadados importados permanecem preservadas ou classificadas para outro contexto. Toda a entrega continua somente em Figma e documentação.


## Fechamento do protótipo e componente Cor · 24/10/2026

Design das sete abas entregue para revisão, com Fonte Básico/Recursos, dois temas e estados compactos. Os parágrafos anteriores registram etapas históricas; o estado atual é [prototipo/estado.json](design-system/prototipo/estado.json). A entrada recomendada é o launcher: ele inicializa as variáveis antes de abrir o diálogo. Links diretos dos frames identificam desenhos e podem apresentar defaults estáticos antes da primeira interação.

O [componente Cor](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=7-94) mantém quatro variantes e agora expõe **Exibir valor** e **Exibir seta**, booleanas com default verdadeiro. Campos existentes mantêm valor e seta. Nas paletas, ambas ficam falsas e a instância usa **32 × 32**, amostra centralizada e nome por ajuda de ponteiro/foco. Adotado em 168 instâncias de 20 paletas principais/compactas; as reações de escolha permanecem. [Registro de IDs e propriedades](design-system/prototipo/cor-amostras-ids.json), [paleta em apresentação](design-system/prototipo/apresentacao-bordas-paleta.png). Total permanece 30 conjuntos / 242 variantes.

Conferências finais em apresentação: validações e troca de tipo preparando cópia, preservação do nome nas trocas seguintes e OK fechando com nome confirmado; catálogos diferentes, alternativa OpenType, erro/retry, Zapf sem recursos e preservação de recursos vinculados; entrelinha/fluxo e regra própria de próximo sem recuo; adicionar/atualizar/remover tabulações; bordas especiais preservadas com fundo independente; reinício importado do nível 3, escolha explícita e restauração ao cancelar. A janela compacta escura foi revalidada com folha branca, rolagem única, rodapé fixo e restauração das escolhas aplicadas. Evidências atuais no estado; capturas iniciais continuam históricas.

A [auditoria estrutural](design-system/prototipo/auditoria-estrutural-final.json) cobriu 582 controles visíveis dos oito painéis principais claros, sem controle visível sem comportamento correspondente ou indisponibilidade explícita. Dois templates invisíveis de separador não têm caminho que os exiba. Esse resultado e os percursos representativos por grupo não certificam cada propriedade isoladamente. A matriz mantém essa distinção para as 475 entradas e 22 categorias.

Aplicar/OK/Cancelar consideram 539 pares de rascunho/aplicado em 40 painéis com rodapé, incluindo as variações compactas. Foram percorridos Aplicar mantendo aberto, Cancelar restaurando o aplicado e OK confirmando/fechando. A simulação não escreve no documento. Entradas livres, cores completas, posição real do cursor, reposicionamento de popups durante rolagem, persistência DOCX e acessibilidade integral devem ser verificados na implementação. A revisão externa pelo Claude CLI permaneceu indisponível por política da organização; o registro da tentativa está arquivado. Nenhum código do aplicativo foi alterado.


## Prévia sempre lateral · revisão de 24/10/2026

Por decisão explícita do usuário, a prévia permanece fixa **à direita dos controles**, inclusive na janela compacta. Não usar uma faixa superior como adaptação automática. As telas maiores já seguiam esse arranjo; a revisão substitui a composição compacta anterior.

Nos 20 painéis/estados de 760 × 640, a área de edição ocupa x0/y144/488 × 408; divisor em x496 e prévia em x512/y184/232 × 368. A prévia reutiliza o conteúdo completo do painel correspondente e permanece fora da rolagem. Estado e ações continuam no rodapé fixo. Em Parágrafo, os grupos ficam empilhados; Geral usa linhas; Fonte, Tabulações, Bordas, Numeração e Idioma foram ajustados à coluna. A grade de símbolos tem seis colunas; os popups cabem na área dos controles e abrem acima quando faltar altura abaixo do campo.

[IDs e conferência de limites](design-system/prototipo/previa-lateral-ids.json), [captura atual de Parágrafo](design-system/prototipo/previa-lateral-paragrafo.png). Navegação visual pelas sete abas e duas subabas de Fonte; rolagem até as opções inferiores de Parágrafo/Numeração com prévia/rodapé fixos; paleta de fundo e tema escuro conferidos em apresentação. As capturas compactas anteriores mostram a disposição superior, agora superada. O protótipo continua com posições predefinidas de popups; ancoragem dinâmica durante rolagem permanece critério da implementação.

Não foram criadas novas famílias de controles: a revisão reorganiza componentes/ações existentes e mantém 30 conjuntos / 242 variantes. Nenhuma implementação no aplicativo.


## Ordem de Auto e Manual · 24/10/2026

No componente Modo de espaçamento (119:1128), **Auto fica à esquerda e Manual à direita**, junto do stepper. Ordem alterada nas quatro variantes dos dois temas e propagada às instâncias vinculadas. Mantidos seleção, dimensões e comportamento; 32 overlays de ajuda/áreas de clique foram realinhados. [Captura atual](design-system/prototipo/auto-manual-direita.png) e [IDs confirmados](design-system/prototipo/ordem-auto-manual-ids.json). Revisão somente no Figma e documentação.


## Conceito de densidade aplicado e Auto único · 24/10/2026

O usuário aprovou o conceito em imagem e autorizou sua aplicação no Figma. [Fonte](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=47-3) aproxima Formato, Tachado e Caixa; medidas e cores ocupam grupos alinhados. Na largura compacta, os grupos quebram em linhas e a coluna de controles rola, mantendo a prévia lateral. [Bordas e fundo](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=59-1169) usa cinco lados em disposição espacial, com pictogramas de parágrafos e lado destacado. Sem bordas/Externas são presets separados; espessura, distância, traço e cor ficam ao lado, com fundo independente.

Em [Parágrafo](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=59-242), **Manual foi removido**. Auto é uma alternância única de 72×32 junto ao stepper. Ao ligar, o campo fica indisponível sem apagar a medida manual; ao desligar, volta editável. A verificação em apresentação alterou Depois de 6 para 6,5 pt, ligou Auto, tentou incremento no campo desabilitado e desligou Auto, restaurando 6,5 pt. O estado automático mostra a indicação indisponível; o valor manual é conservado no rascunho.

Componentes principais atualizados: Auto 119:1128 (quatro variantes), Bordas 100:1104 (Regular/Compacto nos dois temas), dez variantes de ícones de borda refinadas. Novas variantes compactas 204:997 e 204:1058 mantêm instâncias vinculadas; reações e preenchimentos dinâmicos foram transferidos explicitamente ao trocar variante. Total atual: **30 conjuntos / 244 variantes**. Exemplos de Fonte/Parágrafo, catálogo de bordas e ajuda/popups também revisados. A antiga ordem Auto/Manual registra uma etapa superada.

[IDs, conferência focal e limites](design-system/prototipo/densidade-auto-ids.json), [Fonte](design-system/prototipo/densidade-fonte-claro.png), [Bordas](design-system/prototipo/densidade-bordas-claro.png), [Auto único](design-system/prototipo/auto-unico-paragrafo-claro.png). Foram conferidos 12 painéis das três telas, nas duas larguras/temas, sem filhos diretos excedendo a coluna; a contagem global anterior de 582 controles é histórica. Em apresentação: Auto ligado/desligado com preservação da medida, lados e prévia, Caixa e paleta de Fonte. Simulação e ancoragem predefinida de popups continuam limites do Figma. Nenhum código do aplicativo foi alterado.

## Numeração: grupos e estilos por nível · 24/10/2026

Conceito em imagem aprovado e aplicado aos quatro painéis existentes: [claro](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=59-1406), [escuro](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=59-3157), compacto claro135:25730 e escuro135:27806. A composição agrupa Lista e níveis, Formato, Fonte do número e Posição e tabulação com contornos discretos. Formato e Fonte ficam lado a lado no painel maior e empilhados no compacto. Campos de formato e padrão são curtos; Texto da numeração continua entrada de tokens e pontuação, não um select. Número em e Texto em têm donos distintos; a tabulação independente usa caixa de seleção junto à medida. Cabeçalho, rodapé e prévia permanecem fixos, com rolagem da coluna de controles; preservadas as janelas1040×704 e760×640.

O padrão [Vínculo de estilo por nível](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=218-1776) distingue Nível deste estilo (estilo aberto) de Editar nível1–9. O seletor Estilo do nível N acompanha a seleção e guarda rascunhos dos demais níveis. Oferece estilos de parágrafo; não confundir com estilo de numeração da lista nem com a fonte do número. Conflito com outro nível exige Reassociar; o vínculo anterior fica sem estilo principal. Se o estilo aberto perder o vínculo, o campo representa ausência por—. Aplicar/OK confirma; Cancelar descarta apenas alterações posteriores à última aplicação. A escolha afeta os parágrafos que usam o estilo associado na implementação real.

Capacidade nativa confirmada por leitura: ApiNumberingLevel.LinkWithStyle(oStyle), SDK desde8.3, atualiza NumPr do estilo e PStyle do nível. Produção e testes já usam esse método para o estilo aberto em extensions/style-editor/plugin/commands.js:389; ampliar a interface exige também ampliar o comando para outros estilos e preservar conflitos, overrides e StartOverride. Esta rodada não implementou essa ampliação. [Contrato e evidências](</Users/cristianscopel/Documents/Codex/ONLYOFFICE-numeracao-conceito-2026-10-24/vinculos-por-nivel.md>).

Biblioteca atualizada: Seção7:209 recebeu Conteúdo=Livre nos dois temas, preservando Conteúdo=Exemplo; novo Vínculo de estilo por nível218:1776 com seis variantes (vinculado, indisponível, conflito × temas); Cabeçalho recolhível218:1803 com quatro variantes; Caixa de seleção229:1179 com oito variantes. Amostras de Cor7:94 receberam borda ligada ao token para distinguir cores próximas ao fundo. Os novos padrões reutilizam seletores, botões, estilos e tokens existentes; não alteram os demais seletores. Total confirmado: **33 conjuntos /264 variantes**. [Exemplos por instâncias nos dois temas](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=228-1448).

Em apresentação no navegador interno foram percorridos: nível2→3→2 com preservação da escolha; Aplicar; alteração posterior, Cancelar e reabertura restaurando o vínculo aplicado; conflito e reassociação de Título3 do nível3 ao2; rolagem com prévia lateral. Conferidos também capturas do painel principal escuro, compacto claro e exemplos nos dois temas. [Captura principal](design-system/prototipo/numeracao-figma-escuro.png), [compacto](design-system/prototipo/numeracao-figma-compacto-claro.png), [componentes](design-system/prototipo/numeracao-componentes-dois-temas.png), [IDs e alterações](design-system/prototipo/numeracao-conceito-ids.json), [resumo da revisão](design-system/prototipo/numeracao-revisao-resumo.json). As capturas anteriores de Numeração são históricas; não houve reteste individual dos65formatos e87glifos nesta rodada.

Recursos da fonte do marcador permanece uma proposta: o inventário12-037 registra FontFeatures por nível preservado, mas ainda falta o editor conectado. O cabeçalho recolhível no protótipo informa a pendência; não apresenta um catálogo fictício nem reutiliza os recursos do estilo de parágrafo. Catálogos e medidas do Figma são amostras finitas; a fonte/tamanho herdados precisam resolver a face e o valor efetivo reais. Busca livre por estilos/IDs, posicionamento dinâmico dos popups durante a rolagem, teclado/foco integral, leitor de tela, contraste calculado, axe-core, DOCX, desfazer/refazer e persistência documental são critérios da implementação. **Nenhum código, dependência, serviço ou motor do aplicativo foi alterado.**


## Numeração: double check de API e refino · 24/10/2026

A [auditoria atual](design-system/prototipo/numeracao-double-check-2026-10-24.md) revisa individualmente as **66 entradas** das categorias 11 e 12 e discrimina as 61 referências de ParaPr. A [tabela específica](design-system/prototipo/numeracao-auditoria-cobertura.csv), com [contratos e evidências](design-system/prototipo/numeracao-auditoria-cobertura.json), substitui classificações genéricas de preservação no recorte. A matriz geral conserva 475 IDs. Não se declara cobertura integral de edição: restam StartOverride/reset, desvinculação de qualquer nível, origem/reset completo de B/I básicos e ParaPr completo; slots/scripts/temas foram desenhados no complemento abaixo, com implementação pendente.

As quatro telas mantêm prévia lateral. Fonte do marcador passa a ter B/I/U e Mais opções de fonte, com tachado simples, caixa do texto fixo, posição normal/sobrescrito/subscrito, realce, fundo e idioma. “Texto em” passa a “Início do texto”; “Incluir nível anterior” passa a “Inserir nível”. Sequência recolhível inclui “Níveis anteriores em decimal” (IsLgl); Reiniciar oferece nível específico anterior. Valores efetivos e origem permanecem separados. A ampliação de edição no aplicativo continua pendente.

O enum tem 74 valores; 69 aparecem no codec documental inspecionado. Os quatro catálogos do Figma representam esses 69: 66 escolhas ativas e três preservadas/indisponíveis (BahtText, DollarText, Custom). Cinco aliases de apresentação ficam fora das escolhas documentais. A documentação pública de SetCustomType cobre apenas oito tipos e SetRestart é booleano; tipos adicionais e Restart positivo dependem do caminho nativo já identificado. Códigos foram mantidos; nomes visíveis estão em português.

Biblioteca: Tachado 100:788 recebe Contexto=Texto/Marcador, mantendo IDs das seis variantes anteriores e acrescentando quatro variantes Nenhum/Simples; novo Alinhamento vertical do marcador 238:1355 com seis variantes. Total confirmado **34 conjuntos / 274 variantes**. [Exemplos nos dois temas](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=249-17791). [Ledger e conferência](design-system/prototipo/numeracao-auditoria-ids.json).

A análise do desenho do marcador não encontrou consumo de DStrikeout, Spacing, Position, TextFill, TextOutline e FontFeatures na rotina inspecionada. Campo ou setter existente não comprova efeito; essas funções não ganham controles ativos fictícios. OpenType do texto continua separado do marcador pelo consumo na rotina de desenho. Correção: SerTextPr delega a CTextPr.ToJson e o JSON preserva FontFeatures; não existe a diferença de serialização anteriormente inferida. A revisão não modifica nem substitui o motor.

No navegador interno: sobrescrito no nível 1 → nível 2 → nível 1; Aplicar; subscrito posterior; Cancelar e reabrir restaurando o sobrescrito aplicado. Oito pontos de gravação e quatro de descarte incluem as oito propriedades novas dos nove níveis. A contagem estrutural é de 621 pares rascunho/aplicado por nome/tipo; não corresponde a 621 testes individuais. [Tela atual](design-system/prototipo/numeracao-auditoria-escuro.png), [compacto](design-system/prototipo/numeracao-auditoria-compacto.png), [componentes](design-system/prototipo/numeracao-auditoria-componentes.png). Capturas anteriores são históricas.

Catálogos finitos, valor efetivo real, tooltips acessíveis completos, teclado/foco, contraste, axe-core, DOCX, desfazer/refazer e preservação de listas importadas permanecem critérios da implementação. **Somente Figma e documentação foram alterados.**

## Fonte avançada do marcador · 24/10/2026

O cabeçalho Opções avançadas da fonte abre Formatação / Escritas / Recursos dentro da aba Numeração. A composição reutiliza os seletores, steppers, B/I, checkboxes e cabeçalho recolhível da biblioteca. A Aba7:77 foi refinada para seleção legível: altura40px, texto InterMedium e indicador3px. Os demais estados e IDs foram preservados. Os novos exemplos mantêm tokens, temas e componentes nativos editáveis: [Escritas270:2030](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=270-2030) e [Recursos270:3025](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=270-3025). Total34conjuntos/274variantes, sem criar conjuntos redundantes.

Escritas reúne quatro famílias e temas independentes, tamanho/B/I complexos, preferência de escrita, CS/RTL e idioma asiático. A origem fica no menu/tooltip; o ⋯ restaura cada propriedade ao texto. Recursos consulta o catálogo real da face por escrita e deixa explícita a ausência de efeito OpenType na rotina do marcador; ligaturas e efeitos não demonstrados permanecem somente leitura. A prévia lateral, largura de campos e rolagem única foram preservadas nas quatro telas. O contrato completo e as diferenças para produção constam na [auditoria existente](design-system/prototipo/numeracao-double-check-2026-10-24.md).

Correção técnica: WriterToJSON.SerTextPr chama CTextPr.ToJson(true); FontFeatures é preservado no JSON do nível. A limitação está no desenho sem shaping, não nesse transporte. Não substituir TextPr inteiro ao editar um slot: Ligatures não aparece no codec e pode se perder pela ponte atual. Exigir diferenças por folha sobre cópia nativa e validação documental na implementação.

Conferidos em apresentação troca1→2→1, Aplicar, Cancelar/reabrir, catálogo por face e reset de nova lista. [Escritas nos dois temas](design-system/prototipo/fonte-avancada-marcador-escritas.png), [Recursos nos dois temas](design-system/prototipo/fonte-avancada-marcador-recursos.png), [ledger](design-system/prototipo/fonte-avancada-marcador-ids.json). Somente Figma/documentação; revisão integral das outras abas ainda em andamento.

## Geral · refino da revisão integral · 24/10/2026

Os quatro painéis de Geral agora usam seções Identificação e Galeria e organização, com rolagem única e prévia lateral. Os componentes existentes de nome, catálogo, tipo e base foram reaproveitados; mensagens de erro e modos novo/cópia continuam no fluxo. Incluídos Próximo parágrafo, Mostrar na galeria e Prioridade, com valor próprio separado do padrão do documento. O ⋯ mostra origem/reset da galeria. Novo estilo limpa os metadados novos; Aplicar/Cancelar transportam seis valores/estados próprios nos oito caminhos de gravação e quatro de descarte.

Set_Next é nativo e tem histórico; o fluxo de Enter em Document.js19785..19825 usa apenas destino de parágrafo válido. O catálogo precisa gravar IDs, incluindo referência ao próprio ID quando criado. A API pública ApiStyle não expõe SetNext: essa capacidade exige uma integração nativa, sem simular a troca com observadores. qFormat é usado por IsExpressStyle; cabeçalhos, rodapés e textos de notas podem ser forçados pelo motor, exigindo controle indisponível com motivo nesses contextos. UiPriority é lido por stylespainter.js157/279. Não usar as amostras finitas do Figma como limites normativos.

Compatibilidade preservada mostra hidden/semiHidden/unhideWhenUsed somente para consulta. Há setters e codec, mas IsExpressStyle no caminho de galeria conferido não consulta essas flags. A explicação essencial evita prometer ocultação sem efeito. Na implementação, carregar os valores reais importados: Não definido é fixture, distinta de Não/Sim. Custom e StyleId pertencem à identidade; não são checkboxes tipográficos nem identificadores editáveis.

Biblioteca: sem novos conjuntos ou variantes; reutilizados Seção Livre, Caixa de seleção, Cabeçalho recolhível, seletores, botões e campos numéricos. [Exemplos por instâncias nos dois temas](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=289-2200). A caixa de seleção usa seu próprio rótulo, sem texto sobreposto. [Captura dos exemplos](design-system/prototipo/geral-refino-exemplos.png), [escuro](design-system/prototipo/geral-refino-escuro.png), [compacto](design-system/prototipo/geral-refino-compacto.png), [IDs e contratos](design-system/prototipo/geral-refino-ids.json).

Conferidos no navegador interno: próximo estilo Título1, galeria desligada e prioridade10 → Aplicar; alteração para Normal/galeria ligada/prioridade50 → Cancelar/reabrir restaurou os três valores aplicados. Próximo parágrafo some no tipo Caractere; erro de nome e aviso de cópia permanecem. Novo estilo vazio limpa galeria/prioridade; marcar e retornar ao padrão atualiza a origem no ⋯. Compatibilidade expande e rola mantendo a prévia fixa. A simulação não certifica DOCX, histórico, catálogos reais, acessibilidade integral ou posicionamento dinâmico de popups; estes continuam critérios de implementação. Nenhum código, serviço, dependência ou motor do aplicativo foi alterado.

Na continuidade da revisão, Parágrafo tem capacidades confirmadas ainda sem desenho: Bidi, SuppressLineNumbers e BeforeLines/AfterLines. CalculateBefore/After no snapshot consome Auto e linhas; o transporte JSON usado pela ponte omite Bidi e BeforeLines/AfterLines. Exigir diferenças por folha sobre cópia nativa. Porcentagem está no ramo DrawingML, sem efeito no cálculo Word conferido; alinhamento distribuído continua sem consumo demonstrado. Remover OutlineLvl volta ao nível da base, não força corpo: não habilitar essa escolha com promessa incorreta. Esses contratos estão na matriz; as telas de Parágrafo ainda não foram alteradas nesta etapa. A revisão integral continua aberta.

### Parágrafo: direção, linhas e herança — revisão de24/10/2026

[Parágrafo](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=59-2018) preserva a prévia lateral e os grupos aprovados. O novo componente [Direção do parágrafo](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=291-1289) tem8variantes (tema×LTR/RTL×normal/indisponível),68×32, ações32×32 e gap4. O selecionado usa indicador inferior além da cor. Biblioteca conferida:35conjuntos/282variantes. [Exemplos editáveis](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=295-16313).

Antes/Depois reutilizam os mesmos steppers96×32 para pt ou lin, com unidade escolhida no ⋯ de Espaçamento. Auto continua uma ação única, preserva o manual e o deixa indisponível. Direção e supressão de números de linha mantêm origem/reset no menu contextual; nível estrutural oferece1–9 e restauração da base, sem confundir ausência com Corpo do texto.

Os layouts1040×704 e760×640 usam uma rolagem de controles e prévia fixa. Read-only de compatibilidade preserva distribuído/percentuais, cujo efeito Word não está demonstrado. Os exemplos não substituem os masters: controles, tokens e ícones permanecem vinculados. Detalhes e limitações: design-system/prototipo/paragrafo-refino-ids.json e estado.json. Somente design; acessibilidade e efeito no documento seguem critérios de implementação.

### Tabulações: preenchimentos e origem — revisão de24/10/2026

A [aba Tabulações](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=59-2723) usa dois grupos com contorno, lista compactada sem lacunas entre paradas visíveis e prévia fixa à direita. Em1040×704, lista272/edição384; em760×640, lista168/edição256. Os campos permanecem simultaneamente acessíveis na janela menor.

O componente [Preenchimento de tabulação](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=299-1869) tem20variantes (cinco resultados×dois temas×normal/indisponível),176×32, botões32×32/gap4. Pontos, hífens, ponto médio, sublinhado e nenhum usam ícones; selecionado tem indicador além da cor. Heavy importado preserva seu valor e compartilha o resultado de Sublinhado. [Exemplos vinculados](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=307-2640). Biblioteca conferida:36conjuntos/302variantes.

O ⋯ reúne origem e operações. Remover a parada efetiva pode criar uma exclusão clear da base; restaurar a parada remove a definição própria e essa exclusão. Restaurar todas e remover todas têm efeitos distintos. Herança se resolve pela parada inteira na posição. A linha removida tem retorno individual. Decimal/Barra/Num e valores especiais continuam como metadados, sem conversão silenciosa. Detalhes em prototipo/tabulacoes-refino-ids.json.

**Pré-condição nativa:** a comparação CParaTab.IsEqual ignora Leader e pode fazer CStyle.Set_ParaPr descartar uma troca isolada de preenchimento. O componente registra a correção necessária na origem; não foi implementada. A simulação de Aplicar/Cancelar no Figma não comprova escrita documental. Teclado, tooltips por foco/ponteiro, contraste e axe-core seguem critérios da implementação.

### Acesso à fonte avançada da numeração · 24/10/2026

“Opções avançadas da fonte” abre inicialmente Formatação e desloca a rolagem do corpo até o grupo. Antes, abria Escritas abaixo da área visível, o que tornava os controles difíceis de encontrar. A navegação Formatação/Escritas/Recursos e a prévia lateral permanecem. Ajuste aplicado nos dois temas e tamanhos, sem novo componente nem alteração do aplicativo. Conferidos ao vivo: padrão claro e compacto escuro. Na aplicação, levar o foco ao título do grupo sem criar outra área de rolagem. [Evidência](design-system/prototipo/numeracao-fonte-avancada-acesso-claro.png).

## Idiomas por escrita · revisão de 24/10/2026

A aba Idioma reúne Latino, Leste asiático e Bidirecional em uma seção com linhas de 32px, espaço 12px, seletor 304px no tamanho padrão e 228px no compacto, além de ⋯ de 32px. Reutiliza Seção 7:209, Select 5:226, Botão 5:87 e Menu 7:121. O valor efetivo permanece no campo; origem e restauração individual ficam no ⋯. A prévia lateral e o corpo rolável único foram mantidos. [Exemplos editáveis e vinculados nos dois temas](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=321-18235).

Os três membros nativos de Lang são independentes. SetLanguage público edita apenas Val; EastAsia/Bidi dependem de alteração da folha na cópia nativa e confirmação por SetTextPr. Os 13 idiomas do protótipo são amostras; a aplicação precisa usar o catálogo completo do motor. O estado vinculado preserva o limite atual de integração, sujeito à revisão 06-007. Idioma não substitui a direção do parágrafo.

Conferidos no protótipo: seleção independente de Japonês/Hebraico mantendo o latino, Aplicar, reset individual, Cancelar/reabrir, troca de tema/estilo, linked e janela 760×640. [Contrato e evidências](design-system/prototipo/idiomas-escritas-conferencia-final.json). Sem implementação no aplicativo; persistência DOCX, teclado/foco e axe-core são critérios da aplicação.

## Fonte por escrita · janela fixa · revisão de24/10/2026

A aba Fonte ganha Básico / Escritas / Recursos. Escritas reúne quatro famílias, referências de tema, tamanho/B/I complexos, preferência de escrita, CS e RTL. Família efetiva fica no campo; origem e reset individual no⋯, inclusive quando o próprio valor é falso. As escolhas de fonte/tamanho são amostras do protótipo. Os controles preservam slots não editados e a família geral mantém o contrato nativo global.

O master Aba7:77 passou a usar larguraFILL no rótulo e indicador, corrigindo transbordamento em abas de96/188px e beneficiando as instâncias existentes. Não foram criados conjuntos redundantes. As seções usam contorno, linhas32px e espaço12px, corpo640×448 e prévia lateral. [Exemplos por instâncias, somente1040×704](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=340-3312). [Claro](design-system/prototipo/fonte-escritas-fixo-claro.png), [escuro](design-system/prototipo/fonte-escritas-fixo-escuro.png).

Aplicar/Cancelar/reabrir, fonteCS por tema, tamanho/B/CS/RTL, desligado próprio e troca global tiveram percursos representativos na versão fixa. Vinte pares de rascunho/aplicado estão nos quatro caminhos de confirmação e dois de descarte fixos. A simulação não comprova escrita documental, shaping, catálogos completos ou acessibilidade. A leitura nativa revelou pré-condição: Merge deHint ignora0 explícito. Validar e corrigir na origem antes da integração, sem mapearAutomática paraCS1. O contrato de vinculados06-007 e o catálogo por escrita continuam abertos. [Contrato, evidências e limites](design-system/prototipo/fonte-escritas-fixo-conferencia.json). Nenhum código do aplicativo foi alterado; Fonte/Básico, cores/efeitos, Bordas e Numeração ainda têm itens de revisão.

## Cores de tema e fundo do caractere · refino fixo de24/10/2026

Cor, Realce e Fundo do caractere têm campos152×32 em três colunas, com origem/reset no⋯. A nova paleta340×342 tem16referências de tema, variação, RGB e HEX. Nenhum é uma definição explícita e continua distinto de herdado. Referências de tema não são convertidas emRGB. [Amostra de cor](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=349-1324) tem6variantes; [Paleta](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=349-1629) tem4variantes tema/contexto. Novos componentes usam tokens e campos/botões existentes; sem alterar dimensões/variantes deCor7:94. Biblioteca38conjuntos/312variantes. [Exemplos vinculados](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=354-3484).

Tema+25% e fundo separado tiveram Aplicar e Cancelar/reabrir conferidos na janela fixa escura; a prévia lateral respondeu. HEX e variações são amostras finitas do protótipo. Tooltips por amostra, seleção dinâmica na grade, estados visuais de vinculados e herança/cargas completas permanecem em revisão. Bordas/Numeração ainda precisam adotar a paleta após contratos próprios. [Captura da Fonte](design-system/prototipo/fonte-cores-fixo-escuro.png), [exemplos](design-system/prototipo/paleta-cores-exemplos.png), [contrato e pendências](design-system/prototipo/fonte-cores-fixo-conferencia.json). Somente Figma e documentação.

### Paletas: seleção, tooltip e indisponibilidade ·24/10/2026

O componente Cor (7:94) agora tem12 variantes: tema×valor×Normal/Foco/Indisponível. O padrão Normal e os IDs dos quatro originais foram preservados; biblioteca com 38 conjuntos e 320 variantes. As 96 amostras das quatro paletas usam variantes de seleção ligadas a variáveis nativas do Figma, com contorno e marca além da cor. Tooltip apresenta nome e tema/RGB pelo ponteiro. Variação fica indisponível em RGB/Automática/Nenhum. A disponibilidade é recalculada na entrada de Fonte; origem permanece consultável em vinculados. Os menus normal e vinculado têm composições próprias para evitar sobreposição de linhas na apresentação.

Conferidos na janela fixa escura: seleção de Ênfase 1, tooltip, troca para RGB e variação indisponível; catálogo Título vinculado, entrada cinzada, edição bloqueada e menu de origem legível. A guarda em commands.js:286 comprova uma restrição de integração; o contrato completo do par e a coerência do restante de Fonte permanecem abertos em06-007. Foco por teclado, contraste/axe-core e efeitos documentais são critérios da implementação. [Evidências](design-system/prototipo/paletas-estados-conferencia.json). Somente Figma e documentação.

### Recursos de fonte e notas da auditoria ·24/10/2026

Consultar fonte separa consulta por escrita da edição da família. As quatro ligaturas ficam num grupo com origem/reset no⋯, sem duplicar liga/dlig no catálogo. Campos enumerados mostram a opção efetiva; rótulos e menus de alternativas de caractere em português. [Grupo reutilizável](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=374-16713): dois temas×Normal/Indisponível. Tachado/Caixa/Barra de formato também ganharam indisponibilidade, preservando os IDs/defaults normais. Biblioteca atual:39 conjuntos/352 variantes.

Entrada/carregamento e Contextuais conferidos na apresentação escura. O alvo estrutural de Aplicar está correto; a observação de retorno a Parágrafo ocorreu sem isolamento das transições seguintes. Conferência controlada do percurso ainda pendente; Cancelar/reabrir, consulta por escrita e vinculados ainda não declarados aprovados. [Contrato e limites](design-system/prototipo/fonte-recursos-fixos-conferencia.json). Somente Figma/documentação, versão fixa1040×704 com prévia lateral.

Retirado de Parágrafo, nos dois temas fixos, o bloco “Compatibilidade preservada” com três selects desativados e texto da investigação. As questões07-018/022/023 continuam na matriz; não foram descartadas da auditoria nem convertidas em funcionalidades. Notas internas ficam na especificação. [Registro](design-system/prototipo/paragrafo-notas-fora-da-interface.json).


## Bordas e fundo · revisão fixa de 24/10/2026

A composição 1040×704 mantém a prévia lateral e separa Bordas/Fundo na mesma janela. Bordas reúne o seletor espacial dos cinco lados, a escolha independente do lado em edição, o traço por ícones e as medidas. A origem e a restauração pertencem ao lado inteiro. O resumo Cor base abre o mesmo editor de fundo.

O componente [Fundo e sombreamento](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=390-17157), de 592×416, tem quatro variantes: Claro/Escuro × Cor/Nenhum. Duas cores independentes e 25 densidades representam os efeitos do consumidor Word. Os 37 valores nativos incluem tramas que esse caminho reduz à mistura uniforme; editar somente uma cor deve conservar o enum importado. Contorno e marca de seleção são separados da amostra, para que mudar de estado preserve a cor. A biblioteca mantém 40 conjuntos e 356 variantes.

A [paleta compartilhada](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=349-1629) foi aplicada às três cores, nos dois temas. A referência de tema e a luminosidade ficam separadas do RGB resolvido. HEX e luminosidades no Figma são escolhas demonstrativas; a aplicação terá entrada real. Sem fundo é valor próprio; Usar preenchimento herdado fica no ⋯. Densidades e cor do sombreamento ficam indisponíveis sem fundo; a segunda cor também fica indisponível a 0%.

[Exemplos completos](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=399-4584): [claro](design-system/prototipo/fundo-fixo-refino-final-claro.png), [escuro](design-system/prototipo/fundo-fixo-refino-final-escuro.png) e [bordas](design-system/prototipo/bordas-fixo-refino-final-claro.png). Conferidos ao vivo: tema +25% em um lado, duas referências de tema na mistura de 50%, Sem fundo, reativação da cor base, alternância 0→50→0→50 e seleção de RGB vermelho sem alterar sua amostra.

O transporte dos 14 campos de tema foi lido nos seis caminhos de confirmação/descarte. Isso não comprova o percurso completo, o carregamento de outros catálogos nem a persistência documental. A cópia nativa precisa preservar referências e modificadores não editados; o SetShd público simplificado não cobre as duas cores independentes. Nil sobre Shd herdado exige reprodução e eventual correção na implementação. O teto de 6 pt pertence à integração vigente; o limite equivalente do motor ainda não foi demonstrado. [Contratos, fontes e pendências](design-system/prototipo/bordas-fundo-fixo-conferencia.json).

Somente Figma e documentação. A revisão integral permanece aberta em Fonte, Parágrafo contextual, Numeração e reconciliação dos demais contextos.


## Numeração: início desta lista e origem de B/I · 24/10/2026

O campo principal passa a se chamar Início do nível. No grupo Sequência, [Início específico da lista](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=423-17845) permite ativar um inteiro próprio; desligar restaura o início do nível. Zero permanece distinto de ausência. O grupo mantém a altura de 84 px, com duas colunas de 316 px separadas por 16 px. Marcadores deixam o controle indisponível sem apagar a definição importada.

O componente de 316×32 tem oito variantes: tema × próprio × disponibilidade. Reutiliza a marca de Checkbox e o Campo numérico. O rótulo fica separado da marca para permanecer estável ao alternar no protótipo; a implementação usará Checkbox/Label reais do Base UI. [Oito estados editáveis](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=431-20850), [captura](design-system/prototipo/numeracao-inicio-estados-exemplos.png). Biblioteca conferida pelos IDs do manifesto: 41 conjuntos e 364 variantes.

B/I mostram o valor efetivo. Origem e estado próprio ficam no tooltip; B/I/U aparecem primeiro no menu de restauração. A fixture distingue negrito false próprio de negrito herdado true e permite restauração individual. Os 18 bits de origem usados no Figma são simulação: no documento, undefined representa ausência e false é definição válida. A entrada em Numeração recalcula os estados do exemplo; o aplicativo precisará resolver o TextPr do contexto real.

Retirados os selects de investigação e o grupo Efeitos preservados da fonte avançada, nos dois temas fixos. As propriedades continuam no estudo; o catálogo da fonte permanece uma consulta. O idioma asiático foi aproximado dos demais recursos da escrita complexa.

StartOverride e Start são independentes. O reset nativo usa -1 e conserva os demais overrides. A ponte bloqueia esse sentinel; os caminhos de cópia ignoram um override apenas de início, e a escrita de nativeLevels precisa distinguir esse caso de uma definição completa de nível. São pré-condições de integração, sem alteração do motor nesta etapa.

Conferidos no protótipo escuro: abertura/rolagem de Sequência, ativação pelo texto, rótulo estável, zero próprio, restauração para o início do nível e reset B/I. Os oito estados estáticos foram inspecionados nos dois temas. A prévia do protótipo ainda representa o modelo e não acompanha o novo StartOverride; a aplicação deverá usar o contador nativo. Transação completa, DOCX, foco, teclado e axe-core continuam critérios da implementação. [Contrato, fontes e pendências](design-system/prototipo/numeracao-refino-fixo-conferencia.json). Somente Figma e documentação; a revisão integral permanece aberta.


## Fechamento contextual — 25/10/2026

A referência atual é [revisao-final-e-repasse.md](design-system/prototipo/revisao-final-e-repasse.md). Mantém-se exclusivamente o conceito fixo 1040×704, com prévia lateral, em Claro/Escuro. O componente 390:17157 expõe Título#441:0 e atende parágrafo, caractere e marcador; exemplos dos dois últimos contextos estão no nó 472:22398. A biblioteca continua com 41 conjuntos e 364 variantes; foram reutilizadas as variantes existentes. Sem fundo e densidade zero têm estados distintos.

Numeração ganhou cores de tema/luminosidade por nível, opção explícita de desvincular estilo e composição contextual de Parágrafo/Tabulações/Bordas/Fundo. A regra própria do próximo parágrafo pertence ao estilo e foi excluída da composição do nível. Os grupos técnicos de compatibilidade foram removidos de Geral e Tabulações fixos, mantendo os dados no estudo. Os últimos IDs e capturas estão no manifesto e no contrato numeracao-refino-fixo-conferencia.json.

A matriz conserva 475 IDs e todos os seus valores foram comparados entre JSON/CSV. Ela distingue os recursos das sete abas, as 88 entradas de tabela que precisam de desenho próprio e contextos de documento, conteúdo, campos internos e suporte ainda não demonstrado. Não interpretar a contagem como 475 controles homologados. A aplicação e seus testes documentais pertencem à candidata de testes.


## Painel lateral de estilos · proposta de 26/10/2026

Nova página [04 · Painel lateral de estilos](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=496-3), no mesmo arquivo. Refina o painel de navegação de estilos; o escopo da janela de edição de 1040 × 704 permanece separado. Proposta em avaliação, sem aplicação no programa.

Tipo representado por ícone Fluent UI, com texto somente na ajuda contextual e no nome acessível. Largura proposta de 320 px, amostra de 280 px, linhas de 48 px, ícones de 20 px, ações de 32 px, margens de 12 px. Busca/cabeçalho fixos; Grupos e Lista preservados. Marca de seleção complementa a cor; foco tem estado próprio. Prévia limitada visualmente a 22 px e superfície independente para as cores do documento.

Criada a família [Item de estilo lateral](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=495-2381), com 12 variantes e propriedades Nome/Tipo; ícones novos importados da dependência Fluent UI instalada. Reutiliza cores, medidas e botões locais. Componentes anteriores não foram alterados; nenhuma instância anterior depende da nova família. [Estados e ações](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=496-557).

[Referência, matriz funcional e critérios para aplicação](design-system/painel-lateral/README.md); [IDs e verificações](design-system/painel-lateral/figma-ids.json). A captura de origem é atual; verificações de teclado, contraste calculado, leitor de tela, axe-core e persistência pertencem à implementação.


### Revisão do painel lateral · hierarquia, grupos e seleção

Na mesma prancha, os grupos passam a ter superfície mais marcada e área44px, com nome, chevron e ⋯ dentro da borda. Estilos em cartões52px, cinza mais suave e recuo8px; tipo e opções à direita. Todos os ⋯ terminam na mesma coluna, inclusive no foco. Estilo em uso por fundo/contorno/marca/faixa3px; removida a descrição No parágrafo atual. Hover no bloco inteiro, sem retângulo independente da prévia.

Família nova Cabeçalho de grupo lateral (509:2655, quatro variantes); a família Item de estilo lateral mantém os IDs e12variantes. Resumo fixo experimental descartado. Atualizadas somente as instâncias do painel. Capturas anteriores são históricas. [Proposta vigente](design-system/painel-lateral/proposta-revisao2-2026-10-26.png), [estados](design-system/painel-lateral/estados-revisao2-2026-10-26.png) e IDs no manifesto. Somente design; aplicação e verificações documentais continuam pendentes.


### Painel lateral · ajuste de chevron e tons

Revisão3 na mesma prancha: chevron6px após o texto do grupo,⋯fixo na direita. Corrigida a inversão no tema escuro: grupo#333333 e cartão normal#505050. No claro, grupo#e8e8e8 e cartão#f5f5f5. Seleção preservada. Componentes locais e instâncias atualizados, sem alterar componentes de outras telas ou o aplicativo. Capturas vigentes em painel-lateral/proposta-revisao3-2026-10-26.png e estados-revisao3-2026-10-26.png; anteriores são histórico.

## Notas de rodapé e de fim · proposta de 26/10/2026

Nova página [05 · Notas de rodapé e de fim](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=533-25909). Diálogo documental de 760 × 579 px para substituir Definições de Notas. Duas abas, configurações à esquerda e prévia à direita. Preserva localização, cinco formatos nativos, marca personalizada, início, reinício, Documento inteiro/Seção atual e Inserir/Aplicar/Cancelar. Conversão, navegação e exclusão permanecem no menu Referências.

Acrescenta Pontuação e Espaçamento independentes; Tabulação na unidade ativa do documento (cm ou pt), desde a margem esquerda do texto, habilitada apenas com Tabulação. Exemplo proposto: ponto + tabulação em 0,75 cm; o padrão compatível continua sem pontuação + espaço. A chamada no corpo permanece intacta. As propriedades nativas seguem o alcance escolhido; os novos separadores são propostos para novas notas, sem reescrever conteúdo existente. A integração da preferência e da parada personalizada ainda precisa implementação e validação documental.

Família local Configurações de notas (533:25908), oito variantes em Claro/Escuro, com instâncias das abas, seletores, campos e botões existentes. Nenhum mestre compartilhado anterior foi alterado. Estados: rodapé com tabulação, fim com tabulação, espaço e marca personalizada; listas dos seletores e erro de tabulação no nó536:1482. Inspeção visual das oito variantes e das listas nos dois temas. Regras de teclado, foco, unidades, preservação e Aplicar/Cancelar estão anotadas fora da interface no nó533:26941.

Evidência da capacidade nativa: `../../analises/notas-sufixo-20261026/manifest.json`; fontes e registro de composição em `../../analises/notas-design-20261026/`. Tabulação personalizada tem contrato local ApiParaPr.SetTabs em twips, mas ainda não foi validada como preferência automática de novas notas. Somente Figma e documentação; não aplicado ao programa. Proposta sujeita à revisão do usuário.

Unidade das notas — decisão humana de26/10/2026: o campo e a prévia seguem a unidade de medidas do documento (cm/pt), sem seletor próprio. Converter somente a apresentação, preservando distância e precisão interna. Exemplos em0,75cm e≈21,26pt nos dois temas; substituída a proposta de incremento fixo emcm pelo padrão do controle de medidas do documento.


## Painel lateral · estados e interações

Protótipo do recorte entregue em26/10: hover, pressionado, foco persistente, seleção, grupos recolhíveis, menus ancorados, bloqueio de ações indisponíveis e fechamento/reabertura. Percursos representativos conferidos nos dois temas. [Especificação e limites](design-system/painel-lateral/README.md#protótipo-de-interações--26102026), [IDs](design-system/painel-lateral/prototipo-interacoes-ids.json). Foram criadas famílias locais de controles para preservar as outras páginas. Sem alteração no aplicativo; validação DOM e documental permanece na implementação.

### Notas · protótipo interativo final

[Apresentação interativa](https://www.figma.com/proto/qVq7OzPrIS97ITDx0TVAfg?node-id=558-2212&page-id=533%3A24889&starting-point-node-id=558%3A2212&scaling=min-zoom&content-scaling=fixed&hide-ui=1). Entrada558:2212; família interativa558:2738, quatro variantes de classe/tema. Os oito estados estáticos permanecem como referência. A família interativa reutiliza os controles existentes e acrescenta vínculos de rascunho/aplicado por classe,36menus, prévia dinâmica e telas de resultado.

Verificados na apresentação: seletores, setas, pontuação, espaço/nenhum/tabulação, zero inválido com bloqueio dos comandos, marca personalizada, Aplicar/reabrir, Cancelar/X, Inserir simulado e reinício. Conversão1cm →28,35pt →1cm preservou a posição. Claro/Escuro conferidos. O protótipo usa início1–9, seis posições e três marcas como exemplos, sem impor esses limites ao programa. Teclado livre, a11y completa e persistência documental continuam no contrato de implementação. Evidências em../../analises/notas-design-20261026/interativo/ e registro prototipo-final.json. Somente Figma e documentação.


## Caractere · hipótese visual de 26/10/2026

Hipótese para avaliação, na página [06 · Caractere — hipótese](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=581-17666). Mesma janela, cor vermelha própria e demais atributos acompanhando o parágrafo; resumo Define: cor. [Claro](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=581-17667), [Escuro](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=581-18005) e [menu Formato](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=581-18343). Reutiliza instâncias locais; originais e componentes principais preservados. Proposta estática, ainda sem adoção global, base de caractere e demais subabas pendentes. Prévia ilustrativa de 10/14 pt. Somente Figma e documentação; nenhum código do aplicativo alterado. IDs e limites em characterHypothesis20261026 no manifesto.


### Caractere · alinhamento dos menus de opções

Nova família local [Cabeçalho de propriedade com opções](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=588-2517), quatro variantes Tema × Contexto e rótulo editável. A ação de herança aparece em Caractere; Parágrafo conserva apenas o rótulo. Botão32×32 à direita do respectivo grupo, na mesma linha do rótulo. Popup4px abaixo, bordas direitas coincidentes; submenu4px na lateral, primeira linha alinhada. Margem8px à janela e inversão por falta de espaço são critérios para implementação.

Aplicado na hipótese, nos temas Claro/Escuro: [Formato](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=581-18343), [Tachado](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=591-601) e [Caixa](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=591-848). Seletores, campos e paletas usam a própria opção de origem; não recebem⋯duplicado. Nove limites de cabeçalho/botão conferidos estruturalmente e capturas das cinco telas inspecionadas. Ligações de navegação gravadas; valores, teclado e posicionamento dinâmico não homologados. Demais componentes e telas anteriores preservados. Sem alterações no aplicativo.


### Implementação autorizada na candidata — 26/10/2026

O conceito de Caractere e o cabeçalho588:2517 foram implementados na janela `d345d2b1975e7319` da instância única de testes, com Parágrafo sem ações de herança por campo, controles de origem em Caractere e menus Formato/Tachado/Caixa sempre visíveis. As referências acima continuam sendo o histórico do desenho; as indicações antigas de hipótese/nenhum código alterado não descrevem mais o estado da candidata. Não houve adoção automática para Tabela, Numeração, marcador ou editores de nível.

O diálogo de notas foi integrado na revisão `ca122ef6b0d73227`, com rascunhos, unidade do documento e preferências nativas para novas notas. A candidata aguarda aceite visual; produção permanece sem promoção. Arquivos, SDK, testes, capturas e limites estão no [registro de integração](integracao-arquivos.md) e em `validation/styles-notes-20261026/candidate-manifest.json`.


## Numeração e tabela · conceito interativo

[Prancha 07 · Numeração e tabela](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=602-2). Quatro telas de 1040 × 704 px em Claro/Escuro e entrada interativa 605:1473. Numeração com edição por nível e atributos do marcador independentes, acompanhando o texto ou próprios. Tabela com padrão geral e exceções por área; restaurar atributo/área preserva as outras escolhas. Prévia, menus ancorados e rascunho/aplicado separados. Reutiliza os controles existentes e acrescenta somente célula ilustrativa local 605:3.

[Contrato, cobertura e limites](design-system/numeracao-tabela/README.md), [IDs e evidências](design-system/numeracao-tabela/figma-ids.json). Recorte representativo; não promove toda a matriz de tabela/numeração. Somente Figma e documentação. Aplicação, teclado, acessibilidade e validação documental permanecem pendentes.

Complementação posterior de numeração: componente de painéis 646:2827 (21 variantes por tema), prévia 641:1295, fonte avançada e recursos por face, sequência/posição e parágrafo contextual. As interações foram gravadas nos dois temas; opacidade corrigida e 14 percursos conferidos no player. A última gravação de seleção única de nível, alinhamentos compactos e restauração isolada de borda não foi confirmada após expiração da edição do Figma. Revisão ainda em validação, conforme o registro de complementação no contrato.

## Parágrafo · atualização solicitada em 28/10/2026

**Conceito e candidata aprovados pelo usuário; promoção para produção concluída em28/10/2026.** Conferidos o fonte atual `extensions/style-editor/ui/src/ParagraphPanel.jsx`, o registro de integração da candidata e a captura `validation/hyphenation-style-20261028/final-option.png`. A opção mencionada pelo usuário é **Não hifenizar** (`SuppressAutoHyphens`), já presente em Quebras e fluxo na candidata de testes. O registro relata verificação documental da candidata; esta conferência de design não repetiu esses testes nem promoveu a funcionalidade para produção.

Atualizados os quadros existentes [Claro 59:242](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=59-242) e [Escuro 59:2018](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=59-2018), mantendo 1040 × 704 e a prévia lateral. **Quebras e fluxo** agora reúne nove opções:

1. Manter com o próximo.
2. Manter linhas juntas.
3. Controlar viúvas e órfãs.
4. Quebra de página antes.
5. Não hifenizar.
6. Suprimir números de linha.
7. Próximo sem recuo inicial — rótulo encurtado da regra existente de próximo parágrafo sem recuo na primeira linha.
8. Não espaçar mesmo estilo — rótulo encurtado de Não espaçar parágrafos do mesmo estilo.
9. Ignorar espaçamento seguinte — nome confirmado na candidata; mantém a medida Depois e impede sua edição enquanto a regra está ligada.

Os rótulos precisam caber em uma linha, mantendo a tipografia existente; nomes completos e distinções funcionais ficam na ajuda contextual. Não confundir Manter com o próximo com a regra de recuo do próximo parágrafo. Não hifenizar suprime a hifenização automática; desligar permite a hifenização somente quando ela está habilitada no documento. Preservar herança e restauração da base representadas na candidata.

Removido o grupo Parágrafo seguinte, com seu controle transferido para o fluxo. A regra de mesmo estilo também foi transferida. Na revisão visual seguinte, a pedido do usuário, foram removidos os botões de três pontos de Quebras e fluxo e Espaçamento, além da linha inteira de Direção. A unidade de Antes/Depois deve seguir a configuração geral do documento; não há troca de pontos/linhas neste grupo. Esse é o contrato de design, sem alteração na implementação da candidata.

Composição final nos dois temas: Alinhamento e recuos com 204 px de altura; Espaçamento em y=216, com 168 px, somente Antes/Depois/Entre linhas. Quebras e fluxo mantém 374 px e linhas de 36 px. As duas colunas têm 384 px de altura e alinhamento superior explícito, com intervalo horizontal de 16 px. Estrutura ocupa a faixa horizontal de 672 × 92 px abaixo das duas colunas, em y=396; o seletor e seu botão próprio ficam alinhados à direita. Há 12 px entre as seções verticais e 8 px abaixo da faixa. O conteúdo total tem 496 px, cabendo integralmente na área existente, acima do rodapé. Mantidos 1040 × 704, prévia lateral e rodapé fixos. Exportações nativas PNG dos dois quadros foram inspecionadas: [claro](design-system/prototipo/paragrafo-fluxo-claro-20261028.png) e [escuro](design-system/prototipo/paragrafo-fluxo-escuro-20261028.png). Todos os rótulos estão em uma linha, sem corte dos controles ou sobreposição.

Excluídos pela interface os 695 quadros compactos encontrados, incluindo telas e sobreposições exclusivas. A busca por Compacto, com filtro Quadro / Grupo e escopo Todas as páginas, retornou Nenhum resultado. Componentes compartilhados, como o interruptor de 31 × 18 px, continuam sendo controles do conceito fixo. Registros e capturas compactas anteriores são históricos; seus links de quadros excluídos não descrevem a entrega atual. As tentativas anteriores pelo MCP expiraram; a gravação desta revisão foi feita pela UI normal.

**Limite da entrega:** Não hifenizar e Ignorar espaçamento seguinte estão representados visualmente por instâncias existentes do interruptor; o vínculo de visibilidade com a regra de mesmo estilo e a interação copiada foram removidos. As interações específicas dessas duas opções permanecem pendentes. Os percursos existentes não foram revalidados integralmente nesta revisão visual. Nenhum código do aplicativo foi alterado.


Aplicação do conceito em28/10/2026: ver registro de integração e validation/paragraph-flow-20261028/result.json. Esclarecimento posterior do usuário substitui a menção acima a pontos/linhas: usar exclusivamente a unidade geral já permitida pelo sistema (cm,pontos,polegadas), sem criar ou alterar configurações. A candidata lê essa preferência nativa; não há seletor local em Espaçamento. Os controles de Não hifenizar/Ignorar espaçamento seguinte estão ligados às propriedades reais existentes no aplicativo; os limites de interação no Figma continuam históricos daquele protótipo.


## Fonte · abas laterais e polimento de 28/10/2026

Conceito aplicado aos quadros existentes de Fonte, aguardando aprovação visual: [Básico claro 47:3](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=47-3), [Básico escuro 59:1795](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=59-1795), [Recursos claro 59:755](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=59-755) e [Recursos escuro 59:2529](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=59-2529). Escritas continua sendo um estado interno dos quadros de Básico. Mantidos os diálogos de 1040 × 704 px.

Básico, Escritas e Recursos da fonte passam para a lateral esquerda, em x=24/y=144, com três itens de 140 × 40 px e intervalo de 4 px. Criado na biblioteca o componente [ONLYOFFICE / Aba lateral 843:31250](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=843-31250), com Selecionada Sim/Não, Tema Claro/Escuro e rótulo editável. Indicador vertical de 3 px, texto alinhado à esquerda e seleção com ui-accent-soft. Reutiliza as variáveis e a tipografia existentes; a aba horizontal compartilhada permanece disponível para as abas principais.

Básico e Escritas usam conteúdo em x=176/y=144, área de 568 × 496 px e prévia em x=764/y=184, com 252 × 380 px. O corpo útil tem 524 px. Recursos preserva o catálogo e sua tipografia com 592 px de largura, em x=200/y=224 e 416 px de altura; a prévia fica mais estreita, com 200 × 380 px em x=816/y=184. As quatro telas de carregamento/erro também receberam abas laterais, prévia menor, cabeçalho e alinhamento do estado de aplicação.

Polimento solicitado em seguida: Formato reúne somente negrito, itálico e sublinhado, com recorte e raio de 6 px; o novo grupo Posição reúne sobrescrito e subscrito. Os cinco botões têm 32 × 32 px, com glifos existentes de 20 × 20 px centralizados. A composição usa os componentes interativos de base e os ícones existentes em contêineres locais, sem alterar os masters compartilhados com outros menus. Tachado e Caixa continuam em grupos próprios. Espaçamento e Deslocamento ficam em duas composições equivalentes, com rótulo à esquerda e campo numérico alinhado à direita. Cor, Realce e Fundo do caractere têm seletores de 164 px; removidos seus botões de três pontos. Os controles internos de Escrita complexa foram ajustados para caber sem recorte.

Conferidos visualmente no player: Básico, Escritas e Recursos nos dois temas, navegação pelas subabas e troca de tema. [Exportação nativa do Básico claro](design-system/prototipo/fonte-lateral-basico-claro-20261028.png). Capturas completas da revisão: [Básico claro](design-system/prototipo/fonte-lateral-basico-claro-player-20261028.png), [Básico escuro](design-system/prototipo/fonte-lateral-basico-escuro-player-20261028.png), [Escritas claro](design-system/prototipo/fonte-lateral-escritas-claro-player-20261028.png), [Escritas escuro](design-system/prototipo/fonte-lateral-escritas-escuro-player-20261028.png), [Recursos claro](design-system/prototipo/fonte-lateral-recursos-claro-player-20261028.png) e [Recursos escuro](design-system/prototipo/fonte-lateral-recursos-escuro-player-20261028.png).

Limite: revisão de design no Figma. Menus auxiliares, teclado, foco e acessibilidade não foram revalidados integralmente. Nenhum código do aplicativo foi alterado nesta revisão. Registros anteriores de Fonte permanecem históricos; os quadros acima são a referência atual para este conceito.


Refinamento posterior de ordem: nos dois temas de Fonte Básico, **Cor, Realce e Fundo do caractere ficam acima; Espaçamento e Deslocamento são a última faixa**. Rótulos de cor em y=216 e seletores em y=240; medidas com rótulos em y=328 e campos em y=320. Mantidas as dimensões dos controles, os separadores e a área total. Conferência visual: [claro](design-system/prototipo/fonte-cores-acima-claro-20261028.png) e [escuro](design-system/prototipo/fonte-cores-acima-escuro-20261028.png). As capturas de Básico da revisão anterior documentam a ordem histórica.


Refinamento de Parágrafo: acrescentada uma única linha de 304 × 1 px entre **Suprimir números de linha** e **Próximo sem recuo inicial**, sem título adicional. A linha fica em x=12/y=257 na coluna de fluxo; as três opções especiais passam a y=264/300/336. O contorno de Quebras e fluxo foi ampliado de 374 para 384 px, alinhando sua base à de Espaçamento (y=216 + 168 px), nos dois temas. Estrutura e dimensões gerais preservadas. Conferência visual: [claro](design-system/prototipo/paragrafo-separador-especiais-claro-20261028.png) e [escuro](design-system/prototipo/paragrafo-separador-especiais-escuro-20261028.png). Este refinamento altera somente o Figma e sua documentação.


## Limpeza de conceitos obsoletos · 29/10/2026

Por solicitação explícita do usuário, foram excluídas efetivamente a página de hipótese de Caractere (`581:17666`), as telas antigas de Numeração da página 03 (`59:1406`, `59:3157`) e a geração antiga da página 07 (`605:9`, `605:760`), com os quadros técnicos e sobreposições exclusivos identificados. Os componentes exclusivos `646:2827` e `641:1295` saíram da prancha. A linha do cenário de lista importada que apontava às telas removidas (`130:6340`) também foi excluída. As referências anteriores a esses desenhos são históricas.

Fonte e Parágrafo atuais permanecem na página 03. Tabela e seus fluxos foram preservados na página `602:2`, renomeada para **06 · Tabela**. A Numeração interativa vigente permanece no arquivo `nN4rn1IfcuDneUfxdqdUQ0`; a proposta lateral isolada e a aplicação aos 42 painéis continuam sendo um trabalho distinto. A busca por compactos já estava vazia antes desta limpeza. As buscas Numeração, marcador e marker ficaram vazias na página 03 após a remoção dos elementos identificados.

Conferidos no player a entrada pelo launcher `130:6239`, Geral, Parágrafo com separador/alinhamento e Fonte com suas abas laterais. Capturas: `prototipo/limpeza-paragrafo-player-20261029.png` e `prototipo/limpeza-fonte-player-20261029.png`. Esta limpeza não altera o aplicativo nem constitui validação individual de todos os controles do protótipo.

Os atalhos de Numeração em 18 telas preservadas foram encaminhados ao player vigente no arquivo de trabalho, em lugar do destino excluído. A abertura desse player foi observada após a atualização e capturada em `prototipo/limpeza-link-numeracao-player-20261029.png`. Essa navegação entre demonstrações não transfere rascunhos ou propriedades entre os arquivos. A entrega permanece aberta no player de Parágrafo da biblioteca principal.


## Fonte única em ilhas · 29/10/2026

Substituído o conceito anterior nos próprios quadros **47:3 / 59:1795**, sem nova prancha alternativa. As três subabas e a interface de Escritas foram retiradas. Recursos foi integrado à mesma coluna de edição; os quadros exclusivos antigos e suas sobreposições foram excluídos. As referências e capturas de Fonte lateral acima são históricas.

A Fonte reúne cinco ilhas com contorno e cantos arredondados, seguindo Parágrafo: **Família e formato** (incluindo Posição, Tachado e Caixa), **Cores**, **Espaçamento e deslocamento**, **Recursos da fonte** e **Outros recursos da fonte**. Os controles de origem/herança e seus menus exclusivos foram retirados da Fonte, inclusive do editor de fundo do caractere. Os cinco controles de formatação conservam os vínculos interativos originais, com botões de 32 px e glifos de 20 px.

Janela preservada em 1040 × 704 px. A coluna usa 624 × 496 px em (24,144), com rolagem única e catálogo em auto-layout vertical nativo; a prévia fixa cresceu para 320 × 420 px em (696,184), com 32 px internos e 48 px entre seu contorno e o conteúdo à esquerda. As três primeiras ilhas têm alturas 164/92/64 px e intervalos de 12 px. Recursos começa em y=356, com ilha de ligaturas de 124 px e catálogo seguinte em outra ilha.

A família de ligaturas `374:16713` foi ajustada nos quatro estados. O editor de fundo `390:17157` recebeu a propriedade booleana `Exibir origem#898:0`, verdadeira por padrão e falsa apenas nas duas instâncias de Fonte. A família genérica de abas laterais permanece disponível na biblioteca, sem instâncias nesta Fonte.

Conferidos no player os temas claro/escuro, negrito com atualização da face, Aplicar, rolagem até Outros recursos e editor de fundo sem origem. A prévia e o rodapé permanecem fixos. [Captura clara](design-system/prototipo/fonte-ilhas-claro-20261029.png), [escura](design-system/prototipo/fonte-ilhas-escuro-player-20261029.png), [outros recursos](design-system/prototipo/fonte-ilhas-outros-recursos-20261029.png) e [registro de conferência](design-system/prototipo/fonte-ilhas-conferencia-20261029.json).

Somente Figma e documentação; esta revisão aguarda aprovação visual. A candidata `c10e1f46a25220c6` contém a Fonte lateral anterior. A implementação desta revisão está pendente, assim como sua validação documental e de acessibilidade. Retirar opções de outras escritas da interface não autoriza apagar propriedades nativas de documentos importados.

## Editor de estilos consolidado · 29/10/2026

Referência vigente: uma entrada **Editor de estilos** na página **03 · Protótipo de estilos** (`47:2`) da biblioteca principal, abrindo Geral claro (`59:425`). [Protótipo consolidado](https://www.figma.com/proto/qVq7OzPrIS97ITDx0TVAfg/ONLYOFFICE?node-id=59-425&starting-point-node-id=59%3A425&scaling=min-zoom&content-scaling=fixed&hide-ui=1). Documento, Painel lateral e Notas mantêm seus fluxos próprios. A Tabela é um contexto selecionável pelo cabeçalho do próprio editor.

Preservados Fonte em cinco ilhas e Parágrafo com os refinamentos mais recentes. Os dez botões de Formato/Posição da Fonte têm raio de 6 px. Numeração está nos quadros `903:12915` / `903:14285`, com os 42 painéis de 524 px do conjunto `903:15870`, prévia de 252 px e três divisões laterais. O componente compartilhado Aba lateral (`843:31250`) mantém 140 × 40 px; seu texto preenche os 113 px internos e pode quebrar linha com centralização vertical.

Em **Sequência e posição**, a navegação interna saiu da lateral: **Sequência** e **Posição e tabulação** usam a família horizontal existente (`7:77`) no topo do conteúdo, em 260 × 40 px, com 4 px de intervalo. Os três estados foram ajustados nos dois temas, com menus reancorados e paginação acima do rodapé. Ações e opções foram preservadas. [Claro](design-system/prototipo/editor-unico-sequencia-claro-20261029.jpg) e [escuro](design-system/prototipo/editor-unico-sequencia-escuro-20261029.jpg).

O menu compartilhado de estilos (`923:7929`) reúne Corpo de texto, Lista editorial, Lista de títulos e Tabela editorial. A entrada de Numeração vai diretamente aos quadros 903:12915/903:14285; a atualização derivada existente ocorre em nove blocos de até 120 ações na própria janela, sem passar por quadros vazios. Fonte, Parágrafo, Tabulações, Bordas e fundo e Idioma estão ativos também na Numeração, com a navegação canônica de cada tema. Rascunho preservado ao navegar e mudar tema; Cancelar e reabrir restauram o aplicado. As três divisões da Numeração e as abas/páginas internas de Sequência e Parágrafo trocam conteúdo localmente, sem navegar por etapas técnicas; 88 controles corrigidos nos dois temas, mantendo as condições originais de salvamento de tabulações. Geral oculta corretamente o conteúdo contextual. Tabela conserva padrão e exceções; o cabeçalho sobreposto foi retirado e a troca de tema existente ficou visível.

Foram excluídos lançadores, propostas substituídas, duplicatas e 654 quadros sem uso. Menus e etapas necessários estão agrupados na própria página, sem entradas técnicas. Variáveis e componentes utilizados ficaram locais; o auxiliar foi retirado para a lixeira e as informações do marco temporário foram removidas. Os links antigos para o auxiliar e para lançadores são históricos.

Destinos, verificações e limites: [registro da consolidação](design-system/prototipo/consolidacao-editor-20261029.md), [auditoria](design-system/prototipo/editor-unico-auditoria-20261029.json) e manifesto `editorConsolidation20261029`. Conferidos percursos representativos nos dois temas, incluindo Aplicar, Cancelar, OK, troca de estilos e exceções de Tabela. Os 42 painéis foram conferidos estruturalmente; não é uma validação exaustiva de todas as combinações. Entrega somente de Figma/documentação, aguardando aprovação visual; nenhuma mudança no aplicativo ou produção.

Refinamento de Bordas no editor (29/10/2026): intervalo de 16 px entre seletor de lado e Traço, passo de 48 px nas propriedades e base do Fundo alinhada a Lados, nos dois temas. Grupos `390:17558`/`390:17942`; interações e áreas dos steppers preservadas. Destinos e capturas em `editorConsolidation20261029.bordersSpacing`.

Idioma do editor (29/10/2026) conserva somente Latino, sem botões de origem, em caixa de 84 px e seletor de 348 px (`59:1610`/`59:3353`). O Fundo do parágrafo omite a origem pela propriedade existente `Exibir origem#898:0` nas instâncias `390:17571`/`390:17955`; demais controles preservados. Referências e capturas em `editorConsolidation20261029.languageAndBackgroundCleanup`.

Prévia compartilhada de parágrafos (30/10/2026): um componente com dois parágrafos de Lorem ipsum nas abas Fonte, Parágrafo, Bordas e fundo e Idioma, nos dois temas. A formatação se acumula e permanece ao trocar de aba; a folha continua branca, a janela 1040×704 e a prévia 352×492. O conteúdo específico de Numeração permanece separado. [Contrato, capturas e limites](design-system/prototipo/previa-paragrafos-compartilhada-20261030.md); IDs no manifesto `sharedParagraphPreview20261030`. Conferência visual nos dois temas e testes interativos representativos no escuro; revisão linguística ilustrativa. Somente Figma/documentação.

Bordas e Fundo unificados (29/10/2026): sem subabas nos quadros `59:1169`/`59:2930`. Opções de fundo revela o editor completo abaixo das bordas; Recolher opções retorna ao início, pela rolagem nativa do mesmo formulário. O resumo é ocultado enquanto as opções estão expandidas. Prévia, rodapé, controles, valores e remoção da herança foram preservados. Duas instâncias do botão existente, sem componentes principais novos. Contrato, destinos e capturas em `editorConsolidation20261029.bordersProgressiveDisclosure`.

Numeração — linha Lista (30/10/2026): select Nenhuma / Simples / Hierárquica em uma linha própria abaixo de Configurações do Nível, nos dois temas. A escolha revela os controles correspondentes; Simples mostra uma sequência de um nível e Hierárquica compõe os nove níveis. Janela compartilhada 1040×704 e prévia 352×492 preservadas, com folha branca. [Contrato e capturas atuais](design-system/prototipo/numeracao-lista-select-20261030.md); IDs no manifesto numberingListSelector20261030. Conferência interativa representativa, sem implementação no aplicativo.

Numeração (30/10/2026): removidas as instâncias vazias de Mais opções, 1046:11139 e 1093:10067, nos dois temas. Ausência dos botões e dimensões 1040×704 conferidas; registro em numberingListSelector20261030.unusedMoreOptionsRemoved.

Fonte da numeração (30/10/2026): diálogo horizontal sem abas nos dois temas, a partir da proposta aprovada. Reutiliza janela 1040×704, prévia 352×492 e controles compartilhados, sem modificar os componentes principais. Campo Idioma omitido; recursos em lista única, sem linhas separadoras, com Automático / Ativado / Desativado. A folha permanece branca e quadrada nos dois temas. Botões Fonte conectados ao diálogo do mesmo tema. [Contrato e limites](design-system/prototipo/fonte-numeracao-20261030.md); IDs em `numberingFontDialog20261030`. Conferência estrutural e visual em ambos modos; sem alterações no aplicativo.

Fonte da numeração — prévia dinâmica (30/10/2026): componente de amostra `1187:9478` nas instâncias `1188:7409`/`1188:7636`. Controles básicos usam variáveis próprias do marcador, com texto do estilo separado, papel branco e janela 1040×704 preservados. Testes interativos representativos nos dois temas, incluindo formato, tamanho, cor/realce, posição e descarte por Cancelar. Recursos OpenType mantêm os estados; sua composição completa pertence ao motor da aplicação. [Registro e evidências](design-system/prototipo/fonte-numeracao-dinamica-20261030.json).
