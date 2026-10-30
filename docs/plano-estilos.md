# Cobertura e evolução do editor de estilos

> **Escopo vigente, corrigido em24/10/2026:** somente a janela fixa1040×704, nos temas claro e escuro, com prévia lateral. Menções e capturas compactas anteriores são histórico fora da entrega vigente. A revisão integral continua aberta; protótipo não equivale a implementação.


Referência permanente iniciada em 23/10/2026. Projeto: `/Users/cristianscopel/Developer/Aplicativos/ONLYOFFICE-testes/app`.

## Diretriz do usuário

Salvar a abordagem, consolidar o que já existe na candidata de testes e executar posteriormente somente o que ainda não está nela. A existência de uma funcionalidade em testes é suficiente para retirá-la da lista de implementação nova, mesmo que ainda não tenha sido promovida à instalação principal. Verificações pendentes devem ser acompanhadas separadamente.

Esta referência não autoriza promoção para produção, conversão de estilos existentes nem uma reformulação visual geral. O desenho visual ainda não foi escolhido pelo usuário.

## Objetivo

Completar o editor de estilos em relação às capacidades efetivas do ONLYOFFICE instalado, incluindo extensões próprias, com controles organizados por contexto. Preservar o motor como responsável pelo documento, seleção, histórico, estilos e paginação.

O inventário de 475 entradas em 22 categorias reúne propriedades, subpropriedades, ações existentes e exclusões justificadas. Não representa 475 funcionalidades a implementar. O recorte técnico inclui 182 campos de 15 modelos e 100 métodos públicos de escrita das classes de propriedades examinadas.

## Abordagem por dependências

| Etapa | Trabalho | Condição para não repetir trabalho |
| --- | --- | --- |
| 1. Consolidar a base | Identificar a candidata, fontes, artefatos publicados e evidências existentes; agrupar entradas duplicadas | O código e o estado atual de testes prevalecem sobre o histórico de produção |
| 2. Completar a herança | Distinguir próprio, herdado, desligado, nenhum, automático e origem de cada valor | Reutilizar a herança de caractere e OpenType já construídos; implementar somente as dimensões ainda ausentes |
| 3. Completar estilos de texto | Fonte, idiomas, parágrafo, tabulações, bordas e relações entre estilos | Acrescentar somente controles/propriedades comprovadamente ausentes na candidata |
| 4. Completar contextos especializados | Tipografia dos marcadores e tabela/linha/célula/regiões condicionais | Reutilizar a janela nativa de numeração e os controles comuns existentes |
| 5. Resolver limites técnicos | Investigar suporte parcial, acessos internos indispensáveis e capitulares | Não apresentar capacidade de importação ou campo compartilhado como funcionalidade pronta de estilo |

## Critérios de execução futura

- Conferir novamente o estado de testes antes de cada bloco. Se outro trabalho já resolveu uma lacuna, retirar a implementação correspondente desta lista.
- Manter separadas três situações: implementado, verificação pendente e implementação ausente. “Não promovido” não significa “não implementado”.
- A leitura e a escrita devem preservar propriedades não editadas, incluindo scripts, temas, OpenType, referências de listas e regiões de tabela.
- Usar a instância única de testes existente. Não criar outro motor, serviço de editor, cópia ou worktree para o mesmo trabalho.
- Verificar por bloco: leitura, edição isolada, Cancelar, Aplicar, desfazer/refazer e persistência após salvar/reabrir DOCX ou DOTX, conforme o recurso.
- Reutilizar APIs e janelas nativas; justificar e registrar qualquer acesso interno indispensável.
- Manter os registros de implementação e integração em `docs/integracao-arquivos.md`. Este arquivo concentra a referência de escopo e a lista consolidada.
- Promoção para produção depende de aprovação explícita da candidata concreta.

## Consolidação da candidata

