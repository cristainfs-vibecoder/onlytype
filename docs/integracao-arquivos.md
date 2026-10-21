# Integração com arquivos originais

## Contrato

O editor local abre o caminho escolhido explicitamente pelo usuário ou informado pelo Codex. DOCX, XLSX, PPTX e PDF permanecem no mesmo caminho e formato. Não há envio a um servidor externo, catálogo global de documentos recentes ou montagem da pasta pessoal na máquina virtual.

Uma ponte Node.js, sem dependências de execução adicionais, serve a interface em 127.0.0.1:4319 e usa a API oficial do ONLYOFFICE. O motor recebe apenas a cópia de trabalho do arquivo escolhido. Os callbacks autenticados retornam o resultado à ponte, que grava o original. A interface de exemplo deixa de ser a entrada operacional.

Um auxiliar Swift usa NSFileCoordinator para leitura e substituição, inclusive de arquivos no iCloud. Antes de substituir o original, confere identidade física e SHA-256 contra a última versão conhecida. Mudança externa, remoção, troca de destino por symlink ou falha de escrita bloqueia a substituição. O resultado recebido fica preservado localmente para salvar uma cópia de recuperação.

O estado das sessões e as cópias de recuperação ficam em data/, local e privado, fora do iCloud. As gravações de estado são atômicas. Reabrir um documento não reutiliza o documento de outra conversa: sua URL tem um identificador explícito.

O status da barra externa representa a gravação no arquivo original. O status interno do ONLYOFFICE representa seu cache. A ponte solicita forcesave após o editor confirmar o envio das alterações; Salvar original aguarda essa confirmação. Callbacks são serializados por documento, respostas de pedidos antigos não limpam alterações posteriores, e o salvamento final encerra a chave de edição.

## Execução

- [x] Auxiliar nativo: testes reais de leitura, substituição, conflito, remoção, permissões e nomes Unicode; implementar e compilar.
- [x] Ponte: testes de JWT, callbacks, gravação física, recuperação, ordem de callbacks e reabertura após reinício; implementar módulos pequenos de arquivos, sessões, HTTP e API do motor.
- [x] Interface: seletor nativo ou caminho explícito, editor em português, status do original, salvamento automático, Salvar original e cópia de recuperação.
- [x] Inicialização: iniciar a ponte com o serviço existente, desativar a demonstração e preservar os volumes. Não criar repositório, branch ou commit.
- [x] Verificação: suíte local, edição real no navegador interno, conflito real e leitura do DOCX gravado; repetir no iCloud com arquivo fictício; atualizar README e deixar a entrada operacional aberta.

## Resultado da verificação

Em 21/10/2026, 26 testes passaram sem falhas ou testes ignorados. Incluem interrupção real do processo após receber uma recuperação e escrita externa durante a preparação da substituição. A revisão independente dos três riscos de persistência não encontrou pendências após as correções.

O navegador interno editou documentos fictícios locais e no iCloud; a leitura do DOCX no mesmo caminho confirmou o texto gravado. Um conflito real preservou a alteração externa e permitiu salvar a edição do navegador numa recuperação separada. O motor e a ponte reiniciaram mantendo as sessões, com a demonstração desativada.

## Verificação de riscos

Testar arquivo removido ou substituído externamente; nome com espaços e acentos; callback sem assinatura ou com corpo adulterado; callback antigo após salvamento final; falha de gravação sem perda da recuperação. A sincronização com outros dispositivos do iCloud depende do serviço da Apple e não é comprovada por um teste local.

## Referências

- https://api.onlyoffice.com/docs/docs-api/usage-api/callback-handler/
- https://api.onlyoffice.com/docs/docs-api/additional-api/command-service/forcesave/
- https://developer.apple.com/documentation/foundation/nsfilecoordinator

## Integridade dos catálogos de fontes

Correção de 21/10/2026: marcadores de revisão iguais não comprovam que o editor e o conversor ainda usam o mesmo catálogo. Foi observada uma instalação com 776 famílias no editor, mas apenas 19 no conversor; a exportação incorporava fontes substitutas e deformava os glifos, embora o DOCX permanecesse íntegro.

A publicação pelo `allfontsgen` oficial agora calcula previamente os hashes dos dois catálogos e de `font_selection.bin`, publica o recibo `.mac-fonts-catalog.sha256` e confere os destinos antes de confirmar a revisão. A verificação existente na inicialização, abertura/retomada e sincronização periódica rejeita recibo ausente ou divergência de conteúdo, mesmo com tamanho e marcadores preservados. A mesma instalação reconstrói os artefatos e restaura também o recibo anterior em caso de falha. Não foi acrescentado temporizador nem reinício do motor de edição.

Verificação: regressões executam os scripts reais em diretório temporário e cobrem catálogos não vazios alterados, seleção corrompida, migração sem recibo e sobrescrita concorrente durante a publicação, com rollback. Amostra fictícia exportada pelo menu nativo preservou Robertson Alternate e as quatro variantes de Minion 3, acentos e espaçamento. A peça de 20 páginas foi reexportada pelo mesmo caminho e conferida com as fontes incorporadas, os hyperlinks e o DOCX original preservados.

