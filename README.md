> Instância permanente de testes consolidada em 22/10/2026. Execute `./onlyoffice.command start` nesta pasta; use http://localhost:4351/ e motor http://localhost:8102/. Contêiner `onlyoffice-desktop-test`, volumes e dados próprios; identidade nativa `.test`. Não usar documentos pessoais como fixtures. Os endereços de produção citados abaixo são referência da instalação principal. O ambiente está parado para economizar recursos.

# ONLYOFFICE local

ONLYOFFICE Docs Community 10.0.0-169 ARM64, integrado aos arquivos originais do Mac e do iCloud Drive. O motor usa Colima e a virtualização nativa do macOS: 2 CPUs, 4 GiB de RAM e 4 GiB de swap. A ponte de arquivos usa Node.js e um auxiliar Swift, sem bibliotecas adicionais de execução. Não usa Docker Desktop, Kubernetes ou Rosetta.

## Preparar a instalação

Requer macOS em Apple Silicon, Node.js com `fetch` e `node:test`, as ferramentas de linha de comando do Xcode, Colima e a CLI do Docker. Instale esses pré-requisitos antes de executar `./onlyoffice.command start`. A primeira inicialização prepara o motor, gera o segredo JWT local e compila o auxiliar Swift. A interface pode ser usada no aplicativo macOS ou no navegador interno do Codex.

O repositório inclui o código e os arquivos compilados da janela de estilos. Para recompilar essa janela:

```sh
npm ci --prefix extensions/style-editor/ui
npm run build:styles
```

Para verificar uma cópia nova do projeto:

```sh
npm run build:native
npm test
```

Credenciais, sessões, fontes copiadas do Mac, documentos e recuperações em `data/`, o auxiliar compilado em `bin/`, dependências e `Arquivos de trabalho/` permanecem fora do Git. Cada instalação gera seus próprios segredos e dados locais.

## Aplicativo macOS

A candidata nativa desta pasta é `bin/OnlyOffice - Teste.app` (identificador `local.onlyoffice.desktop.test`, ponte localhost:4351 e motor localhost:8102). O nome previsto para produção é **OnlyOffice**, preservando a identidade `local.onlyoffice.desktop`; a instalação principal só recebe esta candidata depois de aprovação explícita.

Fechar a janela, ⌘W e ⌘Q encerram o aplicativo. Havendo alterações ainda não gravadas no original, o alerta oferece **Salvar e encerrar** ou **Cancelar**. Falha no salvamento mantém o documento aberto. Outros editores podem impedir a parada dos serviços, mas não a saída deste aplicativo após preservar seu documento. Não há reinício nem reabertura automática após esse encerramento. O Colima compartilhado permanece ativo.

Para recompilar a candidata:

```sh
npm run build:desktop
```

O bundle é assinado e verificado antes de substituir o anterior, preservado em `.previous`. Os nomes de janela/menu vêm da identidade do bundle. O Finder oferece **Abrir Com → OnlyOffice - Teste** para DOCX; recebe um arquivo por vez, inicia/reutiliza os serviços e abre o documento solicitado. O documento atual é preservado antes da troca. Esse registro não substitui o aplicativo padrão global de DOCX. Caminhos com espaços, acentos e iCloud passam pela rota nativa já existente. Não instale a candidata sobre a produção para testar.

## Abrir e salvar

Execute `./onlyoffice.command start` nesta pasta e abra <http://127.0.0.1:4319/> no navegador interno do Codex. Escolha o arquivo pelo seletor nativo, incluindo o iCloud Drive, ou informe seu caminho completo. Formatos: DOCX, XLSX, PPTX e PDF, até 100 MB. A leitura é coordenada pelo macOS, inclusive para arquivos sob demanda no iCloud.

O Codex pode abrir explicitamente um original com `node scripts/open.mjs "/caminho/completo/Meu documento.docx"`. O comando inicia ou reutiliza a instalação e retorna a URL daquele documento. Não reutiliza o último documento global e não abre navegador externo.

As alterações são gravadas automaticamente no mesmo arquivo após o editor confirmar o envio ao motor. **Salvar original**, na barra superior, solicita e acompanha a gravação. Gravar e ⌘S dentro do ONLYOFFICE enviam as alterações ao motor, e a ponte então grava o original.

Use **Salvo no arquivo original**, na barra externa, como confirmação de gravação em disco. A mensagem interna do ONLYOFFICE se refere ao cache do editor. A gravação local no iCloud Drive não confirma que a Apple já sincronizou a mudança para outros dispositivos.

Para exportar pelo próprio motor, use **Arquivo → Baixar em → PDF** ou **PDF/A**. A exportação gera um download separado no navegador e não substitui o DOCX original; o destino segue o comportamento do navegador interno. Não exige outro conversor.

## Criar a partir de modelos

