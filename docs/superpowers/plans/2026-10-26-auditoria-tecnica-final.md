# Auditoria técnica final do ONLYOFFICE — plano de execução

> Execução principal nesta conversa, com `superpowers:executing-plans`. Revisores apenas leem e verificam; somente a sessão principal altera arquivos. Planejamento solicitado antes de novos testes ou correções. A autorização do usuário determina executar depois do planejamento, sem nova etapa de aprovação do plano.

**Objetivo:** concluir a implementação e a comparação visual da meta de estilos, depois auditar todas as customizações próprias do ONLYOFFICE na candidata, corrigir problemas concretos e emitir parecer fundamentado de produção.
**Arquitetura:** uma única instância de testes completa; editor, estilos, seleção, histórico e DOCX permanecem sob responsabilidade do motor. Reutilizar executores, APIs, componentes e fontes instalados. Sem dependências novas, nova instância, novo repositório, worktree, frontend ou contêiner.
**Stack conhecida:** Node ESM, testes `node:test`; React 19.2.0, Base UI 1.7.0, Fluent 2.0.343, esbuild 0.25.12 e axe-core 4.14.0; SDK de testes registrado 10.0.0-169. Reconfirmar versões e hashes na execução.
**Requisitos:** mensagem do usuário em `/Users/cristianscopel/.codex/attachments/a183e216-5c95-4414-9151-474b3648745d/Texto colado.txt`; plano de implementação `2026-10-26-all-style-concepts.md`; registro canônico `docs/integracao-arquivos.md`.

## Direção escolhida e alternativas

Somente suíte automática seria rápida, mas não verifica fidelidade, comportamento integrado nem recursos em uso prolongado. Reverter toda a engine para um A/B ampliaria o risco sobre sessões existentes. A abordagem adotada é auditoria em camadas na instância existente: integridade e isolamento primeiro; análise estática e segurança; comportamento nativo e persistência; medição; campanhas limitadas; revisão e reteste.

A seleção dessa abordagem é uma decisão técnica desta sessão, fundamentada nas restrições do usuário. Não constitui aprovação antecipada da candidata. Os 549 testes anteriores são evidência histórica de desenvolvimento, não execução desta auditoria final.

## Limites e fechamento

- Alvo: `/Users/cristianscopel/Developer/Aplicativos/ONLYOFFICE-testes/app` e os assets dessa candidata efetivamente instalados no contêiner existente `onlyoffice-desktop-test`, contexto `colima-onlyoffice`.
- Produção `/Users/cristianscopel/Developer/Aplicativos/ONLYOFFICE`: nenhuma escrita, promoção, restart ou deploy. Leitura pontual de proveniência somente se indispensável.
- Preservar sessões e abas anteriores, em particular a sessão `f13c3521-cf92-46aa-b561-5821e1b6de33`; reconferir situação antes das campanhas. Não fechar documentos alheios para obter métricas melhores.
- Usar somente navegador interno, documentos sintéticos próprios e allowlists de caminhos/origens. A cópia histórica chamada Candidata conceitos de estilos.docx contém material jurídico e fica fora dos ensaios.
- O repositório de testes não tem Git. Capturar hashes e diff a partir dos backups reais, declarando arquivos sem baseline. Não inventar histórico ou criar Git por causa da auditoria.
- Antes de cada alteração relevante: reprodução, causa, impacto e teste de regressão. Revisão adversarial do delta real pelo Claude CLI conforme AGENTS, até três rodadas; parar antes em estagnação, regressão, autenticação inválida ou decisão que dependa do usuário. Sem cadeia ilimitada de remendos.
- Falha de uma ferramenta não se transforma em aprovação ou em resultado do produto. Operação de resultado desconhecido exige consultar o estado antes de repetir.
- Implantação em produção continua exigindo autorização explícita para a candidata verificada, mesmo que o parecer técnico seja favorável.