## Edição opcional de estilos

Decisão de 21/10/2026: preservar os princípios nativos e leves também no ONLYOFFICE. A janela “Editar estilo…” usa o mecanismo oficial de plugins e é carregada somente quando solicitada, sem autostart, observadores de seleção ou processamento contínuo por tecla. Fonte e parágrafo alteram o estilo nomeado pelas APIs `ApiStyle.GetTextPr/SetTextPr` e `GetParaPr/SetParaPr`; o motor mantém ocorrências, herança, formatação direta, paginação e histórico. Apenas propriedades modificadas na janela são enviadas ao motor.

A API pública de menu contextual dos plugins atende ao documento, não ao menu da galeria de estilos. Para essa lacuna específica, dois módulos de interface (`view/Toolbar.js` e `controller/Toolbar.js`) recebem um único item adicional que chama o plugin pelo mecanismo nativo. Nenhum SDK de documento ou motor foi alterado. É uma adaptação interna, não uma extensão pública da galeria: suporta exclusivamente DocumentServer Community ARM64 `10.0.0-169`, com SHA-256 dos dois originais fixado em `extensions/style-editor/menu-patch.mjs`. Atualizações incompatíveis desativam a extensão em vez de adaptar silenciosamente. Uma alternativa sem patch seria abrir o plugin separadamente, perdendo o menu solicitado e o alvo exato do estilo clicado.

Controle local, executado na raiz do projeto:

- `node scripts/style-editor.mjs enable --test ID`: habilita apenas a sessão fictícia indicada.
- `node scripts/style-editor.mjs enable`: habilita para documentos DOCX.
- `node scripts/style-editor.mjs disable`: desabilita e restaura JS/gzip originais; reabra a aba para deixar de usar a interface já carregada.
- `node scripts/style-editor.mjs status`: informa a habilitação, sem dados dos documentos.

Backups e estado ficam em `data/style-editor/`. Antes de modificar os assets, o instalador grava estado atômico desabilitado e journal com os hashes aceitos. Uma instalação interrompida é revertida no próximo `sync`; arquivos desconhecidos não são sobrescritos. O lock nativo `shlock`, já usado pela sincronização de fontes, serializa instalações e recupera locks de processos encerrados. O startup da ponte reconcilia a extensão uma vez, sem temporizador adicional, com limite de 20 segundos; comandos Docker têm limite de 5 segundos. Falha na extensão não impede iniciar o editor básico. A invalidação do cache usa exclusivamente o utilitário oficial `documentserver-flush-cache.sh`, preservando a revisão do catálogo de fontes do Mac. Não reinicia os serviços de edição.

Verificação: documento fictício com duas ocorrências do mesmo estilo, um trecho em itálico manual e um parágrafo Normal de controle. Fonte, negrito, alinhamento e espaçamento do estilo persistiram no DOCX; o trecho manual e o Normal permaneceram preservados. Desfazer/refazer, Cancelar e reabertura foram conferidos no navegador interno. A restauração real conferiu hashes idênticos aos originais. Testes automatizados também simulam interrupção real do instalador, assets mistos, recriação dos assets e incompatibilidade de versão/hash. Não houve edição da peça jurídica para esses testes. Não foi realizado benchmark de desempenho; a integração não mantém trabalho ativo quando a janela está fechada.