A barra externa usa somente ícones, com descrições ao passar o mouse: início, salvar original, abrir arquivo e mostrar o documento selecionado no Finder. Nome e caminho não são exibidos nessa barra. O ponto de estado mantém a confirmação de gravação e os avisos de erro permanecem visíveis; a recuperação aparece quando necessária. Mostrar no Finder não salva nem altera o documento.

A tela inicial lê apenas matrizes `.dotx`. A pasta inicial é `~/Library/Mobile Documents/com~apple~CloudDocs/Documents/Pessoal/Modelos`; **Escolher pasta de modelos** permite trocar essa raiz pelo seletor nativo do Mac e a preferência fica salva, independentemente da pasta de trabalho. A navegação lateral mostra a hierarquia de pastas; o caminho clicável acima dos modelos permite voltar. Cada nível mostra somente seus modelos e suas subpastas imediatas, sem varredura recursiva ao carregar. Arquivos temporários, pastas ocultas, atalhos, DOCX e DOTM não são listados. A navegação não permite sair da raiz escolhida nem seguir atalhos. A lista é atualizada ao entrar numa pasta, abrir a tela ou clicar em **Atualizar**, sem cópias permanentes convertidas nem monitor adicional.

A tela inicial usa os componentes do Quill: Inter, ícones Fluent, azul de ação e superfícies neutras. O botão de sol/lua alterna claro e escuro e lembra a escolha neste navegador. A barra reúne **Abrir arquivo** e **Abrir por caminho**; o formulário de caminho abre com foco no campo e fecha com Escape. Modelos ficam ao lado da navegação de pastas, e **Escolher destino** fica abaixo das miniaturas. Cada modelo mostra uma miniatura da primeira página, gerada localmente pelo conversor oficial do ONLYOFFICE. O cache privado em `data/templates/previews/` mantém uma imagem por modelo e é renovado quando o conteúdo da matriz ou o catálogo de fontes muda. A prévia não cria uma sessão de edição nem um DOCX permanente; a matriz é lida por uma cópia temporária com acesso restrito ao conversor durante a operação. Se a prévia falhar, o botão de criação continua disponível, e **Atualizar** permite tentar novamente.

Escolha uma matriz e confirme nome e destino no seletor do Mac. **Escolher destino** define a pasta inicial desse seletor e fica lembrada localmente; você pode escolher outra pasta em cada criação, inclusive no iCloud. O novo DOCX já nasce no caminho definitivo, e o editor usa a mesma proteção de salvamento e conflitos dos demais originais. A skill não é responsável por gravar as alterações: ela pode apenas indicar o destino do caso.

A criação troca o tipo interno do pacote Open XML de modelo para documento, preservando todos os demais componentes. Não é apenas renomear a extensão, e não reprocessa texto, estilos ou imagens. Matrizes assinadas ou com macros são recusadas. O DOTX nunca é gravado, e destinos existentes não são sobrescritos.

Para o Codex/skills: `node scripts/new.mjs --list` lista as matrizes; `node scripts/new.mjs "Documento padrao.dotx" "/caminho/da/pasta de trabalho/Peça.docx"` cria o documento e retorna a URL. Sem o segundo argumento, abre o seletor nativo. Nenhum comando abre navegador externo.

## Conflitos e recuperação

Cada gravação confere SHA-256 e identidade física do arquivo. Uma alteração externa, remoção, mudança de caminho ou troca por symlink bloqueia a sobrescrita. O resultado editado permanece numa recuperação privada neste Mac. **Salvar cópia de recuperação** atualiza essa versão e permite escolher outro destino, sem substituir um arquivo existente. Depois de preservar a recuperação, volte à tela inicial e abra novamente o original para trabalhar sobre a versão externa.

Mantenha o editor aberto enquanto houver alterações pendentes sem salvar no original ou numa recuperação. O navegador avisa ao sair com alterações pendentes. A ponte também recusa a parada enquanto houver alterações registradas ainda não preservadas.

## Operação e persistência

- `./onlyoffice.command start`: inicia ou reutiliza motor e ponte.
- `./onlyoffice.command status`: consulta os serviços.
- `./onlyoffice.command stop`: depois de salvar e fechar os documentos, encerra a ponte e a máquina virtual para liberar memória.

A instalação não inicia automaticamente ao entrar no macOS. O perfil Colima é `onlyoffice`; o contexto Docker é `colima-onlyoffice`, sem alterar o contexto padrão. O motor fica em <http://127.0.0.1/>, e a interface operacional em <http://127.0.0.1:4319/>. A demonstração `/example/` é desativada. Os serviços são locais, sem publicação intencional para a rede.

A máquina virtual e os volumes ficam em `~/.colima/`. Os discos virtuais têm capacidade de 40 GiB para dados e 20 GiB para o sistema; ocupam espaço conforme o uso. `image.txt` fixa o digest oficial. Não há atualização automática; preserve os dados antes de trocar a imagem, remover volumes ou excluir o perfil.

