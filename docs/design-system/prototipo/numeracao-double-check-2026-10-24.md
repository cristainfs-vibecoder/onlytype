# Numeração — double check de API e design

Revisão de 24/10/2026, restrita à aba Numeração recém-desenhada. Conferidas individualmente as **66 entradas** das categorias 11 e 12 do estudo e discriminadas as **61 referências** de ParaPr das categorias 07, 09 e 10. Estas referências não são 61 opções novas somadas ao inventário: incluem propriedades e controles já classificados em outras categorias. O inventário histórico de 475 itens foi preservado.

**A tela não estava completa.** Foram corrigidos textos, incluídos controles com efeito nativo confirmado e separados dados preserváveis de opções efetivamente aplicadas ao marcador. O trabalho altera somente Figma e documentação; não implementa funções nem modifica o aplicativo, motor, dependências ou serviços. Não certifica runtime ou DOCX de cada opção.

## O que mudou no Figma

- B/I/U juntos. “Fonte do número” virou **Fonte do marcador**; “Texto em” virou **Início do texto**; “Incluir nível anterior” virou **Inserir nível**.
- **Opções avançadas da fonte** abre o grupo Fonte avançada do marcador, com subabas Formatação, Escritas e Recursos. Formatação reúne tachado simples, caixa do texto fixo, posição normal/sobrescrito/subscrito, realce, fundo e idioma. A expansão ocupa a largura da coluna de edição; a prévia permanece lateral.
- **Sequência**, acessível pelo ⋯ junto a Reiniciar, contém **Níveis anteriores em decimal** (IsLgl). Reiniciar oferece também um nível anterior específico, sem duplicar o imediatamente anterior nem mostrar níveis inválidos.
- Catálogo com nomes em português, mantendo códigos nativos. Dos 74 valores do enum instalado, 69 pertencem ao codec documental inspecionado. A tela representa os 69: 66 escolhas ativas e três entradas preservadas/indisponíveis. Os cinco aliases de apresentação ficam documentados fora do menu.
- Realce tem 16 cores + Nenhum. Fundo e idioma têm controles, mas seus catálogos no protótipo continuam representativos. Valor efetivo e origem são conceitos distintos; o valor exibido não deve dizer “Herdado”.
- Biblioteca: Tachado ganhou Contexto=Marcador, com Nenhum/Simples em dois temas; as seis variantes de texto continuam com os mesmos IDs. Novo conjunto **Alinhamento vertical do marcador**, com três estados em dois temas. Total confirmado: **34 conjuntos / 274 variantes**. Exemplos por instâncias: [biblioteca](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=249-17791).

[Tela clara](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=59-1406), [tela escura](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=59-3157). Compactos: 135:25730 e 135:27806. IDs e mutações confirmados constam no ledger desta auditoria.

## Como o contrato foi conferido