## Brainstorming de riscos e perguntas de investigação

1. **Um rascunho pode modificar o documento?** Comparar estados antes/depois de abrir, trocar abas, nível, região, face e tema; nenhum catálogo, seleção ou histórico pode mudar por uma prévia.
2. **Os donos de propriedades continuam corretos?** Diferenciar ausente, null, false, zero, padrão da fonte e configuração importada; mudanças no padrão não devem apagar exceções ou campos ocultos.
3. **O que é confirmado por Aplicar, OK, Cancelar, autosave e Salvar original?** Testar suas fronteiras, ordens diferentes e reabertura de uma cópia nova do DOCX salvo, sem depender do cache da sessão anterior.
4. **Há divergência entre interfaces e bytes instalados?** Relacionar fontes, build, configuração, hashes locais/instalados e versão da engine; detectar mistura de revisões e assets antigos.
5. **A prévia ou a edição criam estado nativo residual?** Examinar IDs, estilos temporários, histórico, timers, listeners e recálculos, incluindo cancelamento durante carregamento assíncrono de fontes.
6. **Uma ação produz trabalho amplo ou duplicado?** Quantificar rede, conversão de fontes, preparação de propriedades, renderizações e eventos por intenção do usuário; scroll e tema merecem atenção especial.
7. **Há competição entre ações e documentos?** Aplicar rápido, editar enquanto salva, callbacks atrasados, duas janelas sintéticas, alteração externa do arquivo e conversão de fontes em andamento.
8. **O uso repetido degrada a aplicação?** Comparar início/meio/fim e repouso, com o mesmo trabalho útil e sem reiniciar para esconder retenção.
9. **A medição está observando o app ou o executor?** Calibrar captura, foco, cache, transporte e composição do navegador; tempo de ferramenta não é latência de UI. O incidente da captura clara vazia já mostrou esse risco.
10. **Os limites de confiança continuam protegidos?** Origem, autenticação de callbacks, arquivos/symlinks, IPC, validação de comandos, uploads/conversões, assets, subprocessos e dados de recuperação.
11. **Um teste pode atingir o documento do usuário?** Provar contenção antes de carga, falhas e sequências aleatórias; não supor isolamento por estar em uma pasta de testes.
12. **Uma suposta otimização está reduzindo trabalho necessário?** Confrontar com APIs e layout nativos; evitar caches, observers, polling e estados paralelos para encobrir causa errada.

## Escopo técnico e cobertura

Inventariar `server/`, `extensions/`, `scripts/`, componentes nativos do aplicativo macOS, configuração/lockfile e os pontos alterados do SDK. Abrange estilos/painel, notas, numeração, fontes/OpenType, recuo contextual, grade, cabeçalho, arquivos/modelos, presença/sessões e salvamento. Consultar somente os trechos relevantes de código original do fornecedor para verificar contratos e patches próprios; não declarar auditoria integral de todo o código upstream do ONLYOFFICE.

Mapear cada customização registrada para: dono, entrada, chamada nativa, efeito persistido, recurso liberado, teste existente, cenário real e risco residual. Conferir alterações históricas sem baseline por revisão do código próprio atual e proveniência disponível, registrando a limitação.

## Ordem e casos obrigatórios

Cada ID abaixo ganha resultado `passou`, `falhou`, `bloqueado`, `não executado` ou `não aplicável`, com evidência e atribuição separada. Subcasos de testes existentes podem compartilhar um resultado de campanha quando os oráculos e os arquivos revisados estiverem identificados.

### Etapa 0 — terminar a meta funcional antes da auditoria final