Conferência documental e dos fontes realizada em 23/10/2026. A candidata está integrada na instância única, mas permanece sob auditoria ativa na conversa “Investigar herança em estilos de Car”. Esta consolidação não congela uma release, não interrompe essa auditoria e não certifica os ajustes que ela ainda está verificando.

### Identificação da base

- Motor e contratos mantidos: `10.0.0-169`.
- Tupla tipográfica indicada no manifesto local: `013cda9b7dcef743da793fe1703cc7d7579e9b6cc53ef5cbfc4660fb6d344a93`.
- Janela local no momento da captura: `dialog-1e75872aa0b2f19a.html`.
- Painel local no momento da captura: `2ce6e801ac9082da`.
- Ponte e motor da instância: `http://localhost:4351/` e `http://localhost:8102/`.
- Hashes dos 16 fontes/manifestos escolhidos e horário da captura: [consolidacao-candidata.json](referencias/estilos-2026-10-23/consolidacao-candidata.json).
- A pasta de testes não é um checkout Git. Esta consolidação usa os fontes existentes e registros locais; não criou repositório, commit, nova cópia ou serviço.

Os identificadores acima são um retrato da captura. A auditoria está recompilando a interface e comparando alternativas de foco; por isso o identificador de um log histórico não deve substituir a configuração local atual. O inventário original fica preservado como fotografia da análise; a classificação de trabalho futuro usa a candidata, não a produção.

### O que já existe e não será refeito

| Bloco | Estado confirmado nos fontes atuais | Referências no projeto |
| --- | --- | --- |
| Editor básico de estilos | Sete abas para parágrafo; família, tamanho, efeitos, cor/realce, recuos, espaçamentos, fluxo, bordas e fundo básicos | `extensions/style-editor/ui/src/App.jsx`, `FontPanel.jsx`, `plugin/commands.js` |
| Herança contextual de caractere | Origem próprio/base/parágrafo; remoção individual; reset das 15 chaves expostas e FontFeatures; distinção entre ausência, falso, zero e cor automática | `ui/src/character-inheritance.js`, `FontPanel.jsx`, `plugin/commands.js`; evidências em `validation/style-inheritance` |
| OpenType e recursos específicos da face | Catálogo por família/negrito/itálico; nomes/alternativas da fonte; rascunho e herança por recurso; motor e persistência mantidos | `ui/src/font-features.js`, `FontPanel.jsx`, `server/font-features.mjs`, `extensions/font-features`; evidências em `validation/opentype` |
| Tipos de estilo | Criação de parágrafo, caractere, tabela e numeração; mudar tipo prepara outro estilo, sem converter usos do original; remoção de base no fluxo de caractere | `GeneralPanel.jsx`, `App.jsx`, `plugin/commands.js`; evidências em `validation/style-inheritance` |
| Recuo contextual próprio | Regra do estilo anterior que projeta primeira linha sem recuo no parágrafo seguinte, com persistência própria versionada | `extensions/contextual-indent/engine.js`, `sdkjs.patch`, `plugin/commands.js` |
| Numeração vinculada ao estilo | Lista/nível; criação em rascunho; janela nativa com nove níveis; formato, fonte, posições, inclusão de níveis e tabulação independente; preservação de StartOverride | `ui/src/native-numbering.js`, `ListEditor.jsx`, `App.jsx`, `plugin/commands.js`; evidências em `validation/native-numbering` |
| Painel próprio | Busca, grupos, ordenação, arraste, preferências locais, aplicação e ações integradas de editar/excluir/restaurar | `ui/src/StylePanel.jsx`, `panel-organization.js`, `native-style-menu.js`, `plugin/panel-commands.js` |
| Infraestrutura e aplicativo nativo | Fontes do Mac, abertura de arquivos, salvamento/recuperação e fluxos de fechamento já têm implementação e campanha própria | `docs/integracao-arquivos.md`, `validation/desktop-close` e `validation/release-audit-20261023`; não refazer no projeto de cobertura de estilos |