## Fontes do Mac

O auxiliar consulta o catálogo ativo pelo CoreText, incluindo fontes pessoais, do sistema e instaladas pelo Catálogo de Fontes. A ponte sincroniza os arquivos TTF, OTF, TTC, OTC e DFONT disponíveis, preservando seus nomes internos e variações. Formatos não reconhecidos são contabilizados como ignorados; limitações do motor podem impedir o uso de uma fonte específica.

A sincronização acontece na inicialização da ponte, antes de abrir ou retomar documentos e a cada dois minutos enquanto o serviço está ativo. Arquivos sem mudanças usam metadados e cache; o catálogo do motor só é regenerado quando o conjunto muda ou precisa ser restabelecido após recriar o contêiner. Não há daemon adicional nem inicialização automática ao entrar no macOS.

As cópias ficam em `data/mac-fonts/` neste Mac e em `/var/www/onlyoffice/Data/custom-fonts/mac-catalog`, dentro do volume persistente `onlyoffice-data`. O tamanho depende das fontes instaladas; a cópia local tenta usar clonagem APFS. A máquina virtual não monta a pasta pessoal nem o catálogo de fontes do Mac. Fontes nativas do motor e instalações manuais, como a Minion 3 em `custom-fonts/Minion3`, não são removidas pela sincronização.

Os recursos são gerados pelo `allfontsgen` oficial em uma área temporária e publicados com URLs por geração, preservando os recursos de abas anteriores. Há trava entre processos, validação da cópia, recuperação da versão anterior em falhas e confirmação dos marcadores do catálogo. Uma falha transitória mantém o último catálogo válido para abrir os documentos e fica registrada em `data/server.log` e no estado `fonts` de `/api/health`. Para usar fontes recém-adicionadas numa aba já aberta, salve e reabra o documento. Nenhum estilo, texto ou arquivo de documento é regravado pela sincronização.

`data/` guarda, com acesso privado, o segredo da ponte, as sessões, cópias iniciais e a última recuperação de cada arquivo. `.env` contém o segredo JWT do motor. Permanecem locais e são ignorados pelo Git. Não apague esses dados durante edições. As cópias de trabalho não substituem backups dos arquivos finais.

## Grade de referência

No editor de documentos, **Ver → Exibir linhas de grade** liga e desliga a grade. **Configurações da grade…** permite ajustar os espaçamentos em pontos, usar as margens de cada página ou uma origem personalizada e exibir linhas verticais e horizontais independentemente. A subseção **Intervalos** reúne “Vertical a cada” e “Horizontal a cada”, com o stepper ao lado do rótulo. As preferências ficam neste navegador e continuam após reabrir o documento.

A janela usa o painel compacto do Quill, com steppers e prévia, e acompanha automaticamente o tema claro ou escuro selecionado no próprio editor.

A grade aparece somente na tela, sem alterar o DOCX, a impressão ou o PDF. Não acrescenta dependências nem encaixe automático de objetos. A instalação é reproduzível com `node scripts/grid.mjs enable`; `status` consulta a instalação e `disable` restaura a interface original. Reabra a aba após instalar ou desativar. Os detalhes da versão, restauração e verificações estão em `docs/integracao-arquivos.md`.

## Implementação

A máquina virtual não monta a pasta pessoal nem o iCloud. Recebe apenas a cópia do arquivo escolhido por uma URL com capacidade específica. A ponte valida JWT, finalidade do token, origem do resultado e integridade Office antes de gravar. Requisições de navegador de outra origem não podem operar os arquivos locais.

O auxiliar usa `NSFileCoordinator` e substituição atômica, preservando os metadados. O resultado recebido é persistido antes de tentar gravar o original. O estado local também usa gravação atômica e é retomado após reiniciar a ponte. A integração de arquivos usa a API pública do ONLYOFFICE. As adaptações opcionais da interface têm instaladores próprios, versões e hashes fixos, backups e restauração.

A recuperação usa um diário persistente antes de receber os bytes; um processo interrompido retoma o candidato íntegro na próxima inicialização. Respostas antigas não substituem recuperações mais novas. A preparação e sincronização do arquivo temporário acontecem antes da conferência final do original. O coordenador protege operações cooperativas do macOS; não equivale a um bloqueio absoluto de programas que ignorem a coordenação de arquivos.

`npm run build:native` recompila o auxiliar com as ferramentas de linha de comando da Apple. `npm test` verifica arquivos, permissões, conflitos, recuperação, sessões, HTTP e autenticação. As amostras são fictícias.

Referências: [callbacks](https://api.onlyoffice.com/docs/docs-api/usage-api/callback-handler/), [force saving](https://api.onlyoffice.com/docs/docs-api/additional-api/command-service/forcesave/), [instalação ARM64](https://helpcenter.onlyoffice.com/docs/installation/docs-community-install-docker-arm64.aspx).