- [ ] **M01:** fechar as três pendências do Figma: seleção única de nível, seletores compactos e restauração somente do lado de borda selecionado; inspecionar gravações de resultado desconhecido antes de reexecutar.
- [ ] **M02:** concluir Tabela, com 13 regiões e seis grupos de propriedades; resolver contexto compilado de tintas/tramas/bordas e preservar exceções, propriedades ocultas e cópias de estilo.
- [ ] **M03:** renderizar tabela pelo motor na prévia transitória existente; nenhuma tabela CSS usada como simulador de documento.
- [ ] **M04:** conferir todas as variantes aprovadas, incluindo Geral, Parágrafo, Caractere, Numeração, Tabela, Fonte, Idioma, Tabulações, Bordas/Fundo, painel e integração com notas. Claro/escuro, menus abertos, nomes longos, teclado e janela menor.
- [ ] **M05:** cumprir o plano funcional anterior, registrando limitações sem declarar identidade visual integral antecipadamente.

### Etapa 1 — isolamento, candidato e validade dos executores — P0

- [ ] **A01:** inventariar conversas/processos/sessões, endpoints, volumes, symlinks, diretórios graváveis, caches e dados; provar separação de produção e preservação de sessões alheias.
- [ ] **A02:** congelar um manifesto da candidata: hashes das fontes/configuração/lockfile relevantes e assets instalados, versão do SDK, estado das extensões, SO, CPU/RAM, runtimes e carga de fundo. Evidências de testes ficam fora do hash do código candidato.
- [ ] **A03:** registrar baseline e diferenças reais. Relacionar os 71 backups já existentes e os arquivos/testes sem captura anterior; incluir módulos anteriores da aplicação no inventário de cobertura.
- [ ] **A04:** validar executor e oráculo em fixture descartável: um resultado correto é aceito e uma divergência deliberada nos dados da fixture é detectada. Não alterar o produto para fabricar uma falha.
- [ ] **A05:** validar parada/supervisão em ação inofensiva antes de carga; confirmar limites operacionais e a possibilidade de encerrar somente recursos criados pela campanha.

### Etapa 2 — análise estática, debugging e segurança — P0/P1

- [ ] **Q01:** parsing de JS/ESM, JSX e fontes nativas modificadas; build de estilos e validação de metadados/importações/exports/arquivos referenciados. Build nativo somente quando houver alteração correspondente, sem instalar/reiniciar a engine como simples verificação.
- [ ] **Q02:** verificar lint e tipagem disponíveis. Atualmente não há script/configuração de lint nem ESLint/oxlint/biome/tsc no PATH; esbuild é compilador, não substituto de lint. Buscar ferramenta já disponível no ambiente, sem baixar dependências. Se não houver, executar análise estática suportada e revisão de imports/código morto, nomeando a lacuna de lint mecanizado no parecer.
- [ ] **Q03:** investigar imports órfãos introduzidos, duplicação de estado, closures antigas, dependências de efeitos, listeners, timers, cancelamento assíncrono, tratamento de rejeições e recursos após desmontagem.
- [ ] **Q04:** revisar uso de APIs nativas e privadas, originais/patches por hash, compatibilidade de versão, rollback/desativação e comportamento diante de SDK desconhecido. Não aplicar patches aproximados.
- [ ] **S01:** iniciar uma única auditoria Standard com `codex-security:security-scan` após congelar a candidata; alvo e escopo explícitos, contexto exato do usuário, revisão de fontes offline e artefatos canônicos. Reutilizar o scanId retornado, sem substituir um scan com falha por outro.
- [ ] **S02:** mapear confiança entre navegador, ponte, motor, arquivos, IPC e callbacks; validar autenticação, origem, tokens/cookies, replay e autorização por documento.
- [ ] **S03:** testar validação de tipos/chaves/limites, propriedades de protótipo, fontes/cores/estilos importados malformados e comandos que chegam de iframes ou plugins.
- [ ] **S04:** verificar traversal, symlinks, alteração de arquivo após abertura, sobrescrita concorrente, nomes Unicode, arquivos removidos, permissões, tamanho, ZIP/XML e conversões. Nunca exaurir disco/RAM ou usar documentos reais.
- [ ] **S05:** verificar subprocessos e argumentos, exposição de assets/arquivos arbitrários, listeners/portas, logs/recuperação e dependências do lockfile. Consultar advisories oficiais com versões exatas quando a capacidade estiver disponível; registrar a data e falhas de consulta.
- [ ] **S06:** validar os achados alcançáveis e sua gravidade; corrigir dentro do escopo autorizado, revisar o delta real e retestar. Ausência de achados não equivale a prova de ausência de vulnerabilidades.

