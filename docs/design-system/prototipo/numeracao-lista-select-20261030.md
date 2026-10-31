# Numeração — linha Lista (30/10/2026)

A linha **Lista** fica abaixo do header **Configurações do Nível**, com o select **Nenhuma / Simples / Hierárquica**. A interface muda na mesma janela conforme a escolha.

| Escolha | Conteúdo | Prévia |
| --- | --- | --- |
| Nenhuma | Mantém header e linha Lista; recolhe os controles de nível e posição | Folha branca sem numeração |
| Simples | Configuração de um nível; mantém estilo vinculado, texto da numeração, Fonte, formato, início e posição | Três itens do mesmo nível, inicialmente 1., 2., 3., com o nome e a aparência do estilo vinculado |
| Hierárquica | Nove níveis selecionáveis, com configuração e vínculo por nível | Inicialmente 1., 1.1., 1.1.1. e composição progressiva até o nono nível |

A escolha de Simples/Hierárquica inicia o formato decimal em 1 e vincula o primeiro nível ao estilo em edição. Os demais vínculos são preservados; Sem estilo vinculado continua distinto de um nome de estilo real. A fonte do número permanece independente da fonte do parágrafo e o diálogo Fonte da numeração não foi alterado.

A janela compartilhada continua **1040×704**, com o título Configurações do estilo, abas e rodapé existentes. Prévia **352×492**, folha **328×440**, branca e de cantos quadrados. Nenhuma altura de janela foi modificada. A linha Lista usa auto layout em 500×40, com select de 248×32 alinhado à coluna de Estilo do nível. A seção configurada tem 240 px; Posição do número termina em y=620, alinhada à prévia. Fonte permanece ao lado do texto da numeração.

O componente compartilhado é `ONLYOFFICE / Seletor de tipo de lista`, conjunto `1166:2743`, variantes Claro `1166:2705` e Escuro `1166:2726`. Reaproveita o select e os botões/tokens existentes. As duas instâncias são `1167:6864` / `1167:7196`, em linhas `1172:6682` / `1172:6683`. Os componentes de cartões e seus estados na tela foram eliminados. A prévia compartilhada recebe a propriedade opcional Exibir lista simples; as outras abas mantêm essa propriedade desligada.

As entradas e saídas de Numeração foram conectadas às telas canônicas do próprio tema. O protótipo preserva a sincronização já existente; 38 campos pertinentes à escolha e configuração inicial são copiados entre rascunho e aplicado nos botões de Numeração. Não é uma revisão completa de todos os campos avançados ou combinações de caches de estilos.

Conferência interativa no escuro: Nenhuma, Simples, Hierárquica, mudança para o nível 2 conservando o tema, retorno a Nenhuma e Cancelar. Conferidos a hierarquia na folha, o nome do estilo, o botão Fonte e as opções do menu. No claro: layout, três rótulos, seleção de Nenhuma e Aplicar. A estrutura confirmou as dimensões fixas e os componentes vinculados.

Capturas da disposição, anteriores à remoção de Mais opções: [Nenhuma claro](numeracao-lista-nenhuma-claro-20261030.png), [Nenhuma escuro](numeracao-lista-nenhuma-escuro-20261030.png), [Simples escuro](numeracao-lista-simples-escuro-20261030.png), [Hierárquica escuro](numeracao-lista-hierarquica-escuro-20261030.png). [IDs, variáveis, escopo e limites](numeracao-lista-select-20261030.json).

A entrega é somente Figma e documentação. As variáveis e etapas de sincronização são mecanismos finitos do protótipo. O motor do editor deve gerir estilos e listas reais, herança, histórico e persistência em DOCX. Teclado, foco, acessibilidade e fidelidade documental dependem de verificação na implementação nativa.

Botão Mais opções removido dos dois temas em 30/10/2026 por não conter opções úteis. Conferidos os dois quadros: nenhum botão restante e janela preservada em 1040×704. Os demais controles permanecem.