Referências oficiais: [ApiStyle](https://api.onlyoffice.com/docs/office-api/usage-api/document-api/ApiStyle/), [comandos de plugin](https://api.onlyoffice.com/docs/plugins/interacting-with-editors/overview/how-to-call-commands/) e [limites do menu contextual](https://api.onlyoffice.com/docs/plugins/customization/context-menu/).

### Janela Modificar estilo, versão 2

Conceito visual adaptado de `SuperDoc/prototypes/editor-de-estilos`; componentes copiados localmente de `SuperDoc/src` para `extensions/style-editor/ui/src/shared`, com origem registrada. Nenhum import de execução aponta para SuperDoc ou Quill. O pacote de interface mantém React/ReactDOM 19.2.0 em cópia única, Base UI 1.7.0 e Fluent Icons 2.0.343; esbuild 0.25.12 é ferramenta de build. Não há novo serviço permanente, dependência do backend ou instância do editor para a prévia HTML aproximada. JavaScript minificado: aproximadamente 460 KB; CSS: 55 KB, antes de compressão. Não foi feito benchmark de digitação/documentos grandes.

`npm run build:styles` compila a interface e publica arquivos com hash de conteúdo, evitando cache de versões anteriores. Assets e manifesto são escritos atomicamente, com permissão de leitura para o servidor web; o manifesto só muda depois dos assets. A limpeza vem depois. Build e instaladores compartilham `data/extensions-install.lock`. A instalação continua opcional, guardada por versão/hash e reversível pelos comandos anteriores; preserva também a revisão de cache da grade visual.

Mapeamento comprovado na versão instalada:

| Controle | API e unidade nativa |
| --- | --- |
| Catálogo, nome, tipo, base, vínculo | `GetAllStyles`, `GetStyle`, `GetName`, `GetType`, `ToJSON` somente leitura; identidade não é recriada. |
| Baseado em | `ApiStyle.SetBasedOn`, com verificação prévia de tipo e ciclo. Não altera estilo seguinte. |
| Família, tamanho, negrito, itálico, cor | `ApiTextPr.SetFontFamily/SetFontSize/SetBold/SetItalic/SetColor`; tamanho em meios pontos, cor por `Api.Color`. Família altera os slots segundo a semântica nativa. |
| Decoração e espaçamento de caracteres | `SetUnderline` simples, `SetStrikeout`, `SetDoubleStrikeout`, `SetCaps`, `SetSmallCaps`, `SetHighlight`, `SetVertAlign`, `SetSpacing` em twips e `SetPosition` em meios pontos. |
| Alinhamento, recuos e espaçamentos | `ApiParaPr.SetJc`, `SetIndLeft/Right/FirstLine`, `SetSpacingBefore/After` em twips; `SetSpacingLine` usa 240 por linha em auto, twips em exact/atLeast. |
| Fluxo e estrutura | `SetContextualSpacing`, `SetKeepNext`, `SetKeepLines`, `SetWidowControl`, `SetPageBreakBefore`, `SetOutlineLvl`. Outline público é **1..9**, embora a serialização seja 0..8. |
| Tabulações | `SetTabs` para esquerda/centro/direita; posições em twips. Decimal, barra e líderes especiais impedem a edição simplificada, sem apagar o que existe. |
| Bordas e fundo | `SetTop/Bottom/Left/Right/BetweenBorder`, apenas single/none comprovados, espessura em oitavos de ponto e distância em pontos; `SetShd` para cor de fundo. |
| Idioma | `ApiTextPr.SetLanguage`, texto latino; os idiomas eastAsia e bidi existentes são mantidos. |
| Lista e níveis | `GetNumPr`, `GetNumbering`, `GetLevel`, `LinkWithStyle`; `SetCustomType`, `SetStart`, `SetSuff`, `SetRestart` **booleano**, propriedades nativas de recuo e fonte do nível. |

As definições completas são lidas antes da escrita. `GetTextPr/GetParaPr` fornecem propriedades nativas que recebem somente os setters necessários; não há escrita por `Api.FromJSON`, substituição da definição ou recriação do documento. O teste de `FromJSON` descartou propriedades não expostas e essa via foi rejeitada. Uma definição diferente da lida faz a janela recusar a gravação; é uma comparação de snapshot, não um CAS/revisão transacional inventado. Validação acontece antes dos setters, mas o plugin não oferece dry-run ou transação com rollback próprio.

Listas são consultadas somente ao abrir a aba Numeração. O levantamento usa as referências públicas dos estilos e parágrafos, sem coletar texto. Overrides especiais, formatos desconhecidos e níveis vinculados a outro estilo são protegidos. `SetCustomType` reinicializa a tipografia do marcador na implementação instalada: por isso formato/composição/alinhamento são omitidos quando o nível contém tipografia própria. Os setters de outros campos preservam-na. **Atualizar lista prepara o rascunho; somente Aplicar/OK grava**. Alterações ainda não preparadas bloqueiam Aplicar/OK, evitando gravação parcial silenciosa.

A pedido do usuário, controles sem operação comprovada foram retirados, não simulados: resets genéricos/herdar, kerning, escala, NoProof, RTL, hifenização, recuos espelhados, sublinhados avançados e bordas além de simples. A interface mostra o resultado efetivo do estilo, sem rótulos “Herdado” nem ações de reset. Estilos vinculados ficam somente leitura, inclusive protegidos no comando. Estilo seguinte, visibilidade na galeria e prioridade não são editáveis. Descartar na lista restaura apenas o rascunho local.

As APIs não são intercambiáveis: Docs API configura a integração e o ciclo de arquivo; o plugin executa Office API via `callCommand`. Automation API/createConnector requer a oferta comercial correspondente, não usada nesta instalação Community. Document Builder standalone não foi encontrado no container e não é uma dependência desta janela.

Verificação da versão 2: amostra fictícia com duas ocorrências do estilo, trecho manual em itálico, comentários, par de estilos vinculados, idiomas latino/eastAsia/bidi, tabulação decimal com líder e nove níveis de lista. Fonte 16 pt/negrito, alinhamento, espaçamento 12 pt, tabulação à direita 72 pt, borda inferior simples, pt-PT, numeração romana iniciando em 3 e segundo nível sem reinício constam no DOCX gravado. Ocorrências, itálico manual, comentário, vínculo do par, tabulação especial e idiomas não alterados foram conferidos. Cancelar, Aplicar, OK e a sequência de Escape foram exercitados; Desfazer restaurou alinhamento/idioma, e um ciclo imediato Desfazer/Refazer restaurou a mudança usando os botões nativos. O histórico continua sujeito ao comportamento nativo do salvamento/coedição, sem histórico paralelo.

Limitação do próprio motor: a borda dupla da amostra foi normalizada para simples no primeiro salvamento, **inclusive numa cópia de controle sem o plugin**, editada pela interface nativa. Não se promete round-trip OOXML integral nem preservação de bordas duplas por esta versão. A extensão não adiciona um reparo de ZIP/OOXML para esconder essa limitação.

Conferência visual em 1280×800 e 375×812, temas claro/escuro. Os três botões móveis permaneceram na mesma linha (y=612 no iframe). Evidências locais em `Arquivos de trabalho/testes-estilos/`, incluindo capturas, DOCX de controle e verificações. A peça jurídica não foi usada nos testes. Referências: [ApiTextPr](https://api.onlyoffice.com/docs/office-api/usage-api/document-api/ApiTextPr/), [ApiParaPr](https://api.onlyoffice.com/docs/office-api/usage-api/document-api/ApiParaPr/), [ApiNumberingLevel](https://api.onlyoffice.com/docs/office-api/usage-api/document-api/ApiNumberingLevel/) e [Automation API](https://api.onlyoffice.com/docs/docs-api/usage-api/automation-api/).

Na reabertura por uma sessão nova e uma cópia física do DOCX, foram confirmados 16 pt, espaçamento 12 pt, alinhamento central, formato romano e segundo nível sem reinício. O JSON nativo usa `restart`, não o nome OOXML `lvlRestart`; teste de regressão cobre a leitura de zero sem escrita redundante. Reinícios em ancestral específico, não representáveis pelo setter booleano, protegem a lista inteira. A restauração real dos dois Toolbar.js devolveu exatamente os hashes originais; a versão 2 foi reativada depois. A revisão independente terminou sem achados acionáveis.

Execução final: build concluído e **119 testes, zero falhas**. Os 11 testes específicos da janela incluem propriedades nativas, estilo vinculado, snapshot desatualizado, tabulação especial, tipografia de marcador, reinício booleano/leitura JSON, rascunhos e integridade/permissões dos assets publicados. Capturas finais confirmam botões compactos à direita no desktop e três botões na mesma linha em 375×812. O override de tamanho e as abas temporárias de pesquisa/controle foram encerrados; permanece somente a amostra de entrega, além da aba jurídica preservada.

Polimento dos controles: `readStyle` consulta `GetDefaultTextPr/GetDefaultParaPr` e somente a cadeia de estilos-base do estilo aberto, combinando os valores públicos para apresentação. `false` e zero explícitos não são confundidos com ausência; nenhuma definição é materializada ou gravada por abrir a janela. Os switches são binários e correspondem à condição efetiva. O tipo ocupa a primeira posição da identidade e o nome redundante foi retirado. As duas setas de cada stepper têm `tabIndex=-1`; Tab entra no campo, e ↑/↓ usam o ajuste numérico existente. O foco de teclado usa uma borda interna no stepper inteiro, sem o contorno recortado do input; clique de mouse não desenha esse contorno.

Verificação do polimento: amostra nova com itálico/sublinhado ativos pelo estilo-base e negrito desligado, comparada aos controles nativos. Abrir, navegar por teclado e cancelar manteve o SHA-256 do DOCX original. Desligar Sublinhado e aplicar gravou apenas a exceção `w:u=none` no estilo de teste; a base continuou `single` e o itálico continuou ligado. Os testes de componentes conferem a exclusão das setas da ordem de Tab; testes de leitura conferem valores da base/documento e preservação de falso/zero. Suíte completa: 123 testes sem falhas.

A janela de estilos não oferece alternância própria de tema: a configuração inicial `theme-type` e o evento oficial `Asc.plugin.onThemeChanged` acompanham o tema global do editor. Não há preferência de tema independente nesta janela. O botão interno de fechar foi removido; permanece o X nativo da moldura, além de Cancelar/OK no rodapé. O teste de renderização confere a ausência dos controles duplicados e a presença do seletor de estilo. Build e 14 testes direcionados passaram; na janela instalada foram conferidos o tema inicial recebido do editor e o único X nativo.

## Componentes visuais do Quill

A base visual reutilizável da ponte fica em `public/components/quill/`. `design-system.css` é uma cópia integral de `Quill/src/design-system.css`, com os tokens de tema claro e escuro. `components.css` reaproveita as regras reais de Button e IconButton de `Quill/src/styles.css` e acrescenta somente a fonte local e um campo HTML nativo com os mesmos tokens. Há variantes primary, secondary, danger e ghost, estados desabilitado/carregando, foco por teclado e movimento reduzido.

A Inter variável e sua licença ficam em `fonts/`. `icons.svg` contém os 13 ícones Fluent extraídos de `@fluentui/react-icons` 2.0.343, com a licença em `ICONS-LICENSE.txt`. Esses componentes visuais usam HTML e CSS, sem acrescentar React ou dependências de execução à ponte. `catalog.html` permite conferir os dois temas servindo essa pasta como arquivos estáticos; é um catálogo de componentes, sem operações de arquivo.

Para usar, carregar `design-system.css` antes de `components.css`, aplicar as classes `ui-button ui-button--primary` (ou a variante desejada), `icon-button` e `ui-field`, e referenciar os símbolos de `icons.svg`. Botões somente com ícone precisam de `aria-label` e `title`; carregamento mantém o nome acessível e usa `aria-busy="true"`, `disabled` e `ui-button-spinner`. Atributo `data-theme="dark"` seleciona o tema escuro. Os estilos pertencem à interface externa; a tipografia do documento permanece sob responsabilidade do motor.

A tela operacional usa esse kit em temas claro e escuro: barra com Abrir arquivo e Abrir por caminho, navegação lateral hierárquica de pastas, breadcrumbs, miniaturas A4 e Escolher destino junto aos modelos. O caminho completo fica no formulário recolhível, que recebe foco ao abrir e fecha com Escape. A navegação preserva o foco do teclado; Atualizar relê a raiz e a pasta atual e volta à raiz se a subpasta foi removida. O destino tem grupo acessível próprio e mostra somente o nome da pasta, com o caminho no tooltip. Não há textos explicativos permanentes. O botão de sol/lua na barra alterna os tokens originais do Quill e lembra a escolha em `localStorage` (`onlyoffice-local-theme`). `theme.js` restaura a preferência antes das folhas de estilo; sem preferência válida, inicia claro. O botão também permanece na barra compacta do documento. A aparência do editor nativo continua sob controle do ONLYOFFICE.

A ponte serve somente os caminhos explícitos de CSS, sprite SVG e fonte WOFF2 necessários ao kit; não expõe diretórios nem o catálogo de demonstração. A barra de documento mantém 40 px e as ações nativas da integração, incluindo Salvar original, Mostrar no Finder e Recuperar quando necessário. Sessões, callbacks, salvamento e o motor do ONLYOFFICE mantêm seus contratos. O conceito aprovado está em `Arquivos de trabalho/conceito-quill/`; a conferência desta integração está em `Arquivos de trabalho/interface-quill/`.

## Grade visual de documentos

Decisão de 21/10/2026: acrescentar a grade de referência na aba **Ver**, separada do encaixe de objetos. O SDK instalado fornece os comandos de grade no editor de apresentações, mas não no editor de documentos. A adaptação reutiliza a geometria e o desenho das páginas do próprio motor. A abordagem do LibreOffice foi consultada em `sw/source/core/view/viewsh.cxx`, `svx/source/svdraw/svdpagv.cxx` e `svx/source/svdraw/svdsnpv.cxx`: exibição e encaixe são capacidades distintas; nenhuma biblioteca ou código do LibreOffice foi incorporado.

`extensions/grid/grid.js` mantém os comandos da aba Ver em `Common.UI.CheckBox` e `Button`. A janela aprovada usa `Common.UI.Window` para modalidade, centralização e fechamento, com os componentes Quill isolados em Shadow DOM. `dialog.html`, `dialog.css` e `dialog.js` implementam o painel de 482 px, os steppers de 96 × 32 px e a prévia com a geometria da primeira página do documento. Os controles oferecem ativação, espaçamentos horizontal/vertical em pontos, origem nas margens ou coordenadas próprias, intervalos de exibição, linhas verticais opcionais, Restaurar padrão, Cancelar e Aplicar. A preferência `onlyoffice-local-document-grid-v1` fica no `localStorage` da origem do editor. Ela é uma preferência deste navegador, não uma configuração de grade gravada no DOCX nem um backup incluído no Git.

A janela herda o tema de interface do próprio ONLYOFFICE por `Common.UI.Themes.isDarkTheme()`. Enquanto aberta, acompanha `uitheme:changed`; o listener é removido ao fechar. Não há seleção de tema própria, preferência duplicada, observador ou consulta periódica. O tema da barra externa da ponte continua separado do tema nativo do editor, conforme a integração existente.

Revisão da exibição: `showVertical` e `showHorizontal` controlam separadamente cada direção, inclusive permitindo ocultar ambas. `showHorizontal` inicia verdadeiro ao migrar preferências antigas, preservando o desenho anterior. Linhas exibidas e Intervalos ficam em ilhas tonais separadas. Intervalos usa duas linhas de rótulo + stepper de 96 px, alinhados verticalmente, e desabilita somente o intervalo da direção oculta. Foram testadas as quatro combinações no pintor, a migração e a persistência. Na janela instalada, ocultar horizontais removeu-as da prévia e desabilitou apenas “Horizontal a cada”; os dois alinhamentos mediram diferença de centro de 0 px. Suíte completa desta revisão: 121 testes sem falhas.

`extensions/grid/bundle.mjs` incorpora os tokens, componentes, fonte e ícones locais do Quill no runtime instalado. Os tokens são aplicados ao contêiner do painel para preservar também os aliases no tema escuro. Os assets fazem parte do hash do controller; não há download de CDN nem dependência nova. Medição desta revisão: runtime completo com 126.776 bytes, 65.934 bytes com gzip; fonte registrada apenas na primeira abertura. Verificação real no DOCX fictício: temas claro e escuro escolhidos na aba Ver, modal centralizado e clicável, steppers, prévia, Aplicar e reabertura com valores persistidos. Suíte completa: 119 testes sem falhas, incluindo herança de tema e remoção do listener.

Quando ativada, a extensão envolve apenas o pintor de tela `CPage.Draw` da versão fixada. As páginas desenhadas são as escolhidas pelo fluxo nativo, que já controla visibilidade, zoom e rolagem; não há paginação própria, observador, polling, listener por tecla ou outra dependência. As coordenadas vêm da página nativa, inclusive suas margens. Linhas densas demais são omitidas em múltiplos do intervalo, preservando a origem. O desenho é restrito ao canvas `id_viewer`; exportação, conteúdo, seleção e histórico continuam no motor. Desativar a grade restaura o pintor original.

A alteração em disco limita-se a `controller/ViewTab.js` e seu gzip. O runtime é incorporado pelo instalador sem modificar os SDKs. A lacuna exige acesso a nomes privados compilados: `api.wa`, `Fc.cl`, `CPage.ti`, dimensões/margens e `FPf`. Eles são suportados exclusivamente em Community ARM64 **10.0.0-169**, com os hashes dos dois SDKs e do controlador original fixados em `extensions/grid/patch.mjs`. Um SDK incompatível faz o instalador desativar e restaurar apenas o controlador que ele reconhece como seu; arquivos desconhecidos nunca são sobrescritos.

Controle na raiz do projeto:

- `node scripts/grid.mjs enable`: instala ou atualiza a adaptação local.
- `node scripts/grid.mjs status`: consulta versão, revisão e estado.
- `node scripts/grid.mjs disable`: restaura JS e gzip originais.
- `node scripts/grid.mjs sync`: reconcilia a instalação habilitada; é chamado uma vez na inicialização da ponte, após os estilos.

Reabrir a aba carrega a nova interface; abas já abertas mantêm seu código até serem reabertas. Backups e journal ficam em `data/grid/`. A instalação usa `shlock`, escrita atômica e rollback; uma instalação interrompida é revertida no próximo `sync`. O journal começa antes das leituras de pré-validação, de forma que uma falha transitória não abandona uma instalação ativa. Tanto o JS quanto o conteúdo descomprimido do gzip em uso precisam ser originais ou patches reconhecidos; pares mistos após uma interrupção são recuperados independentemente, e gzip desconhecido não é sobrescrito. A invalidação de cache preserva as revisões de fontes e estilos, e o instalador de estilos preserva a revisão da grade. Os dois instaladores compartilham `data/extensions-install.lock`, serializando a atualização dos arquivos, estados e cache. Nenhum serviço de edição foi reiniciado para instalar ou testar.

Verificação em `Arquivos de trabalho/testes-grade/`: espaçamentos, origem própria, intervalos, Cancelar/Padrão, zoom de 100%/120% e rolagem a 200%, fundo claro/escuro, digitação, desfazer/refazer e salvamento/reabertura em DOCX fictício. O DOCX gravado contém o texto esperado e nenhum objeto de desenho; o PDF exportado pelo menu nativo foi renderizado e conferido sem a grade. A restauração real devolveu o SHA-256 original `0bde609a666d5c47c0da749312664f9a58c70032a97c40f0d727b43d842f8688`; os SDKs permaneceram inalterados. Os testes automatizados também cobrem recriação de assets, interrupção do instalador, falha transitória na reconciliação, incompatibilidade, gzip desconhecido, recuperação de pares mistos e operações concorrentes dos instaladores de grade e estilos.

Medição pontual no documento de uma página a 100%, cinco lotes de vinte chamadas síncronas do pintor: mediana aproximada de 0,005 ms sem grade e 0,020 ms com grade. Mede somente a submissão JavaScript do desenho; não mede composição/GPU, FPS, digitação ou documentos grandes. Não demonstra ausência de regressão de desempenho nesses cenários.

A revisão independente foi concluída após as correções de recuperação e cache. A execução final de `npm test` passou com **98 testes, zero falhas**. A confirmação por Enter foi verificada na janela real; um ciclo simulado de `pagehide/pageshow` com `persisted:true` preservou o pintor e a preferência ativa. A extensão não instala listener de encerramento: seus recursos pertencem ao iframe e são liberados com ele. A navegação de histórico real com BFCache não foi medida.


## Cabeçalho simplificado

Em 21/10/2026, os controles de avatar, modo “Editando” e retorno aos arquivos foram ocultados no cabeçalho do editor. A lupa nativa conserva exatamente seu espaço e posição: `visibility: hidden` nos três contêineres preserva a geometria, remove sua interação e os exclui da navegação por teclado. A barra da ponte mantém suas próprias ações.

A configuração pública `customization.layout.header` para modo/avatar pertence à personalização white label da edição Developer; não está disponível nesta Community. A adaptação local limita-se a um bloco CSS no HTML do editor de documentos e seu gzip, sem modificar licenças, JavaScript do motor, conteúdo ou eventos. `extensions/header/patch.mjs` fixa a versão ARM64 `10.0.0-169` e os hashes originais do HTML e do módulo de cabeçalho. Arquivos desconhecidos são recusados.

`node scripts/header.mjs enable` aplica; `disable` restaura os originais; `status` consulta; `sync` reconcilia na inicialização. Backups e journal ficam em `data/header/`, com o mesmo lock dos instaladores de grade e estilos. A invalidação oficial de cache preserva as três revisões; mudanças no catálogo de fontes reaplicam a revisão do cabeçalho antes de entregar a configuração do editor, sem novo temporizador. Nenhum serviço de edição foi reiniciado.

Verificação: restauração real confirmou HTML e gzip byte a byte com seus SHA-256 originais. Testes cobrem versão/hash, gzip desconhecido, interrupção, arquivos recriados e preservação das revisões no cache. No DOCX fictício, a lupa permaneceu em `(1240, 28)` antes/depois, com os três alvos ocultos. Na aba existente, ficou em `(1299, 28)`, também igual à posição anterior. A recarga ocorreu com estado limpo, sem alterações pendentes. Evidência em `Arquivos de trabalho/limpeza-cabecalho/`. A automação não conseguiu acionar controles nativos no iframe; a conferência de interação ficou limitada à visibilidade, geometria e alvo do ponteiro. A execução geral terminou com 108 testes aprovados e uma falha de sintaxe em `tests/style-dialog.test.mjs:19`, arquivo com alterações concorrentes fora deste ajuste; os testes de cabeçalho, instalação, cache e integração HTTP passaram.

Referências: [personalização padrão](https://api.onlyoffice.com/docs/docs-api/usage-api/config/editor/customization/customization-standard-branding/) e [personalização white label](https://api.onlyoffice.com/docs/docs-api/usage-api/config/editor/customization/customization-white-label/).

### Experimento isolado de recuo após título — 21/10/2026

O protótipo e seu benchmark permanecem fora da instalação de uso diário, em `Arquivos de trabalho/prototipo-recuo-seguinte/`. A prova de conceito do motor passou em 58 verificações de comportamento/exportação. O benchmark posterior usou o navegador interno, documentos fictícios de 9 e 274 páginas, 12 execuções de interação e 12 de Gravar/force-save. Digitação e rolagem ficaram próximas do controle; no grande, o P95 mediano de digitação passou de 36,3 para 39,1 ms e o pico observado de heap JavaScript de 158 para 166 MiB. A gravação normal acrescentou aproximadamente 0,2 s nos dois tamanhos. Método, faixas e 176 conferências estão em `desempenho/RESULTADO-DESEMPENHO.md` e seus dados brutos.

O limite do Gravar foi reproduzido e corrigido depois, somente no clone descartável `onlyoffice-indent-save`. O módulo final v3 carrega no SDK do navegador e no trabalhador nativo de salvamento; os três ganchos abrangem leitura do modelo, preparação da escrita e projeção das propriedades do parágrafo. O leitor restaura os recuos originais antes da reprodução do histórico. O callback guarda o DOCX produzido pelo servidor sem reescrever seu ZIP. A notificação nativa de recálculo das propriedades personalizadas foi estendida somente para mudanças na regra, corrigindo também a atualização visual ao desfazer/refazer pela barra nativa.

Foram testados marcar/desmarcar, parágrafos já escritos, novos por API e por Enter/digitação, Gravar repetido, reabertura dos bytes salvos com nova chave e desfazer/refazer após Gravar/exportar. A revisão final confirmou cinco force-saves de status 6 e reabriu as versões finais de 13 parágrafos, ativa e desativada. A conferência acumulada da correção passou em 2310 comparações por estado/parágrafo/arquivo, incluindo PDF renderizado e coordenadas: primeira linha nova 72→108 pt ao desmarcar, corpo com recuo manual/margem própria 90→144 pt, corpo não afetado mantido em 108 pt. Evidências e limites estão no `RESULTADO.md` do protótipo e em `salvamento/`.

Não há trabalho adicional por tecla/seleção; a busca dos parágrafos afetados ocorre na abertura/gravação e em mudanças da regra no histórico. O benchmark completo não foi repetido após essa correção e seus números anteriores não medem a revisão final. O patch ainda usa aliases privados e não deve ser instalado como solução definitiva: exige alteração mantida no fonte/build e validações de interface, renomeação, colaboração e estruturas complexas. O aplicador fixa a imagem e os hashes de ambos os SDKs. O SDK principal manteve seu SHA-256 original e não recebeu nenhum patch deste estudo; o clone/abas foram encerrados.

## Painel lateral de estilos

Extensão oficial `panelRight`, restrita a DOCX no motor 10.0.0-169. O botão, recolhimento, largura e cabeçalho pertencem ao ONLYOFFICE. A lista reutiliza os componentes e tokens locais: busca e cartões contendo somente o nome formatado, com menu de edição, sem subtítulos. Os cartões usam uma superfície de papel clara para mostrar inclusive cores escuras do documento sem alterá-las para o tema da interface.

`GetAllStyles`, `ToJSON` e as propriedades padrão alimentam uma prévia HTML aproximada de fonte, tamanho, cor, decoração, numeração inicial e recuos. A prévia não substitui a paginação nem o contador real de cada parágrafo. Aplicar usa somente `ApiParagraph.SetStyle` nos parágrafos selecionados, ou no atual se não houver seleção. Estilos de caractere exigem seleção e usam `ApiRange.SetStyle`. Não há limpeza de formatação direta nem reconstrução dos estilos. A janela Geral/Fonte existente é aberta com `Asc.PluginWindow`, manifesto próprio e comunicação oficial `sendToPlugin`/`attachEvent`; Cancelar não grava o rascunho.

O catálogo é lido na abertura, ao reabrir o painel e após fechar a edição do estilo. Mudanças externas na definição de estilos podem exigir recolher/reabrir o painel. A indicação do parágrafo atual usa `onTargetPositionChanged` e uma leitura pequena, serializada, sem reler o catálogo a cada seleção. Um `IntersectionObserver` restrito à raiz do painel suspende essas leituras quando ele está recolhido. Não há polling, varredura do DOM do editor, nova dependência, serviço adicional ou patch interno do motor para este painel. A renomeação atualiza o painel após fechar o diálogo; a galeria nativa superior pode manter o nome antigo até reabrir o documento, conforme a limitação já reproduzida do `SetName` nativo.

Controle, na raiz do projeto:

- `node scripts/style-panel.mjs enable --test ID`: libera apenas um DOCX fictício.
- `node scripts/style-panel.mjs enable`: libera nas próximas aberturas de DOCX.
- `node scripts/style-panel.mjs disable`: remove o painel da configuração nas próximas aberturas, preservando os arquivos e o editor de estilos anterior.
- `node scripts/style-panel.mjs status`: confere o estado independente em `data/style-panel/state.json`.

O instalador compartilha o lock das extensões, verifica a versão, publica o estado somente após os assets e falha fechado. `sync` reconcilia os assets ao iniciar a ponte. Abas existentes não são recarregadas à força. Os assets são locais e versionados por hash; nesta revisão o painel mede aproximadamente 358 KB de JavaScript e 53 KB de CSS brutos, e o diálogo só é carregado ao editar. Esses tamanhos não constituem benchmark de desempenho.

Verificação manual em `Arquivos de trabalho/painel-estilos/`: documento fictício, busca, cartões, abrir/recolher, editar, cancelar, aplicação ao parágrafo atual, desfazer/refazer nativos, salvar e reabrir. A conferência semântica compara com a versão normalizada pelo próprio motor antes da edição: texto, comentários, numeração, formatação direta, demais estilos e propriedades não solicitadas são preservados; somente negrito foi alterado no estilo de teste. Nenhuma peça jurídica foi aberta para essa validação.

## Depuração geral — 21/10/2026

A skill canônica passou a ser `onlyoffice-nativo-e-leve`, carregada pelo `AGENTS.md` local e pelo global do Codex. A skill anterior do SuperDoc foi removida. Alterações maiores usam a raiz permanente `/Users/cristianscopel/Developer/ONLYOFFICE-testes` e exigem aprovação da candidata antes da promoção; a cópia de recuo em andamento permanece fora desta intervenção.

Corrigidas duas falhas localizadas: pedidos JSON com `null`, arrays ou valores primitivos agora são recusados na leitura do corpo, com HTTP 400 e código `JSON`, antes das operações de arquivo; antes, `null` provocava erro interno 500. A correção reutiliza a validação central existente, sem middleware adicional. O seletor nativo de pastas passou a usar o título comum “Escolher pasta”, adequado tanto aos modelos quanto ao destino dos documentos.

Verificação: a regressão HTTP falhou com 500 antes da correção e passou depois. A suíte completa passou de 139 para 140 testes, sem falhas ou testes ignorados. `build:native`, `build:styles` e a verificação sintática do comando zsh passaram; os hashes gerados dos assets de estilos permaneceram iguais. No navegador interno, um DOCX fictício em `Arquivos de trabalho/depuracao-20261021/` conferiu abertura, busca e menu de estilos, abas de parágrafo e numeração, Cancelar, janela de grade, digitação, gravação física e desfazer/refazer. Cancelar manteve o DOCX idêntico; após digitar e desfazer, o texto de controle e o comentário fictício permaneceram no arquivo salvo. Nenhum erro ou aviso foi registrado no console da aba de teste.

A ponte principal foi reiniciada após confirmar ausência de gravações ou alterações pendentes. Cinco formatos de pedido inválido foram reconferidos no serviço ativo, todos com HTTP 400/JSON. O motor e a instância separada de recuo não foram reiniciados. A aba criada para a depuração foi encerrada.