Caminhos `ui/src` e `plugin` na tabela são relativos a `extensions/style-editor/`.

### Evidências existentes e verificações pendentes

- A entrega de herança/tipos registrou 368/368 testes e verificações integradas; a entrega posterior de numeração registrou 376/376, com DOCX/DOTX, desfazer/refazer e reabertura. São evidências das revisões identificadas nos respectivos manifestos, não uma execução nova sobre qualquer build posterior.
- A auditoria geral tem baseline 376/376 em `validation/release-audit-20261023/tests-baseline.log` e sete testes focados em `tests-focused.log`. Não foram repetidos nesta consolidação.
- Contraste e tradução de Herdar/Herdado receberam ajustes na campanha concorrente. O comportamento de foco/Escape após Aplicar ainda está sendo investigado; uma tentativa foi revertida e comparada com o acionamento por acessibilidade. Não classificar a tentativa anterior como correção concluída.
- A auditoria registrou uma falha pontual de acesso ao arquivo na troca pelo Finder e preservação do documento original; a causa permanece em investigação. Não esconder a ocorrência com repetição automática nem tratá-la como falta de implementação de estilos.
- Permanecem sob responsabilidade da auditoria: terminar as verificações manuais após os ajustes finais, conferir a revisão final com a suíte pertinente e concluir o parecer de salvamento/fechamento/recuperação. Não disputar a instância nem refazer a mesma campanha nesta conversa.

## Recorte das lacunas sobre a candidata

A classificação de cada uma das 475 entradas está vinculada ao inventário arquivado. Os números abaixo contam entradas do inventário, não tarefas independentes ou estimativa de esforço.

| Classe | Entradas | Tratamento |
| --- | ---: | --- |
| Já existente, inclusive opções condicionais de fontes | 166 | Preservar; não implementar novamente |
| Dimensão parcial, implícita ou apenas identificada | 10 | Completar somente a dimensão ausente |
| Sem editor ou apenas preservada | 214 | Detalhar a lacuna; separar API pública, integração interna e suporte parcial antes de implementar |
| Fora da fila de estilos, estrutura ou contêiner técnico | 72 | Manter fora da implementação do menu de estilos |
| Sem suporte de estilo demonstrado | 13 | Não prometer nem implementar por imitação; depender de investigação específica |

A lista filtrada [lacunas-candidata.json](referencias/estilos-2026-10-23/lacunas-candidata.json) contém as 224 entradas das duas classes de complementação. Essa lista NÃO é uma autorização para implementar indiscriminadamente cada registro: várias entradas compartilham um controle e algumas ainda exigem provar suporte efetivo.

### Blocos de trabalho restante

| Ordem | Somente a parte ainda ausente na candidata | Reutilizar / não repetir |
| --- | --- | --- |
| A. Relações e herança restante | Próximo estilo; gestão de vínculo e metadados pertinentes; reset e origem de propriedades de parágrafo/tabela; fontes/scripts/temas que o reset atual não cobre | Criação dos quatro tipos, base e herança das 15 chaves de caractere/OpenType já existem |
| B. Texto nativo | Completar idiomas; shading do caractere; seleção por script/tema; propriedades complexas que tenham caminho nativo adequado | Manter família/tamanho/efeitos básicos e catálogo OpenType atuais |
| C. Parágrafo | Direção, supressão de números de linha, espaçamento automático, retorno a corpo do texto e herança por propriedade | Manter recuos, entrelinha, fluxo básico e regra contextual já existentes |
| D. Tabulações e bordas | Líderes, clear de parada herdada, temas e estados de ausência nas dimensões não cobertas | Reutilizar paradas esquerda/centro/direita e bordas básicas; tabulação padrão é global do documento |
| E. Marcadores | Tipografia e ParaPr avançados do nível; opções de reinício que a janela nativa apenas preserva | Preservar janela nativa, vínculo, nove níveis, tabulação independente e StartOverride |
| F. Tabelas | Editor de tabela, linha e célula; seleção das 13 regiões condicionais; aplicação dos conjuntos comuns a cada região | Criar/aplicar estilo de tabela e editar propriedades comuns não é implementar novamente o tipo de estilo |
| G. Investigação delimitada | Decimal/barra, capitulares/molduras, variantes de preenchimento/contorno e outros campos sem contrato completo de estilo | Não criar controles fictícios nem alterar o motor antes de demonstrar a lacuna e seu caminho sustentável |

