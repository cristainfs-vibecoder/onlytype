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

## Edição opcional de estilos

Decisão de 21/10/2026: preservar os princípios nativos e leves também no ONLYOFFICE. A janela “Editar estilo…” é um plugin oficial carregado somente quando solicitado, sem dependências adicionais, autostart, observadores de seleção ou processamento por tecla. Fonte e parágrafo alteram o estilo nomeado pelas APIs `ApiStyle.GetTextPr/SetTextPr` e `GetParaPr/SetParaPr`; o motor mantém ocorrências, herança, formatação direta, paginação e histórico. Apenas propriedades modificadas na janela são enviadas ao motor.

A API pública de menu contextual dos plugins atende ao documento, não ao menu da galeria de estilos. Para essa lacuna específica, dois módulos de interface (`view/Toolbar.js` e `controller/Toolbar.js`) recebem um único item adicional que chama o plugin pelo mecanismo nativo. Nenhum SDK de documento ou motor foi alterado. É uma adaptação interna, não uma extensão pública da galeria: suporta exclusivamente DocumentServer Community ARM64 `10.0.0-169`, com SHA-256 dos dois originais fixado em `extensions/style-editor/menu-patch.mjs`. Atualizações incompatíveis desativam a extensão em vez de adaptar silenciosamente. Uma alternativa sem patch seria abrir o plugin separadamente, perdendo o menu solicitado e o alvo exato do estilo clicado.

Controle local, executado na raiz do projeto:

- `node scripts/style-editor.mjs enable --test ID`: habilita apenas a sessão fictícia indicada.
- `node scripts/style-editor.mjs enable`: habilita para documentos DOCX.
- `node scripts/style-editor.mjs disable`: desabilita e restaura JS/gzip originais; reabra a aba para deixar de usar a interface já carregada.
- `node scripts/style-editor.mjs status`: informa a habilitação, sem dados dos documentos.

Backups e estado ficam em `data/style-editor/`. Antes de modificar os assets, o instalador grava estado atômico desabilitado e journal com os hashes aceitos. Uma instalação interrompida é revertida no próximo `sync`; arquivos desconhecidos não são sobrescritos. O lock nativo `shlock`, já usado pela sincronização de fontes, serializa instalações e recupera locks de processos encerrados. O startup da ponte reconcilia a extensão uma vez, sem temporizador adicional, com limite de 20 segundos; comandos Docker têm limite de 5 segundos. Falha na extensão não impede iniciar o editor básico. A invalidação do cache usa exclusivamente o utilitário oficial `documentserver-flush-cache.sh`, preservando a revisão do catálogo de fontes do Mac. Não reinicia os serviços de edição.

Verificação: documento fictício com duas ocorrências do mesmo estilo, um trecho em itálico manual e um parágrafo Normal de controle. Fonte, negrito, alinhamento e espaçamento do estilo persistiram no DOCX; o trecho manual e o Normal permaneceram preservados. Desfazer/refazer, Cancelar e reabertura foram conferidos no navegador interno. A restauração real conferiu hashes idênticos aos originais. Testes automatizados também simulam interrupção real do instalador, assets mistos, recriação dos assets e incompatibilidade de versão/hash. Não houve edição da peça jurídica para esses testes. Não foi realizado benchmark de desempenho; a integração não mantém trabalho ativo quando a janela está fechada.