### Etapa 3 — integridade, engine, fluxo integrado e regressões — P0

- [ ] **I01:** S0 → editar → S1 → desfazer → S0 → refazer → S1, incluindo agrupamento de uma aplicação, nova edição após desfazer e seleção/cursor ao voltar ao editor.
- [ ] **I02:** Aplicar/OK/Cancelar, fechar/reabrir diálogo, trocar estilo/tipo/nivel/área, abas com tabulação pendente e tema. Confirmar rascunho/aplicado sem escrita por mera prévia.
- [ ] **I03:** salvar explicitamente e por autosave, fechar sessão própria, abrir uma cópia nova do DOCX salvo e comparar semântica com oráculo externo ao app. Ler texto, estrutura, estilos, listas, notas, regiões, temas e propriedades importadas; IDs/metadados normalizados não exigem ZIP byte a byte idêntico.
- [ ] **I04:** fonte/cor/tamanho próprios e herdados, false e zero explícitos, remoção pontual, configurações globais vazias, recursos ausentes da face e tags ocultas/importadas. Nenhum reset deve apagar outros donos involuntariamente.
- [ ] **I05:** nove níveis, todos os 22 formatos oferecidos, padrões/Unicode, início/reinício/override, vínculo recíproco, estilos vinculados, posição/separador/tabulação e parágrafo do nível.
- [ ] **I06:** 13 regiões de tabela, prioridades de sobreposição, padrão versus exceções, seis propriedades, cada reset individual/restaurar área e criação/cópia/troca de base, preservando outras áreas e folhas não expostas.
- [ ] **I07:** notas de rodapé/fim, inserção e configuração, opções de aplicação a notas existentes, reinício por seção e texto/numeração preservados no salvamento e histórico.
- [ ] **I08:** edição/seleção, fontes e fallback, OpenType, idiomas, zoom, rolagem vertical/horizontal, imagens, tabelas e paginação em documentos representativos; comparar visual com a semântica persistida.
- [ ] **I09:** arquivo/modelo, abrir/criar/editar, cancelamento de seletores do macOS, original substituído/removido, conflito e cópia de recuperação; nenhuma gravação em destino desconhecido ou alheio.
- [ ] **I10:** presença, fechamento e reabertura: não encerrar motor/VM com editores ativos, alterações pendentes, montagem ou sincronização de fontes. Usar testes existentes e falhas contidas, sem parar serviço que sustenta sessão alheia.
- [ ] **I11:** executar suíte completa com concorrência registrada e limitada, por exemplo `node --test --test-concurrency=2 tests/*.test.mjs`; manter a mesma concorrência nas comparações. Testes unitários complementam, sem criar outra instância completa do aplicativo.
- [ ] **I12:** testar exportação/reimportação dos formatos realmente afetados e suportados. Formatos fora do contrato ficam não aplicáveis com razão; DOCX é obrigatório.

### Etapa 4 — desempenho e operações redundantes — P1