Não iniciar redesenho geral, reescrita de componentes, refatoração ampla, novos serviços ou promoção como consequência desta lista. Antes de executar um bloco, comparar novamente com a candidata que resultar da auditoria ativa e remover o que já tiver sido resolvido.


## Referências

- Registro de integração: [integracao-arquivos.md](integracao-arquivos.md).
- Origem do inventário: `/Users/cristianscopel/Documents/Codex/ONLYOFFICE — inventário de estilos 2026-10-23/Relatorio.html` e `inventario.json` na mesma pasta.
- Inventário integral arquivado: [Relatorio.html](referencias/estilos-2026-10-23/Relatorio.html) e [inventario.json](referencias/estilos-2026-10-23/inventario.json).
- Recorte de implementação ausente ou parcial: [lacunas-candidata.json](referencias/estilos-2026-10-23/lacunas-candidata.json).
- Fotografia dos fontes e classificação: [consolidacao-candidata.json](referencias/estilos-2026-10-23/consolidacao-candidata.json).

## Reconferência de cobertura · Geral e contratos de Parágrafo · 24/10/2026

A matriz permanente conserva os475IDs. Geral01-005/007/008 deixou de ser lacuna visual: próximo parágrafo, galeria e prioridade estão desenhados nas quatro telas. Flags01-009..011 são consulta de compatibilidade; sua serialização não comprova ocultação no editor. Custom/StyleId01-012..013 permanecem identidade nativa, sem editor de formatação. Ver docs/design-system.md e design-system/prototipo/geral-refino-ids.json para desenho, contratos e percursos.

Parágrafo07-017/019/020/021 tem capacidade nativa rastreada e desenho ainda pendente. Auto07-007/008 possui cálculo confirmado. O codec da ponte omite direção e espaçamento em linhas; preservar por cópia/diferenças nativas. Porcentagem07-022/023 pertence ao ramo DrawingML no recorte, sem uso em CalculateBefore/After do parágrafo Word; distribuído07-018 não ganha ícone ativo sem prova. Corpo do texto07-016 não equivale a limpar OutlineLvl quando a base já é título. A revisão geral não está concluída e nada foi implementado no aplicativo.

### Parágrafo — refino da revisão integral em24/10/2026

Direção do parágrafo, supressão de números de linha, unidades em linhas e reset do nível estrutural agora estão desenhados nos dois temas e nas duas larguras. Origem/restauração permanecem no ⋯. Os contratos07-005..008/016..023 foram atualizados na matriz sem alterar seus475IDs.

A ponte precisa trabalhar sobre cópia nativa de ParaPr e alterar somente as folhas editadas, preservando as demais. CStyle.SetParaPr/Set_ParaPr e Set_FromObject permitem o caminho nativo com histórico; o transporte JSON atual omite Bidi e BeforeLines/AfterLines. Ao gravar pontos, escrever a propriedade Lines=0 para neutralizar herança; ao gravar zero em linhas, zerar também o fallback em pontos. Reset remove somente o conjunto próprio correspondente. Fonte: validation/sources/sdkjs/word/Editor/Styles/para-spacing.js321..337, Paragraph.js10941..11109/12305..12332/17208..17228/19638, Styles.js401/6585 e word/fromToJSON.js4053.