Referências oficiais: [ApiStyle](https://api.onlyoffice.com/docs/office-api/usage-api/document-api/ApiStyle/), [comandos de plugin](https://api.onlyoffice.com/docs/plugins/interacting-with-editors/overview/how-to-call-commands/) e [limites do menu contextual](https://api.onlyoffice.com/docs/plugins/customization/context-menu/).

## Componentes visuais do Quill

A base visual reutilizável da ponte fica em `public/components/quill/`. `design-system.css` é uma cópia integral de `Quill/src/design-system.css`, com os tokens de tema claro e escuro. `components.css` reaproveita as regras reais de Button e IconButton de `Quill/src/styles.css` e acrescenta somente a fonte local e um campo HTML nativo com os mesmos tokens. Há variantes primary, secondary, danger e ghost, estados desabilitado/carregando, foco por teclado e movimento reduzido.

A Inter variável e sua licença ficam em `fonts/`. `icons.svg` contém os 13 ícones Fluent extraídos de `@fluentui/react-icons` 2.0.343, com a licença em `ICONS-LICENSE.txt`. Esses componentes visuais usam HTML e CSS, sem acrescentar React ou dependências de execução à ponte. `catalog.html` permite conferir os dois temas servindo essa pasta como arquivos estáticos; é um catálogo de componentes, sem operações de arquivo.

Para usar, carregar `design-system.css` antes de `components.css`, aplicar as classes `ui-button ui-button--primary` (ou a variante desejada), `icon-button` e `ui-field`, e referenciar os símbolos de `icons.svg`. Botões somente com ícone precisam de `aria-label` e `title`; carregamento mantém o nome acessível e usa `aria-busy="true"`, `disabled` e `ui-button-spinner`. Atributo `data-theme="dark"` seleciona o tema escuro. Os estilos pertencem à interface externa; a tipografia do documento permanece sob responsabilidade do motor.

A tela operacional usa esse kit em temas claro e escuro: barra com Abrir arquivo e Abrir por caminho, navegação lateral hierárquica de pastas, breadcrumbs, miniaturas A4 e Escolher destino junto aos modelos. O caminho completo fica no formulário recolhível, que recebe foco ao abrir e fecha com Escape. A navegação preserva o foco do teclado; Atualizar relê a raiz e a pasta atual e volta à raiz se a subpasta foi removida. O destino tem grupo acessível próprio e mostra somente o nome da pasta, com o caminho no tooltip. Não há textos explicativos permanentes. O botão de sol/lua na barra alterna os tokens originais do Quill e lembra a escolha em `localStorage` (`onlyoffice-local-theme`). `theme.js` restaura a preferência antes das folhas de estilo; sem preferência válida, inicia claro. O botão também permanece na barra compacta do documento. A aparência do editor nativo continua sob controle do ONLYOFFICE.

A ponte serve somente os caminhos explícitos de CSS, sprite SVG e fonte WOFF2 necessários ao kit; não expõe diretórios nem o catálogo de demonstração. A barra de documento mantém 40 px e as ações nativas da integração, incluindo Salvar original, Mostrar no Finder e Recuperar quando necessário. Sessões, callbacks, salvamento e o motor do ONLYOFFICE mantêm seus contratos. O conceito aprovado está em `Arquivos de trabalho/conceito-quill/`; a conferência desta integração está em `Arquivos de trabalho/interface-quill/`.

## Grade visual de documentos

Decisão de 21/10/2026: acrescentar a grade de referência na aba **Ver**, separada do encaixe de objetos. O SDK instalado fornece os comandos de grade no editor de apresentações, mas não no editor de documentos. A adaptação reutiliza a geometria e o desenho das páginas do próprio motor. A abordagem do LibreOffice foi consultada em `sw/source/core/view/viewsh.cxx`, `svx/source/svdraw/svdpagv.cxx` e `svx/source/svdraw/svdsnpv.cxx`: exibição e encaixe são capacidades distintas; nenhuma biblioteca ou código do LibreOffice foi incorporado.

`extensions/grid/grid.js` usa os componentes existentes `Common.UI.CheckBox`, `Button` e `Window`. Os controles oferecem ativação, espaçamentos horizontal/vertical em pontos, origem nas margens ou coordenadas próprias, intervalos de exibição, linhas verticais opcionais, Padrão e Cancelar. A preferência `onlyoffice-local-document-grid-v1` fica no `localStorage` da origem do editor. Ela é uma preferência deste navegador, não uma configuração de grade gravada no DOCX nem um backup incluído no Git.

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