- [ ] **P01:** medir repouso, frio/quente, abertura de documento/diálogo, troca de aba/nível/região/tema, consulta de recursos da fonte, prévia, digitação, rolagem, aplicar e salvar/reabrir.
- [ ] **P02:** fixar máquina, viewport/escala, fixture, versões, caches, energia e carga de fundo. Referência e candidata em blocos alternados quando isolável sem reverter a engine nem afetar outros trabalhos. Sem baseline comparável, medir e declarar a ausência de comparação anterior.
- [ ] **P03:** usar relógio monotônico e tracing/métricas suportadas do navegador/OS/contêiner. Separar transporte do executor, UI pronta e conclusão de negócio. Não publicar duração de chamada da ferramenta como tempo de resposta do app ou FPS.
- [ ] **P04:** coletar CPU por núcleo/processo, RSS e memória do renderer quando atribuível, pressão de memória/swap, disco e I/O; memória compartilhada não será somada indiscriminadamente. Métricas globais de VM/engine ficam identificadas como tais.
- [ ] **P05:** contar requisições por ação/face, requisições simultâneas, cancelamentos, recálculos, renderizações e eventos; comparar com dependências realmente alteradas. Buscar trabalho por tecla/seleção/scroll, polling, reabertura de editor e consultas redundantes.
- [ ] **P06:** 30 repetições válidas por cenário curto principal após aquecimento separado; reportar n, mediana, dispersão/MAD, mínimo/máximo, erros e timeouts. Não declarar cauda p95/p99 confiável com amostra pequena.
- [ ] **P07:** comparar começo/meio/fim e após repouso em ciclos equivalentes, contabilizando caches e dados retidos. Crescimento isolado de RSS não comprova vazamento; localizar retenção/trabalho e repetir a reprodução antes de corrigir.
- [ ] **P08:** medir instrumentação ligada/desligada quando invasiva, normalizar o mesmo trabalho útil e manter amostras/ocorrências, inclusive falhas e outliers. Critérios não mudam depois de ver o resultado da candidata.

### Etapa 5 — estabilidade, concorrência e recuperação — P1

- [ ] **C01:** degraus de interação 0,25 / 0,5 / 1 ação por segundo, aguardando precondições; registrar taxa efetivamente atingida, rejeições e fila. Não enviar entradas cegas para alcançar uma taxa.
- [ ] **C02:** 30 ciclos abrir/editar/cancelar e 30 ciclos abrir/editar/aplicar/fechar, com verificação de estado e recursos a cada 10; interromper se o oráculo falhar.
- [ ] **C03:** dois documentos sintéticos da campanha na mesma instância, com ações concorrentes limitadas a dois fluxos; verificar isolamento de rascunho, estilo, callback, destino e salvamento.
- [ ] **C04:** ensaio prolongado de 20 minutos, com checkpoints no início, 5, 10, 15 e 20 minutos e 60 s de repouso final. Incluir autosave, espera e retomada. Não apresentar esse período como comprovação de estabilidade de dias.
- [ ] **C05:** sequência exploratória com semente e traço, até 150 ações válidas ou 10 minutos; allowlist de ações da campanha, foco revalidado, sem atalhos globais/exclusão externa. A semente sozinha não é prova de replay.
- [ ] **C06:** uma falha contida por vez: callback atrasado/duplicado/inválido, requisição recusada, fonte indisponível, falha de escrita em fixture descartável, cancelamento no meio da carga e alteração externa concorrente. Confirmar erro, último estado salvo, recuperação sem duplicação e próxima operação útil.
- [ ] **C07:** crash/restart real somente se isolável e sem sessões alheias; não matar ponte/contêiner/VM em uso. Testes de recuperação existentes são identificados como simulação quando for o caso. Uma verificação crítica indisponível fica bloqueada e impede parecer favorável, sem reinício destrutivo para completar a lista.

## Dados, métricas e limites prévios

### Oráculo visual reproduzível

Arquivo Figma `qVq7OzPrIS97ITDx0TVAfg`. Fixar uma matriz por tipo/tema/aba/estado antes da comparação: nó, data/versão de leitura, captura PNG local com SHA-256, valores da fixture, viewport e resultado observado. Referências de Numeração: página `602:2`, claro `605:9`, escuro `605:760`, painéis `646:2827` e prévia `641:1295`; Tabela: claro `605:383`, escuro `605:1096`. Caractere: claro `581:17667`, escuro `581:18005`, menus `581:18343`, `591:601`, `591:848`; respeitar a revisão consolidada documentada em `docs/design-system.md`.

