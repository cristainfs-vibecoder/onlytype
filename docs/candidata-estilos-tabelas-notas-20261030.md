# Candidata de estilos, tabelas e notas — 30/10/2026

Esta branch de revisão contém somente o delta funcional e os materiais canônicos da candidata existente, reaplicados sobre a main preservada. O perfil de testes, seu README e duas asserções exclusivas do nome do bundle de testes foram excluídos. A documentação de integração da produção foi mantida. Não houve checkout de código na produção, instalação, reinício ou promoção.

Origem testada: worktree ONLYOFFICE-testes/app, branch candidata/estilos-tabelas-notas-20261030, commit 69c8851 (aplicativo idêntico por SHA-256 ao validado pela conversa Figma). A entrega da outra conversa registra 637 testes e reversão/retorno da candidata com 19 critérios de integridade em cada etapa. Esta organização verificou a preservação dos arquivos e a separação dos perfis; não refez a campanha funcional nem executou esta árvore de revisão como produção.

Base da produção: 1b294d4, tag base/producao-20261030. Referência dos testes: 48a7db1, tag base/testes-referencia-20261030 (produção preservada mais perfil, sem alegar snapshot histórico integral). Fontes, patches, binários e manifestos da candidata foram mantidos. Portas, contêiner, volumes, imagem-base e identidades da produção permanecem os da main.

O PR é de revisão e deve permanecer em rascunho até autorização de promoção. Antes de publicar, revisar diferenças sobre a main atual, conferir a tupla de hashes do motor, preservar documentos e preparar retorno. Não copiar dados/segredos ou as configurações da instância de testes. Um push ou merge não deve acionar deploy automático.

Revisão anterior ao merge: navegação Tabela→Parágrafo e Tabela→Tabela corrigida no estado existente. Duas regressões demonstradas antes, três testes novos verdes, suíte640/640 e verificação real Tabela→Normal sem alteração documental. Janela bf83da3447d55f70/painel6ac4ca378f2faa32. Reconferência independente sem achado acionável.