Aplicar/Cancelar/reabrir, direção, medida/Auto, nível/reset, criação e rolagem compacta tiveram percursos representativos no Figma. Isso não comprova escrita documental. Distribuído e percentuais ficam preservados, sem editor ativo por falta de efeito Word demonstrado. A revisão integral continua com Tabulações, Fonte/Idioma, Bordas/fundo, pontos restantes de Numeração e reconciliação das demais categorias.

### Tabulações — reconferência nativa e refino em24/10/2026

As12entradas09-001..012 foram reconciliadas com o desenho sem alterar os475IDs históricos. Foram acrescentados os quatro preenchimentos visuais ausentes, operações sobre paradas herdadas, restauração e remoção total; tipos sem efeito demonstrado permanecem preservados. Heavy é um valor nativo adicional, registrado fora da contagem histórica e associado ao mesmo resultado de Underscore.

O setter público SetTabs escreve left/center/right/clear sem Leader; GetTabs lê o líder. A integração de preenchimentos deverá preservar os objetos nativos e as entradas não editadas. Fonte: apiBuilder.js19247..19307/36734, Styles.js15450..15661, RunContent/Tab.js89..155. API em twips, modelo em mm, UI em pontos. Limites64/1584pt pertencem à integração vigente.

Foi encontrada uma pré-condição além de frontend: CStyle.Set_ParaPr425 retorna quando Old.IsEqual(New); CParaPr.Is_Equal17258 usa IsEqualStyleObjects122, que chama CParaTabs.Is_Equal15581/IsEqual15568; CParaTab.IsEqual15464 não compara Leader. Isso pode descartar a troca isolada do preenchimento no estilo. Corrigir a comparação na origem, verificar chamadores e provar mudança só do líder, desfazer/refazer, salvar e reabrir DOCX antes de habilitar a integração. Não usar escrita intermediária de outra propriedade ou bypass de histórico para encobrir o defeito.

CParaTabs.Merge15530 confirma clear por posição. A definição própria vazia não cancela a base. Restaurar exige remover a definição própria correspondente; remover todas efetivas exige clear nas herdadas. As operações no Figma usam fixture72pt/Centro/Pontos e três posições demonstrativas. Percursos e limites estão em design-system/prototipo/estado.json.

Nenhum código ou serviço do aplicativo foi alterado. A revisão integral continua em Fonte/Idioma, Bordas/fundo, pontos restantes de Numeração e demais categorias por contexto.

## Revisão de Idioma no Figma · 24/10/2026

As entradas 04-001/002/003 passam a ter seletor no desenho: Lang.Val, Lang.EastAsia e Lang.Bidi. A produção continua expondo apenas Val; a ponte para os demais campos permanece pendente. Copy/Merge/Set_FromObject nativos preservam as três folhas; os consumidores de correção/hifenização distinguem as escritas. O desenho usa origem e reset individual, respeita linked e mantém a prévia lateral. A matrizJSON/CSV foi atualizada sem alterar as 475 entradas históricas. [Conferência e contrato](design-system/prototipo/idiomas-escritas-conferencia-final.json), [Figma](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=59-3353).

A revisão integral continua em Fonte (slots/temas/efeitos), Bordas/fundo, pontos restantes de Numeração e reconciliação dos outros contextos; os idiomas não encerram o objetivo geral.

## Fonte por escrita no Figma fixo ·24/10/2026

As entradas03-001..014 têm controles emFonte>Escritas no conceito1040×704, nos dois temas. Produção continua sem esses editores por slot. As quatro fontes e temas são independentes; B/I/tamanho complexos não substituem os latinos. Valor próprio ausente difere de falso/zero. Escolha geral mantémSetAll; edição/reset por slot preserva as demais folhas nativas. A matrizJSON/CSV conserva475IDs.