Para Parágrafo/Fonte/Geral/Idioma/Tabulações/Bordas e painel, extrair os IDs autoritativos de `docs/design-system/figma-assets-v1.json`, das matrizes `paragrafo/matriz.json` e `fonte/matriz.json`, do repasse `prototipo/revisao-final-e-repasse.md` e dos manifestos `painel-lateral/`. Para notas, vincular a referência consolidada em `validation/styles-notes-20261026/candidate-manifest.json` e no registro de integração. Havendo revisões conflitantes, resolver a proveniência pela decisão mais recente documentada e registrar a escolha, sem usar capturas antigas como referência silenciosamente.

O app e a referência devem ter o mesmo tipo de estilo, tema, dimensões, valores, seleção e menu aberto. Janela de referência 1040 × 704, escala 100%; cenários adicionais 1280 × 720 e 1024 × 768 do viewport host, com dimensões efetivas registradas. Conferir tokens de cor/tipografia, conteúdo, ordem, estados próprios/herdados, alinhamento e ancoragem; não aceitar clipping, sobreposição nem ação inacessível. Tolerância de geometria proposta de até 2 px em alinhamentos; diferenças de antialiasing são separadas de mudanças de fonte ou layout. Menus de opções: botão 32 × 32, popup 4 px abaixo com borda direita coincidente, submenu 4 px lateral, colisão dentro da janela. Confirmar a regra já aprovada de permanência dos três pontos e sua ausência em Parágrafo. Prévia de Caractere deve corresponder aos dois contextos aprovados de 10/14 pt.

Documentar separadamente controles nativos/dados não representados pelo protótipo finito; isso não autoriza retirar capacidades do app nem declarar equivalência visual de um estado que não foi comparado. Figma indisponível ou resultado de gravação não confirmado mantém a variante pendente. Capturas prematuras, antes da composição do canvas, não são resultados válidos.

### Oráculo independente de persistência DOCX

Leitor externo ao app: Python 3 já instalado, com `zipfile` e `xml.etree.ElementTree` da biblioteca padrão; registrar executável/versão no manifesto, sem dependência nova. A leitura é somente de fixtures próprias, com limites de tamanho e validação do pacote. Não usar `readStyle`, `writeStyle`, codec do app ou o resultado do próprio motor como única fonte do esperado.

1. Definir expectativas fora do app e validar a fixture original: namespace/relacionamentos, conteúdo e propriedades declaradas. Um caso deliberadamente divergente deve falhar no comparador.
2. Fazer roundtrip nativo sem edição numa cópia própria e registrar normalizações do fornecedor. Usar esse controle para distinguir normalização de regressão, sem tornar uma perda do baseline um comportamento aceitável.
3. Comparar a edição com expectativas explícitas por caso e com o controle sem edição. Normalizar IDs somente mediante mapas de relações: estilos por nome/tipo/base/link/next; numId/abstractNumId por grafo de nove níveis/vínculos; referências de notas por tipo e ordem de uso, preservando separadores reservados; relações de partes por destino/tipo. Prefixos XML e datas/IDs voláteis conhecidos não constituem diferença semântica; registrar a lista exata de exceções. Não apagar nós/atributos desconhecidos para fazer o teste passar.
4. Comparar pelo menos: texto e ordem dos blocos/runs; propriedades próprias versus ausência/false/zero; estilos e herança; fonte/tamanho/idioma dos slots; cores de tema/modificadores, tramas e bordas; ligaturas e extensão `urn:onlyoffice:font-features:1`; listas completas/overrides; regiões de tabela, grade, linhas/células, merges e margens; notas e referências; seções/cabeçalhos/rodapés; relacionamentos e mídia. Campos não tocados devem permanecer semanticamente equivalentes; divergência desconhecida é ocorrência a investigar.
5. Reabrir uma cópia NOVA dos bytes salvos em sessão própria e conferir a semântica visível e nativa. Isso complementa o leitor independente e evita aceitar apenas o cache da sessão antiga. Não presumir que histórico sobreviva à reabertura.