A documentação de [ApiNumberingLevel](https://api.onlyoffice.com/docs/office-api/usage-api/document-api/ApiNumberingLevel/) e [ApiTextPr](https://api.onlyoffice.com/docs/office-api/usage-api/document-api/ApiTextPr/) orienta o uso público. O comportamento e os limites abaixo foram confrontados com a versão instalada 10.0.0-169, o snapshot do SDK e os comandos atuais de produção/testes. Um setter ou campo serializado isolado não comprova efeito visual.

| Camada | Evidência no snapshot local | Implicação |
| --- | --- | --- |
| Builder | `validation/sources/sdkjs/word/apiBuilder.js`, ApiNumberingLevel.GetTextPr/GetParaPr/SetCustomType/SetRestart/LinkWithStyle; callbacks OnChangeTextPr/OnChangeParaPr | Getters usam cópia e callbacks escrevem o nível. SetCustomType público tem oito tipos; SetRestart é booleano. |
| Modelo e codec | `word/Editor/Numbering/NumberingLvl.js:40` e `word/fromToJSON.js:16304` | Jc, Format, PStyle, Start, Restart, Suff, TextPr, ParaPr, LvlText, Legacy e IsLgl têm contratos distintos. |
| Ponte do aplicativo | `extensions/style-editor/plugin/commands.js`, cópia nativa e campos aceitos; `ui/src/native-numbering.js` | IsLgl e Restart positivos podem passar pelo caminho nativo. Legacy não está entre os campos editáveis. A ponte de vínculo ainda trata o estilo aberto. |
| Desenho e medição | `word/Editor/Numbering/Num.js:538`, `:600`, `:1032`, `:1113` | O marcador é percorrido por pontos de código. Caps/SmallCaps afetam texto fixo; VertAlign é consumido. Não há aplicação demonstrada de FontFeatures, Spacing ou Position nessa rotina. |
| Efeitos | `word/Editor/Paragraph/draw/content-draw-state.js:610` e `highlight-draw-state.js:403` | Sublinhado e tachado simples são desenhados; realce e Shd são consumidos. DStrikeout, TextFill e TextOutline não são consumidos na rotina inspecionada. |
| ParaPr do nível | `word/Editor/Paragraph.js:GetCompiledInheritedPr` | O caminho com NumPr direto não é equivalente ao herdado via estilo; requer validação documental antes de oferecer todo ParaPr como funcional. |

Os caminhos de SDK são relativos a `validation/sources/sdkjs/` em `/Users/cristianscopel/Developer/Aplicativos/ONLYOFFICE-testes/app`. As evidências do inventário original permanecem em cada linha do JSON; esta revisão acrescenta o rastreio de aplicação/desenho acima.

## Pontos que impedem declarar cobertura integral

1. **StartOverride** precisa de controle e de reset completo. O sentinel nativo -1 para remover override não passa pela validação atual da ponte. Start do nível compartilhado e início próprio da instância não podem ser uma entrada indistinta.
2. **Vínculo de qualquer nível** precisa ampliar a ponte para outros estilos. A remoção deve reconciliar NumPr e PStyle e não apenas limpar a legenda. Falta ação explícita de desvincular qualquer nível no novo mapa.
3. **Herança de B/I e cores de tema** não está integralmente demonstrada no novo protótipo. Completar origem por tooltip acessível, reset individual, ausência versus false e resolução do valor efetivo. Os novos campos usam valores de referência da fixture; a aplicação deverá resolver fonte/idioma reais.
4. **Scripts, slots e temas de fonte** agora possuem desenho específico na subaba Escritas, inclusive tamanho/B/I complexos, Hint, CS/RTL e idioma asiático. A implementação e persistência documental ainda exigem validação. SetFontFamily uniforme pode sobrescrever slots não editados; Lang.Bidi permanece preservado e sem editor ativo.
5. **ParaPr completo do nível** continua com 61 referências documentadas. Recuos e tabulação não representam alinhamento do parágrafo, espaçamento, fluxo, bordas e fundo de cada nível.
6. **OpenType do marcador** recebe consulta por escrita/família/face, sem editor ativo de features. Correção da conclusão anterior: WriterToJSON.SerTextPr delega a CTextPr.ToJson(true), que escreve fontFeatures; FromJson lê esse campo. O JSON do nível preserva FontFeatures. A limitação confirmada está no desenho sem shaping por FillTextCode/MeasureCode. Round-trip DOCX continua a validar. A extensão do texto não comprova efeito no marcador.

## Valores, unidades e preservação

- UI de tamanho em pt; ApiTextPr.SetFontSize/GetFontSize do builder em meios pontos. Espaçamento: twips (20 por pt); deslocamento: meios pontos; medidas nativas de parágrafo em mm. Não transportar números de UI sem conversão.
- Start/StartOverride: inteiros 0–32767 na ponte; o formato pode elevar o mínimo para 1. As escolhas finitas do Figma não são limites normativos do motor.
- Suff: `none` no builder versus `nothing` no codec; ambos representam Nada. Não alterar o significado de tabulação/espaço.
- SetStopTab(null) elimina ParaPr.Tabs; múltiplas paradas importadas exigem preservação. Jc both/distribute e Legacy também não devem ser normalizados ao abrir.
- BahtText e DollarText têm comportamento por extenso condicionado ao contexto de campo no conversor inspecionado. Custom genérico não é uma gramática arbitrária de formato. Por isso aparecem preservados, sem promessa de edição ativa.
- Aplicar/Cancelar devem copiar apenas as diferenças de cada nível e preservar campos sem editor, overrides e relações com o estilo.

## Verificação realizada

Leitura estrutural das quatro telas, componentes e catálogo; inspeção visual em apresentação no navegador interno. Percurso confirmado: sobrescrito no nível 1 → nível 2 → nível 1 preserva seleção; Aplicar mostra “Alterações aplicadas”; troca posterior para subscrito → Cancelar → reabrir → Numeração restaura o sobrescrito aplicado. Os oito caminhos de gravação e quatro de descarte foram ampliados para as oito propriedades novas em nove níveis. Isso verifica a simulação, não a persistência em documento.

Teclado/foco integral, tooltips acessíveis de todas as propriedades, contraste calculado, axe-core, edição contínua, catálogos completos de fontes/idiomas/cores, ancoragem de popups após rolagem, DOCX, desfazer/refazer e documentos com listas importadas permanecem critérios de implementação. Não houve reteste isolado de cada formato ou glifo. As capturas anteriores à auditoria são históricas.

## Cobertura por opção

“Desenhado” identifica um controle no Figma com contrato suficiente para o recorte, não uma função implementada no aplicativo. “Sem efeito demonstrado” indica que o campo existe, mas não é consumido na rotina de marcador inspecionada; preservar importação não garante round-trip DOCX.

| ID | Opção | Situação | Grupo / controle | Contrato ou pendência |
| --- | --- | --- | --- | --- |
| 11-001 | Lista associada ao estilo | Desenhado | Lista e níveis · Seletor de lista | Separar NumId da definição compartilhada. Não alocar nova lista antes de Aplicar. |
| 11-002 | Nível associado ao estilo | Desenhado | Lista e níveis · Nível deste estilo + Editar nível + estilo por nível | LinkWithStyle confirma capacidade nativa; a ponte atual só vincula o estilo aberto. Ampliar comando para os demais estilos e tratar conflitos. |
| 11-003 | Criar lista numerada | Desenhado | Lista e níveis · Ação de criar lista numerada | Criar no rascunho; alocar ao confirmar. |
| 11-004 | Criar hierarquia | Desenhado | Lista e níveis · Ação de criar hierarquia | A hierarquia real depende dos nove níveis; criação numbered isolada não a garante. |
| 11-005 | Criar lista com marcadores | Desenhado | Lista e níveis · Ação de criar marcadores | Manter símbolo e fonte compatíveis. |
| 11-006 | Retirar vínculo próprio | Parcial | Lista e níveis · Lista sem vínculo próprio | A retirada do vínculo do estilo aberto existe; falta ação explícita de limpar o estilo principal de qualquer nível no novo mapa. Conferir NumPr do estilo e PStyle do nível, não só um deles. |
| 11-007 | Formato numérico do nível | Desenhado | Formato · Catálogo com amostra e nome em português | 69 códigos serializáveis representados: 66 escolhas ativas e 3 somente preservadas. Cinco aliases de apresentação excluídos. SetCustomType público só cobre oito tipos; usar codec nativo para os demais. |
| 11-008 | Símbolo do marcador | Desenhado | Formato · Escolher marcador e grade de símbolos | Unicode + fonte; 87 fixtures representativas. Catálogo real de glifos e fontes é dinâmico; marcador por imagem não foi demonstrado. |
| 11-009 | Texto e pontuação do número | Desenhado | Formato · Texto da numeração | Entrada de texto, pontuação e tokens. Não é select. Alterar LvlText sem reinicializar TextPr; cursor real é critério de implementação. |
| 11-010 | Incluir número de outros níveis | Desenhado | Formato · Inserir nível | Ação que insere um token de nível anterior; não substituir o padrão inteiro. No Figma, inserção demonstrada no final do campo. |
| 11-011 | Número inicial compartilhado | Desenhado | Formato · Iniciar em | Start compartilhado; validação da ponte: inteiro 0–32767, com mínimo dependente do formato. O protótipo usa amostras finitas, historicamente até 16383, e não comprova entrada contínua completa. |
| 11-012 | Reiniciar após nível anterior | Desenhado | Formato · Reiniciar: após o nível anterior | O wrapper SetRestart aceita booleano, apesar de trecho ambíguo da documentação. Mapear para a semântica nativa -1/0; não passar índice a esse wrapper. |
| 11-013 | Nunca reiniciar | Desenhado | Formato · Reiniciar: nunca | Restart=0, independente de Start e StartOverride. |
| 11-014 | Separador após número | Desenhado | Posição e tabulação · Após o número: Tab / Espaço / Nada | API pública usa none; codec nativo usa nothing. Normalizar no transporte. |
| 11-015 | Alinhamento do número | Desenhado | Posição e tabulação · Três ícones de alinhamento | Esquerda, centro, direita do marcador. both/distribute importados não viram controles sem prova de efeito. |
| 11-016 | Posição do marcador | Desenhado | Posição e tabulação · Número em | Posição nativa = recuo esquerdo + primeira linha. Não bloquear valores negativos só porque as fixtures do Figma começam em zero. Medidas nativas em mm; apresentação em cm. |
| 11-017 | Recuo do texto da lista | Desenhado | Posição e tabulação · Início do texto | Ind.Left do nível; independente do alinhamento do parágrafo e da posição do marcador. |
| 11-018 | Parada de tabulação independente da lista | Desenhado | Posição e tabulação · Tabulação em: checkbox + medida | GetStopTab cobre exatamente uma parada. SetStopTab(null) apaga ParaPr.Tabs; preservar múltiplas paradas importadas e não usar esse reset indiscriminadamente. |
| 11-019 | Fonte do marcador | Desenhado | Fonte do marcador / Escritas · Família uniforme + famílias/temas por escrita | Família básica e quatro slots específicos desenhados. SetFontFamily uniforme escreve todos os slots; aplicar diferenças de cada slot e preservar os não editados. Nomes e temas são estados distintos; catálogo real dinâmico na implementação. |
| 11-020 | Tamanho do marcador | Desenhado | Fonte do marcador · Tamanho em pt + igual ao texto | SetFontSize/GetFontSize do builder usam meios pontos; UI em pt exige conversão explícita. Preservar FontSizeCS. |
| 11-021 | Negrito do marcador | Parcial | Fonte do marcador · B, junto de I/U | Alternância efetiva existe; completar origem própria/herdada e reset individual de B no protótipo. A implementação precisa distinguir false de propriedade removida. |
| 11-022 | Itálico do marcador | Parcial | Fonte do marcador · I, junto de B/U | Alternância efetiva existe; completar origem própria/herdada e reset individual de I no protótipo. Não normalizar herança para false. |
| 11-023 | Cor do marcador | Parcial | Fonte do marcador · Paleta de cor | Cor efetiva, automática e de tema são distintas da ausência de propriedade. Catálogo de tema e reset completo ainda exigem validação. |
| 11-024 | Numeração jurídica | Desenhado | Sequência · Níveis anteriores em decimal | IsLgl tem leitura/escrita pelo codec e está nos campos aceitos pela ponte. Novo checkbox recolhível; depende da implementação para escrever no documento. |
| 11-025 | Numeração legada | Preservar | Compatibilidade · Sem editor ativo | Legacy, Indent e Space pertencem à compatibilidade. O codec os transporta; a lista de campos graváveis da ponte não inclui Legacy. |
| 11-026 | Override do início da instância | Pendente | Sequência da instância · Editor ainda não desenhado | StartOverride não é Start. A ponte aceita valor 0–32767, mas não possui contrato completo para remover override: o sentinel nativo -1 é bloqueado pela validação. Definir reset antes de oferecer edição completa. |
| 11-027 | Overrides de nível da instância | Preservar | Instância de lista · Sem editor próprio de overrides | Copiar LvlOverride e nível efetivo sem achatá-los na definição compartilhada. Falta desenho específico desse alcance. |
| 11-028 | Reiniciar após um nível específico | Desenhado | Formato · Reiniciar após nível específico | Novo menu restringe os níveis de origem aos anteriores e evita duplicar o imediatamente anterior. Restart positivo é aceito pelo codec/ponte; o wrapper booleano público não serve para essa edição. |
| 11-029 | Demais propriedades do parágrafo do nível | Pendente | Parágrafo do nível · 61 referências discriminadas no anexo | GetParaPr/SetParaPr permitem transporte amplo. O merge de ParaPr difere entre NumPr direto e herdado de estilo; armazenar não comprova efeito. Não declarar as 61 propriedades editadas por esta tela. |
| 12-001 | Sublinhado simples | Desenhado | Fonte do marcador · U, junto de B/I | Sublinhado simples consumido pela rotina de desenho do marcador. |
| 12-002 | Tachado simples | Desenhado | Formatação do marcador · Ícones Nenhum / Simples | Tachado simples consumido pela rotina de desenho. Componente específico do marcador não oferece Duplo. |
| 12-003 | Tachado duplo | Sem efeito demonstrado | Compatibilidade · Sem controle ativo | DStrikeout pode ser armazenado, mas a rotina inspecionada desenha Strikeout e Underline e não consome DStrikeout. Preservar e validar DOCX; não prometer efeito. |
| 12-004 | Maiúsculas visuais | Desenhado | Formatação do marcador · Caixa: maiúsculas | Caps afeta o texto literal do marcador. Os algarismos/letras gerados seguem o formato numérico; ajuda deve explicar esse alcance. |
| 12-005 | Versalete simulado | Desenhado | Formatação do marcador · Caixa: versalete | SmallCaps simulado para texto literal; não é seleção automática da feature OpenType smcp. |
| 12-006 | Sobrescrito simulado | Desenhado | Formatação do marcador · Ícone de sobrescrito | VertAlign altera escala e baseline na rotina nativa do marcador. |
| 12-007 | Subscrito simulado | Desenhado | Formatação do marcador · Ícone de subscrito | Exclusivo com sobrescrito. Normal explícito difere de remover VertAlign. |
| 12-008 | Espaçamento de caracteres | Sem efeito demonstrado | Compatibilidade · Sem controle ativo | SetSpacing armazena twips. Desenho/medição do marcador percorrem pontos de código sem consumir Spacing; não oferecer tracking com efeito prometido. |
| 12-009 | Deslocamento vertical | Sem efeito demonstrado | Compatibilidade · Sem controle ativo | SetPosition armazena meios pontos, mas não é consumido pela rotina inspecionada do marcador; VertAlign é a alternativa confirmada, com outro significado. |
| 12-010 | Cor automática do texto | Parcial | Fonte do marcador · Paleta: cor automática | Color.Auto é usado no desenho. Não confundir preto fixo, automático e herdado; completar os estados e a remoção no fluxo do marcador. |
| 12-011 | Cor de tema do texto | Parcial | Fonte do marcador · Paleta: tema | O desenho resolve cor de tema/Unifill, mas não foi demonstrado um editor completo de esquema, tint e shade nessa tela. |
| 12-012 | Realce | Desenhado | Formatação do marcador · Realce: 16 cores e Nenhum | HighLight é consumido na passagem de realce do marcador. A paleta do Figma contém as 16 cores + Nenhum; a origem fica separada do valor efetivo. |
| 12-013 | Fundo do caractere | Parcial | Formatação do marcador · Fundo, independente de Realce | Shd é consumido na passagem de realce. Controle novo com amostras RGB; seletor de cor arbitrária/tema completo ainda é critério de implementação e de ampliação do protótipo. |
| 12-014 | Preenchimento visual do texto | Sem efeito demonstrado | Compatibilidade · Sem controle ativo | TextFill é armazenável, porém não consumido pela rotina inspecionada do marcador; não tratar como equivalente de Unifill. |
| 12-015 | Preenchimento da cor do texto | Parcial | Fonte do marcador · Cor efetiva; demais preenchimentos preservados | O marcador usa cor calculada de Unifill. Isso não comprova gradientes/imagens por glifo nem cobertura pública de SetFill no contexto de documento. |
| 12-016 | Contorno do texto | Sem efeito demonstrado | Compatibilidade · Sem controle ativo | TextOutline é armazenável, mas não consumido pela rotina inspecionada do marcador. |
| 12-017 | Fonte ASCII | Desenhado | Escritas · Latina básica / ASCII · família e igual ao texto | GetFontSlotByTextPr e Graphics.SetFontSlot selecionam o slot pelo ponto de código. Editar/remover apenas a família do slot escolhido; preservar outros slots e temas. Catálogo do protótipo é representativo; resolver a fonte efetiva na implementação. |
| 12-018 | Fonte latina estendida | Desenhado | Escritas · Latina estendida / HAnsi · família e igual ao texto | GetFontSlotByTextPr e Graphics.SetFontSlot selecionam o slot pelo ponto de código. Editar/remover apenas a família do slot escolhido; preservar outros slots e temas. Catálogo do protótipo é representativo; resolver a fonte efetiva na implementação. |
| 12-019 | Fonte do leste asiático | Desenhado | Escritas · Leste asiático · família e igual ao texto | GetFontSlotByTextPr e Graphics.SetFontSlot selecionam o slot pelo ponto de código. Editar/remover apenas a família do slot escolhido; preservar outros slots e temas. Catálogo do protótipo é representativo; resolver a fonte efetiva na implementação. |
| 12-020 | Fonte de script complexo | Desenhado | Escritas · Escrita complexa / CS · família e igual ao texto | GetFontSlotByTextPr e Graphics.SetFontSlot selecionam o slot pelo ponto de código. Editar/remover apenas a família do slot escolhido; preservar outros slots e temas. Catálogo do protótipo é representativo; resolver a fonte efetiva na implementação. |
| 12-021 | Fonte de tema ASCII | Desenhado | Escritas · Latina básica · Cabeçalhos do tema / Corpo do tema | Escolha no mesmo seletor da família; resolver major/minor pelo tema nativo. JSON rFonts.asciiTheme; o codec usa cstheme com t minúsculo. Não converter fonte de tema em nome literal nem sobrescrever outros slots. |
| 12-022 | Fonte de tema latina estendida | Desenhado | Escritas · Latina estendida · Cabeçalhos do tema / Corpo do tema | Escolha no mesmo seletor da família; resolver major/minor pelo tema nativo. JSON rFonts.hAnsiTheme; o codec usa cstheme com t minúsculo. Não converter fonte de tema em nome literal nem sobrescrever outros slots. |
| 12-023 | Fonte de tema asiática | Desenhado | Escritas · Leste asiático · Cabeçalhos do tema / Corpo do tema | Escolha no mesmo seletor da família; resolver major/minor pelo tema nativo. JSON rFonts.eastAsiaTheme; o codec usa cstheme com t minúsculo. Não converter fonte de tema em nome literal nem sobrescrever outros slots. |
| 12-024 | Fonte de tema complexa | Desenhado | Escritas · Escrita complexa · Cabeçalhos do tema / Corpo do tema | Escolha no mesmo seletor da família; resolver major/minor pelo tema nativo. JSON rFonts.cstheme; o codec usa cstheme com t minúsculo. Não converter fonte de tema em nome literal nem sobrescrever outros slots. |
| 12-025 | Preferência de resolução de script | Desenhado | Escritas · Preferência de escrita | RFonts.Hint participa da classificação junto de Lang.EastAsia; representar automático/leste asiático e preservar hint CS especial. A classificação depende dos pontos de código. Origem e reset independentes do valor efetivo. |
| 12-026 | Tamanho de script complexo | Desenhado | Escritas · Tamanho complexo em pt | Graphics.SetFontSlot e o medidor usam FontSizeCS no slot CS. Modelo nativo em pt; JSON szCs e ApiTextPr.SetFontSize em meios pontos. Igual ao texto remove somente a propriedade deste nível. |
| 12-027 | Negrito de script complexo | Desenhado | Escritas · B complexo + reset individual no ⋯ | Graphics.SetFontSlot usa BoldCS no slot CS. False explícito difere de ausência. O rascunho por nível conserva esses estados; não copiar Bold comum para BoldCS. |
| 12-028 | Itálico de script complexo | Desenhado | Escritas · I complexo + reset individual no ⋯ | Graphics.SetFontSlot usa ItalicCS no slot CS. False explícito difere de ausência. Não copiar Italic comum para ItalicCS. |
| 12-029 | Forçar tratamento como script complexo | Desenhado | Escritas · Forçar escrita complexa | CTextPr.CS influencia GetFontSlotByTextPr no alcance dos pontos de código classificados; não promete transformar todos os caracteres ASCII. Reset individual no ⋯. |
| 12-030 | Direção do trecho de texto | Desenhado | Escritas · Texto RTL | CTextPr.RTL participa da resolução de slot. Não é o controle Bidi/direção do parágrafo nem comprova reordenação arbitrária de símbolos. Tooltip e implementação devem manter esse alcance; reset individual no ⋯. |
| 12-031 | Texto oculto | Preservar | Recursos · Efeitos preservados · Texto oculto · somente leitura | Vanish preservado no TextPr; efeito sobre o marcador não demonstrado. Sem edição ativa fictícia. |
| 12-032 | Ligaturas nativas | Preservar | Recursos · Ligaturas nativas · somente leitura | Ligatures existe no modelo, mas a rotina do marcador usa FillTextCode/MeasureCode, sem shaping. Não há Ligatures em fromToJSON.js. A ponte substitui TextPr pelo rPr parseado quando qualquer rPr muda: risco de perda de propriedade omitida pelo codec. Exigir diferenças por folha sobre cópia nativa e teste documental; não afirmar preservação por JSON integral. |
| 12-033 | Referência de fonte do tema | Preservar | Recursos · Efeitos preservados · Referência de fonte do tema · somente leitura | FontRef não equivale a AsciiTheme/HAnsiTheme/EastAsiaTheme/CSTheme. Preservar sem normalizar e sem inferir efeito do marcador a partir do TextPr genérico. |
| 12-034 | Idioma latino | Parcial | Formatação do marcador · Idioma | Lang.Val pode influenciar os formatos por extenso. Seletor demonstrativo tem quatro idiomas + herança; implementação exige catálogo real, LCID e valor efetivo. |
| 12-035 | Idioma do leste asiático | Desenhado | Escritas · Idioma asiático | Lang.EastAsia participa de GetFontSlotByTextPr com Hint. Seletor demonstrativo separado de Lang.Val; implementação requer LCID, catálogo real e valor efetivo. Reset individual igual ao texto. |
| 12-036 | Idioma bidirecional | Preservar | Escritas · Idioma complexo · somente leitura | Lang.Bidi é distinto de Lang.Val/EastAsia. Efeito no desenho do marcador não demonstrado; preservar o valor importado, sem editor ativo fictício. |
| 12-037 | Recursos OpenType de cada nível | Consulta desenhada; efeito não demonstrado | Recursos · Consulta por escrita, família e face + catálogo real | Correção da auditoria: WriterToJSON.SerTextPr chama CTextPr.ToJson(true), que escreve fontFeatures; FromJson também lê. O JSON do nível preserva FontFeatures. A limitação demonstrada é de desenho: NumBidiDraw usa FillTextCode/MeasureCode, sem shaping das tags. Consulta de nove catálogos reais, sem botões ativos de features. Round-trip DOCX e efeito documental continuam não certificados. |

## Referências de parágrafo do nível

| ID | Opção referenciada | Situação |
| --- | --- | --- |
| 07-001 | Alinhamento horizontal | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 07-002 | Recuo à esquerda | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 07-003 | Recuo à direita | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 07-004 | Recuo da primeira linha | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 07-005 | Espaço antes em pontos | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 07-006 | Espaço depois em pontos | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 07-007 | Espaço antes automático | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 07-008 | Espaço depois automático | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 07-009 | Regra de entrelinha | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 07-010 | Valor da entrelinha | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 07-011 | Não espaçar parágrafos do mesmo estilo | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 07-012 | Manter linhas juntas | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 07-013 | Manter com o próximo | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 07-014 | Controle de viúvas e órfãs | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 07-015 | Quebra de página antes | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 07-016 | Nível estrutural | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 07-017 | Direção do parágrafo | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 07-018 | Alinhamento distribuído | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 07-019 | Suprimir números de linha | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 07-020 | Espaço antes em linhas | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 07-021 | Espaço depois em linhas | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 07-022 | Espaço antes percentual | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 07-023 | Espaço depois percentual | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 09-001 | Posição de cada parada | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 09-002 | Alinhamento de cada parada | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 09-003 | Remover uma tabulação herdada | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 09-004 | Líder sem preenchimento | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 09-005 | Líder com pontos | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 09-006 | Líder com hífens | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 09-007 | Líder com ponto médio | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 09-008 | Líder com sublinhado | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 09-009 | Excluir todas as paradas próprias | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 09-010 | Tabulação decimal | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 09-011 | Tabulação de barra | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 09-012 | Tabulação de numeração interna | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 10-001 | Borda superior — presença: contínuo ou nenhum | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 10-002 | Borda superior — espessura em oitavos de ponto | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 10-003 | Borda superior — distância em pontos | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 10-004 | Borda superior — cor rgb | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 10-005 | Borda inferior — presença: contínuo ou nenhum | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 10-006 | Borda inferior — espessura em oitavos de ponto | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 10-007 | Borda inferior — distância em pontos | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 10-008 | Borda inferior — cor rgb | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 10-009 | Borda esquerda — presença: contínuo ou nenhum | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 10-010 | Borda esquerda — espessura em oitavos de ponto | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 10-011 | Borda esquerda — distância em pontos | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 10-012 | Borda esquerda — cor rgb | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 10-013 | Borda direita — presença: contínuo ou nenhum | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 10-014 | Borda direita — espessura em oitavos de ponto | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 10-015 | Borda direita — distância em pontos | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 10-016 | Borda direita — cor rgb | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 10-017 | Borda entre parágrafos — presença: contínuo ou nenhum | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 10-018 | Borda entre parágrafos — espessura em oitavos de ponto | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 10-019 | Borda entre parágrafos — distância em pontos | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 10-020 | Borda entre parágrafos — cor rgb | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 10-021 | Cor de tema nas bordas | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 10-022 | Cor de fundo do parágrafo | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 10-023 | Sem fundo versus fundo herdado | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 10-024 | Padrão de sombreamento | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 10-025 | Cor do padrão | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |
| 10-026 | Fundo de tema | Transporte nativo amplo; sem editor/efeito integral demonstrado neste contexto |

## Fonte avançada do marcador · complemento de 24/10/2026

Incluído nas quatro telas: Formatação / Escritas / Recursos. As onze propriedades novas são fontAscii, fontHAnsi, fontEastAsia, fontCS, sizeCS, boldCS, italicCS, hint, forceCS, rtl e langEastAsia. Cada nível conserva ausência separada do valor efetivo; origem fica no menu/tooltip e o ⋯ permite retorno individual ao texto. Tema cabeçalhos/corpo usa o mesmo seletor de cada escrita. A prévia permanece lateral, com rolagem única no corpo.

Recursos consulta os nove catálogos reais por escrita, família e face: Minion3 Regular/Bold44 e Italic/BoldItalic42; SourceSerif4 Regular/Bold24 e Italic/BoldItalic23; ZapfDingbats0. Variante de caractere1…9 substitui rótulos ingleses cvXX. Ligaturas, Lang.Bidi e efeitos sem consumo demonstrado permanecem somente leitura; a mensagem essencial explica o limite de OpenType. Não há controles de edição fictícios dessas tags.

Evidência adicional no SDK: NumBidiDraw.handleBidiFlow em Num.js1159 usa GetFontSlotByTextPr; FontClassification.js264 considera RFonts.Hint, Lang.EastAsia, CS e RTL conforme os pontos de código. Graphics.js1050 resolve RFonts pelo tema e SetFontSlot1062 usa os quatro slots e FontSizeCS/BoldCS/ItalicCS; textmeasurer.js229 faz seleção equivalente. CTextPr.ToJson16960/17033 e FromJson17042/17200 transportam os slots/temas/fontFeatures; fromToJSON.js7768 delega a esse serializador.

Preservação exige diferenças por folha sobre cópia nativa do TextPr. Ligatures existe no modelo, mas não aparece em fromToJSON.js; a ponte commands.js349 substitui TextPr pelo rPr parseado ao mudar qualquer rPr. Isso é risco rastreado no código, sem reprodução documental nesta fase; não afirmar que substituição integral via JSON preserva todas as propriedades. Corrigir e testar pertence à implementação.

Os oito caminhos de gravação e quatro de descarte incluem as onze novas propriedades nos nove níveis. A criação de lista usa etapas do protótipo para limpar estados avançados e vínculos anteriores; nível1 associa o estilo aberto e demais níveis começam sem vínculo. Essas etapas são recurso da simulação do Figma, sem prescrever arquitetura de runtime para o aplicativo.

Conferência no navegador interno: nível1 Source Serif4/14pt/negrito complexo → nível2 Minion3/11pt/desligado → nível1 restaurado; Aplicar confirmou; alteração posterior para16pt → Cancelar → reabrir restaurou14pt; consulta da escrita complexa mostrou SourceSerif4Bold24recursos; nova lista restaurou Minion3/11pt/B desligado e nível2 sem vínculo. A validação é da simulação, não de DOCX.

Biblioteca: Aba7:77 preserva40px; selecionada usa InterMedium e indicador3px. Nenhum novo conjunto foi necessário:34conjuntos/274variantes. Exemplos nativos por instâncias: [Escritas](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=270-2030), [Recursos](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg?node-id=270-3025). [Captura de Escritas](fonte-avancada-marcador-escritas.png), [Recursos](fonte-avancada-marcador-recursos.png), [IDs](fonte-avancada-marcador-ids.json). Capturas anteriores desta aba são históricas.

Este complemento encerra a lacuna visual de fonte avançada do marcador. A revisão integral das demais abas e as pendências de numeração listadas acima continuam abertas; não se declara cobertura integral das475entradas.