CRFonts.Merge12641 ignoraHint=0; Automática sobre baseEastAsia requer verificação e correção na origem antes da aplicação. Não é necessário nem autorizado criar workaround na interface. Nenhuma alteração no motor foi feita. Vanish03-015 permanece compatibilidade sem ocultaçãoWord demonstrada; FontRef03-017 pertence à referência de desenho e não duplicaRFonts.Theme. Ligaturas03-016, cores/efeitos, catálogo por escrita e política vinculada seguem em revisão. [Contrato/evidências](design-system/prototipo/fonte-escritas-fixo-conferencia.json).

## Cor de tema e fundo do caractere ·24/10/2026

02-016/018 passam a ter controles no desenho fixo: cor de tema com luminosidade e fundo sólido de caractere, distinto de realce/fundo de parágrafo. APISetColor/SetShd e consumidorShd deWord foram conferidos. GetColor/GetShd não recompõem os modificadores de luminosidade; conservar a cor nativa ao ler e não fazer roundtrip destrutivo. A matriz mantém475IDs; campos e paleta estão compostos, mas estados/tooltips/herança completa e aplicação emBordas/Numeração ainda têm pendências. Não houve alteração do aplicativo. [Evidências e contrato](design-system/prototipo/fonte-cores-fixo-conferencia.json).

### Estados das cores e limite dos vinculados ·24/10/2026

02-016/018 agora têm seleção perceptível, tooltip por amostra, variação condicional e indisponibilidade no conceito fixo. 06-007 ganhou evidência da validação de produção:alterações textuais em estilo vinculado são rejeitadas para preservar o par. Esse limite não deve ser descrito como impossibilidade de SetTextPr. Novas cores preservam consulta de origem; os demais controles e a política completa ainda exigem reconciliação. A raiz atual éDeveloper/Aplicativos/ONLYOFFICE-testes/app, conferida com AGENTS.md; hashes do recorteFonte/cores foram mantidos após atualizar os caminhos. [Registro](design-system/prototipo/paletas-estados-conferencia.json). Revisão integral continua aberta.

### Recursos de fonte e notas da auditoria ·24/10/2026

A matriz mantém475 IDs. Fonte>Recursos reúne ligaturas e consulta por escrita; transação completa do protótipo ainda pendente. Em Parágrafo,07-018/022/023 permanecem em investigação no estudo; o bloco técnico com controles desativados foi retirado dos dois temas fixos. Nenhum código do aplicativo ou motor foi alterado. Ver os registros de conferência em docs/design-system/prototipo.


## Passagem autorizada para implementação · 24/10/2026

Ao concluir a revisão integral de design, criar uma nova conversa no projeto Aplicativos, nesta mesma pasta, para aplicar os conceitos finais na instância única `/Users/cristianscopel/Developer/Aplicativos/ONLYOFFICE-testes/app`. Configuração pedida pelo usuário: modo meta, GPT‑6.1 (`gpt-6.1-sol`), Extra high (`xhigh`), velocidade normal (`service_tier=default`), sem modo rápido. Não iniciar essa conversa antes de encerrar a revisão. O primeiro prompt deverá pedir a criação explícita da meta de implementação e apontar os contratos, a matriz e os frames finais do Figma.

A nova conversa deverá aplicar `onlyoffice-nativo-e-leve`, `karpathy-guidelines`, `testes-de-software` e as demais skills pertinentes ao trabalho real. Reaproveitar o que já existe em produção e testes; implementar somente diferenças finais autorizadas. A janela é exclusivamente 1040×704, com dois temas e prévia lateral. Não promover para produção sem aprovação explícita da candidata verificada.

O usuário autorizou esta conversa a monitorar a implementação e enviar orientações/correções se houver dificuldades. A conversa de implementação será dona das edições do aplicativo; o acompanhamento deve evitar alterações concorrentes nos mesmos arquivos. Ao criá-la, registrar seu ID no `implementationHandoffRequest` de `design-system/prototipo/estado.json` e armar acompanhamento persistente por heartbeat quando necessário. Notificar apenas progresso acionável, conclusão, falha ou decisão necessária. A configuração de velocidade normal deve ser reconferida na criação; a ferramenta de criação expõe modelo e esforço, mas não um parâmetro de velocidade.