Leitura OOXML independente verifica persistência, mas não é um segundo motor de paginação. A validação visual e a reabertura pelo editor continuam necessárias; limitações de formatos e recursos do leitor são declaradas no resultado.

Fixtures sintéticas pequenas (1–3 páginas), típicas (20–40 páginas) e grandes (aproximadamente 150 páginas), com dimensões reais registradas após renderização. Variar listas, notas, tabelas, seções, estilos, imagens pequenas e texto Unicode; não usar apenas repetição de um mesmo parágrafo. Limite inicial de 20 MiB por DOCX e 50 MiB por resposta de conversão, respeitando qualquer limite do produto que seja menor.

**Orçamentos provisórios de engenharia, escolhidos antes de medir:** feedback de controles quentes mediana ≤300 ms e máximo ≤1 s; prévia de amostra pequena mediana ≤500 ms e máximo ≤2 s; abertura quente de documento típico ≤5 s, grande ≤15 s; salvar típico ≤10 s, grande ≤30 s. Registrar exatamente o início/fim medido. Não são SLOs previamente acordados nem podem ser aprovados só com tempos do agente. Se houver requisito anterior mais estrito, ele prevalece. Investigar também regressão consistente >20% e >100 ms em comparação equivalente; variação/ruído devem ser separados de regressão atribuível.

Uma comparação utiliza ao menos três blocos alternados/contrabalançados por cenário, com amostras válidas e mesma instrumentação. Tratar como suspeita consistente a diferença acima dos dois limites em todos os blocos e maior que duas vezes a MAD conjunta; ainda investigar carga de fundo, cache e atribuição antes de confirmar causa no produto. Manter dados insuficientes como inconclusivos, sem insistir em repetições até obter verde. **Sem referência comparável, nunca afirmar ausência de regressão histórica:** o máximo sustentado é conformidade aos orçamentos medidos dentro do envelope testado. Se a ausência de regressão for crítica para a decisão e não puder ser avaliada, a candidata fica NÃO APROVADA PARA PRODUÇÃO por insuficiência de evidência.

**Limiares de investigação de recursos:** CPU própria em repouso adicional sustentada >5% de um núcleo por 30 s; retenção após ciclos/repouso >máximo entre 20 MiB e 10% da referência do mesmo processo; crescimento monotônico por lote ou crescimento de listeners/timers/estilos temporários. São gatilhos de diagnóstico, não prova isolada de vazamento ou de falha de produção.

**Contenção da campanha, distinta da qualidade do produto:** no máximo 2 fluxos sintéticos, 1 ação UI/s e 2 requisições de carga simultâneas; coleta de recursos a cada 5 s; deadline por ação 30 s e por salvamento/conversão grande 60 s; ensaio prolongado 20 min e exploratório 10 min. Supervisão externa ao gerador, prazo absoluto e parada antes de nova ação. Começar com dose mínima. Interromper carga se houver travamento por 30 s, corrupção, foco/alvo errado, swap/pressão de memória crescente, consumo adicional atribuível >750 MiB, falta de supervisão ou reserva de disco abaixo do maior entre 5 GiB e 10% do volume. Monitoramento é limiar de parada, não quota rígida.

Não configurar limites globais, apagar caches do host, exaurir RAM/disco, reduzir segurança ou reiniciar trabalho alheio. Se o ambiente não comportar um ensaio, reduzir a campanha de forma explícita e manter a lacuna no parecer, sem reclassificar como passou.

