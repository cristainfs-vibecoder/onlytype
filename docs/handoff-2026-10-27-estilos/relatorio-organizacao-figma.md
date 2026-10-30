# Organização do Figma — diagnóstico de 27/10/2026

**Situação: interrompida por indisponibilidade de inspeção e edição; redução de peso não concluída.** Arquivo: https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg. Nenhum nó, variável, interação ou componente foi alterado ou removido nesta conversa; economia confirmada: zero. Não houve alteração do código do aplicativo.

## Evidências

- A sessão oficial desta conversa foi criada com sucesso (`972abcee-9cf4-42db-8521-22b46a6f0a8a`). Uma leitura programática mínima, `return {ok:true}`, expirou após aproximadamente 122 segundos. É uma verificação de disponibilidade, não um teste de desempenho do documento nem prova de causa.
- A leitura de metadados confirmou os oito nomes e IDs de páginas e os dois quadros ocultos `605:278` e `605:991`, com os respectivos marcadores. Os metadados não permitem confirmar todas as reações, ligações, referências de componentes ou variáveis. Não há prova suficiente para removê-los.
- A página `47:2` (03 · Protótipo de estilos) retornou aproximadamente 25,9 mil linhas de metadados; isso evidencia uma concentração estrutural relevante para investigação, mas não mede tamanho serializado, memória ou causa da lentidão. Instâncias e conteúdo relacionado exigem avaliação própria. As páginas anteriores têm referências ativas conforme os manifestos e não são consideradas descartáveis.
- A aba temporária do navegador interno, aberta com referência ao componente `5:87`, apresentou “Carregando”; após cerca de 30 segundos ainda não estava pronta e as tentativas seguintes de observar o estado expiraram. A aba foi fechada. Não há tempo confiável de abertura completa nem comparação antes/depois.
- A conversa de conceito informou o mesmo bloqueio no comando mínimo e no editor. Ela pediu preservar `605:9`, `605:760`, `605:383`, `605:1096`, `605:1473`, `646:2466`, `646:2827` e descendentes. Os candidatos históricos estão nessa área protegida e permanecem intactos.
- Os scripts locais da construção inicial mostram ligações de visibilidade dos marcadores a variáveis `pn/.../show/...`; isso confirma vínculo histórico, mas não determina o estado completo das referências atuais. Não remover esse namespace sem auditoria do grafo vivo.

## Continuação segura

1. Restabelecer o acesso estável ao editor e à inspeção programática; registrar condições e tempo de abertura completos. Não atribuir a falha ao tamanho sem evidência.
2. Coordenar com a conversa de conceito qualquer alteração nos nós ativos ou seus descendentes. Antes de qualquer exclusão, estabelecer ponto de recuperação confiável e examinar todos os destinos de protótipo, ações, bindings, instâncias e variáveis pertinentes, inclusive fora da página.
3. Avaliar os candidatos históricos e os menus indicados em `figma-organizacao.md`; preservar quando não houver prova de inutilidade. Investigar também a página 03 sem presumir abandono.
4. Caso haja mudança segura, registrar IDs e contagens, validar os fluxos nos dois temas, troca de níveis, recursos por face, menus e Aplicar/Cancelar/reabrir; comparar abertura em condições equivalentes. Se não houver mudança demonstravelmente segura, relatar essa limitação sem prometer ganho de desempenho.

A sessão de conceito foi informada da preservação e dos bloqueios. A ausência de modificações não constitui validação funcional dos fluxos.

## Retomada posterior

A leitura programática voltou a responder: o teste mínimo levou aproximadamente 2,3 segundos. Em `602:2`, cada quadro histórico (`605:278` e `605:991`) contém 105 nós (um quadro e 104 textos), nenhuma reação própria e 96 nós com vínculos de variáveis. Isso não comprova ausência de referências de entrada. A varredura de referências nas páginas foi interrompida antes de produzir resultados, a pedido da conversa de conceito, que informou operação pendente e possível disputa de recursos. Não se pode interpretar a varredura interrompida como ausência de referências.

A conversa de conceito registrou como ativos os indicadores `726:1553` e `726:1572` e seletores `726:31285`, `726:31290`, `726:31295`; controles antigos de tema e Voltar foram ocultados e devem ser preservados. Retomar somente após aviso de que a operação concorrente está concluída. Nenhuma alteração ou exclusão foi feita nesta retomada.

## Nova tentativa após liberação

Uma consulta somente de leitura, limitada ao quadro claro `605:9` e suas reações, expirou após aproximadamente 123 segundos sem produzir resultado. Não confirma nem descarta vínculos. A conversa de conceito pediu uso exclusivo temporário para verificar e ajustar o seletor; a consulta foi encerrada e não serão iniciadas outras operações até sua liberação. Nenhum elemento foi alterado ou removido.

## Verificação seguinte

Após nova liberação da conversa de conceito, o teste mínimo `return {ok:true}` voltou a expirar após aproximadamente 122 segundos. Nenhum nó foi acessado ou alterado nesse teste. A conversa de conceito retomou ajuste pontual e solicitou nova suspensão de chamadas; foi informada do resultado. A limpeza continua sem prova suficiente para exclusão e sem medição comparativa de desempenho.

## Aba existente do Arc

Com autorização expressa do usuário, foi usada a aba já aberta do Figma no Arc, sem operar outras abas. O editor respondeu à seleção da página 07 e mostrou a lista de camadas. Ao navegar na mesma aba para a prévia `605:278`, houve novo carregamento e o editor permaneceu nessa tela por mais de um minuto; edição estável não foi confirmada. Em seguida outra aba passou a estar selecionada, e a interação foi suspensa. Não houve exclusões nem alterações no arquivo. A tentativa de informar a conversa de conceito falhou porque ela estava arquivada.