## Bordas/fundo e contrato de início da lista · 24/10/2026

As 26 entradas de Bordas/fundo foram reconciliadas com cores RGB/tema, duas cores independentes do Shd, 25 densidades, escolha independente do lado e origem/restauração atômica. Os componentes e exemplos fixos foram atualizados nos dois temas. A matriz JSON/CSV conserva os 475 IDs. O limite de 6 pt segue identificado como regra da integração, sem extrapolação para o motor. Transação completa, catálogos, limites de medidas e a pré-condição de Nil sobre fundo herdado continuam registrados para verificação. [Contrato e capturas](design-system/prototipo/bordas-fundo-fixo-conferencia.json).

Para 11-026, Num.js:350–376 confirma SetLvlOverride com histórico e sentinel -1 para retirar o início específico da instância. A restauração apenas do início deve manter o GetLvl().Copy() existente; ClearAllLvlOverride tem alcance maior. A validação de commands.js:188 rejeita -1, embora o fluxo das linhas 349–354 preserve/aplique StartOverride. A ponte precisa expor esse contrato; null não representa remoção, e StartOverride é distinto de Start. O controle contextual da instância ainda será desenhado. Nenhuma alteração no aplicativo.


### Numeração — novo início e precedência nativa · 24/10/2026

11-026 foi desenhado no grupo Sequência, separado do início compartilhado. 11-021/022 ganharam origem/reset individual sem perder falso próprio. A biblioteca e os exemplos foram atualizados nos dois temas fixos; a matriz mantém 475 IDs. O contador da prévia do protótipo, a transação completa e os testes documentais ainda têm pendências explícitas.

Styles.js:8384–8425 confirma a mesclagem do ParaPr do nível antes das propriedades próprias do estilo que estabelece NumPr. Paragraph.js:11231–11244 aplica o ParaPr da numeração direta depois do estilo; as configurações diretas do parágrafo vêm por último. O consumo do objeto não prova o efeito de cada uma das 61 propriedades relacionadas: permanecem as classificações individuais do estudo. O editor contextual desse conjunto continua pendente.

O contrato também registra as pré-condições de reset, cópia e escopo de StartOverride. Não congelar um nível inteiro para preservar apenas seu início. [Conferência permanente](design-system/prototipo/numeracao-refino-fixo-conferencia.json). Nenhum código do aplicativo foi alterado.


## Repasse da revisão de design — 25/10/2026

Usar [revisao-final-e-repasse.md](design-system/prototipo/revisao-final-e-repasse.md) como entrada atual, com matriz, frames finais e pré-condições nativas. A revisão completou a composição das sete abas do conceito fixo, incluindo fundo de caractere/marcador e parágrafo por nível. Não inclui novas telas de tabela/linha/célula/regiões: as 88 entradas continuam explicitadas no inventário para desenho próprio. Preservar o suporte já existente, sem considerá-las implementadas pelo novo menu.

Nada desta conversa foi implementado no aplicativo. A candidata deve comprovar histórico, herança, propriedades não editadas e persistência DOCX, além de acessibilidade. Os scripts de autoria e a simulação do Figma não são arquitetura da aplicação. A nova conversa autorizada deve trabalhar na instância única de testes, com GPT‑6.1/xhigh, velocidade normal e meta explícita; esta conversa acompanhará a execução.

Conversa de implementação criada: `01a172e0-3655-7593-ad50-22d9d1499513`, host local, projeto Aplicativos, modelo gpt-6.1-sol/xhigh. A configuração local service_tier=default foi conferida na criação. O prompt pede explicitamente uma meta ativa sem orçamento inventado. Acompanhamento nesta conversa principal a cada cinco minutos: automação `acompanhar-implementa-o-do-editor-de-estilos`, com autorização para orientar dificuldades e sem edição concorrente do aplicativo.