Reaproveitar os métodos da campanha anterior `validation/release-audit-20261023/` quando ainda compatíveis, sem promover seus resultados a evidência da candidata atual. Aquela campanha registrou host de 16 GiB/8 CPUs e VM de aproximadamente 3,8 GiB; esses valores precisam ser reconfirmados. Preservar seus limites mais conservadores quando aplicáveis: reserva de disco >10 GiB, memória livre do host ≥15%, memória total do contêiner abaixo do menor entre 2,8 GiB e 75% da memória atual atribuída à VM. Considerar também o custo de outras sessões; exceder o limiar suspende carga, não encerra trabalho do usuário.

## Correção e revalidação

- [ ] Registrar ocorrência imutável com ID, esperado/observado, candidata, entrada, passos/traço, evidência, impacto e atribuição (produto, teste, ambiente, indeterminada).
- [ ] Reduzir reprodução e localizar causa; confrontar alternativas nativas antes de acrescentar lógica. Não corrigir problema hipotético ou apenas um outlier de medição.
- [ ] Criar regressão significativa, aplicar menor correção e registrar o recurso nativo reutilizado e o impacto esperado.
- [ ] Revisar delta real com Claude CLI conforme o limite de rodadas; autenticação inválida interrompe esse ciclo, preservando trabalho. Revisores não editam código.
- [ ] Retestar reprodução, módulos vizinhos e integração pertinente; repetir medições nas mesmas condições. Mudança material invalida evidências afetadas da candidata anterior.
- [ ] Conferir bytes instalados e regressão completa na candidata final; não repetir campanhas sem mudança, falha ou dúvida nova que justifique.

## Evidência e decisão

Reutilizar o registro canônico `docs/integracao-arquivos.md`. Artefatos da campanha: `validation/technical-audit-20261026/`, com manifesto, índice de casos, ocorrências, séries/amostras, hashes e relatório final. Logs limitados, trechos direcionados, sem dados pessoais, credenciais, tokens ou dump integral de documentos. O relatório de segurança fica no diretório autoritativo retornado pelo serviço; apenas vinculá-lo ao relatório geral.

Relatório final: candidata/escopo; cobertura planejada versus executada; resultados; causas/correções/retestes; medições e comparações válidas; regressões; limites, riscos residuais, itens não verificáveis e otimizações futuras proporcionais; limpeza e estado das sessões preservadas.

**APROVADA DENTRO DO ESCOPO** somente com todos os casos aplicáveis executados, critérios prévios sustentados por medição válida, nenhuma falha bloqueadora e nenhuma lacuna crítica. Delimitar dados, ambiente, carga e duração. **NÃO APROVADA PARA PRODUÇÃO** se houver bloqueador ou evidência crítica insuficiente; distinguir tecnicamente reprovação confirmada de conclusão inconclusiva. Casos não aplicáveis exigem justificativa; casos indisponíveis não viram não aplicáveis. O parecer não realiza deploy.

## Estado ao preparar este plano

Somente leitura/inventário e planejamento após a nova instrução. Nenhum novo teste ou correção executado nesta etapa. Numeração instalada no diálogo `8ce9d03568fe8e54`; base de tabela posterior ainda não compilada. Figma tem três pendências não confirmadas devido a timeouts de edição. O último `get_goal` retornou ausência de meta ativa; criar a meta combinada após concluir/revisar o planejamento, sem orçamento de tokens presumido.

Revisão independente do plano concluída em 26/10/2026: três lacunas (referências visuais, oráculo DOCX e decisão de desempenho sem baseline) resolvidas nas definições acima pela sessão principal. Nenhuma exigiu informação adicional do usuário. A revisão não executou testes nem alterou arquivos. Swift/swiftc estão disponíveis; SwiftLint, ESLint, oxlint, biome e tsc não foram encontrados no PATH durante o inventário. O plano não presume que esses executores estejam instalados.
