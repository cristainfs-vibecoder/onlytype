# Retomada em três conversas · 27/10/2026

O usuário mandou encerrar e arquivar a conversa **Herdar**, ID `01a17885-97d1-7052-bd4d-5a7bf0903599`, transferindo o trabalho para três conversas:

1. Organização e redução de peso do Figma: GPT-6.1 Terra, alto, rápido; **sem Meta**.
2. Finalização do conceito de Numeração e consistência de Tabela no Figma: GPT-6.1 Terra, alto, rápido; **com Meta**.
3. Implementação e validação do conceito entregue, ao menos Numeração: GPT-6.1 Sol, extra alto, rápido; **com Meta**. Somente esta conversa altera código do aplicativo.

A limpeza é independente. Conceito e implementação são dependentes: primeiro desenho/protótipo conferidos no Figma, depois aplicação na instância de testes. A autorização humana inclui acompanhar e transmitir a entrega entre essas três conversas. Seus IDs serão registrados em `coordination.json`.

Os modelos e esforços foram definidos na criação. **Rápido permanece pendente de ajuste manual no seletor de cada conversa**: a ferramenta de criação não expõe serviceTier, e a automação da interface do Codex foi bloqueada. A CLI pública tem thread/settings/update, mas não há daemon/control socket existente acessível para esse caminho; não iniciar outro servidor, não editar banco interno/configuração global nem repetir essa investigação. Prosseguir com o trabalho autorizado após a liberação; não afirmar que Rápido está ativo sem confirmação.

## Fontes e restrições comuns

- Biblioteca existente: https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg. Não criar outra biblioteca como atalho.
- Instância única: `/Users/cristianscopel/Developer/Aplicativos/ONLYOFFICE-testes/app`. Pasta não é Git. Não criar repositório, worktree, cópia, dependência, frontend, serviço ou contêiner adicional.
- Produção `/Users/cristianscopel/Developer/Aplicativos/ONLYOFFICE` está fora de autorização: nenhum deploy, promoção, escrita ou reinício.
- Ler AGENTS.md da raiz de testes e do app. Aplicar skills `onlyoffice-design-menus`, `onlyoffice-nativo-e-leve`; `karpathy-guidelines` antes de código ou scripts. Navegação somente pelo navegador interno; preservar abas/sessões do usuário.
- Cada conversa Figma deve iniciar a sessão oficial adequada ao seu próprio trabalho, com o mesmo fileKey, e usar o UUID devolvido. A sessão anterior `1d6e17f6-9c0d-4a62-8d1e-fa6bdc27f310` identifica o histórico; não supor que handles de browser ou variáveis JS desta conversa estejam disponíveis nas novas.
- Extração dirigida e saídas brutas menores que 100 KB. Não pesquisar node_modules ou bundles indiscriminadamente.
- O usuário autorizou excepcionalmente **revisão independente aqui em substituição ao Claude CLI**, pois a organização bloqueou o Claude Code. Não repetir testes de autenticação do Claude nem parar por essa dependência já dispensada. Somente a sessão principal da conversa de código edita; revisores são somente leitura; corrigir achados concretos e limitar cada ciclo a três rodadas.

## Situação do Figma

O usuário confirmou travamento também no próprio Figma. `get_metadata`, `get_design_context` e `get_screenshot` funcionam. `use_figma` retornou timeout repetidamente, inclusive com `return {ok:true}` sem acessar nós: isso não prova que o tamanho seja a causa exclusiva.

O navegador interno conseguiu abrir após alguns minutos apontando primeiro para o pequeno componente `5:87`, com URL completa `https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg/ONLYOFFICE-%E2%80%94-Biblioteca-do-editor-de-estilos?node-id=5-87`. Depois foi possível selecionar a página 07 e editar pela UI. Não repetir tentativas idênticas indefinidamente. Por UI, locators semânticos Playwright funcionaram melhor que cliques AX em índices. Em listas de camadas, clicar no **texto**: o centro da linha pode atingir o cadeado/olho. Uma alteração acidental de bloqueio de `605:21` foi revertida; ele está desbloqueado como antes.

Referências: `docs/design-system.md`; `docs/design-system/figma-assets-v1.json`; `docs/design-system/numeracao-tabela/{README.md,figma-ids.json,figma-complementacao-ids.json}`. Scripts/estados recuperáveis: `/Users/cristianscopel/Documents/Codex/Protótipos de numeração e tabela 2026-10-26/`.

## Coordenação e propriedade

A limpeza pode inspecionar o arquivo inteiro, mas não apagar, renomear ou mover nós ativos do conceito sem combinar os IDs com a conversa de conceito. Conceito é dono das telas ativas e do novo cabeçalho/navegação. Não recriar ou reaplicar em massa o arquivo antigo sobre o trabalho concorrente. Não confundir reorganização visual com redução de peso.

Conceito publica `design-ready.json` nesta pasta somente depois de verificar desenho e protótipo; até lá o arquivo deve indicar estado pendente ou não existir. A publicação identifica nós/revisão, capturas e comportamentos entregues. A conversa de código acompanha por `wait_threads` e pelos arquivos de entrega, com esperas limitadas e estado atual; não presume conclusão por silêncio ou tempo decorrido. Pode preparar baseline e verificações independentes enquanto espera, mas não aplicar a nova navegação antes da entrega.

Ao concluir cada escopo, atualizar seu relatório e enviar o resultado às conversas pertinentes, conforme a coordenação solicitada pelo usuário. A conversa original será arquivada; não depende dela para continuar.
