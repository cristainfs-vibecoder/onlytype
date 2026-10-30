# Aplicação do painel lateral aprovado

Objetivo autorizado: aplicar o conceito e interações da página Figma496:2 no app, entregar após conferência visual e teste manual na instância única4351/8102, SDK10.0.0-169. Especificação: README.md e prototipo-interacoes-ids.json desta pasta.

Abordagem: manter React, Base UI Menu, comandos existentes e retorno asc_onParaStyleName; ajustar somente composição/estados do painel. Usar AddWindowHeaderItem disponível na versão instalada para Novo estilo junto ao título nativo; manter fechar/reabrir e redimensionamento nativos. Sem novo estado de documento nem dependências. Não promover alteração maior para produção sem aprovação da candidata.

1. Ajustar StylePanel.jsx/panel.css: tipo por ícone20, opções32, cartões52, grupos44, recuo8/gap6, chevron logo após texto, seleção por faixa/contorno/marca e tooltip; limitar tamanho da prévia a22px. Preservar busca, arraste, grupos e permissões.
2. Usar extensão nativa do cabeçalho para Novo estilo, com instalação/remoção e estado indisponível. Verificar seu contrato por teste unitário.
3. Compilar e sincronizar somente o plugin da instância existente; verificar aplicação de estilo, retorno de seleção nativo, menus, teclado/foco, dois temas, recolhimentos, grupos, busca/lista, redimensionamento, zoom e fechar/reabrir em documento fictício. Rodar suíte pertinente e axe-core quando a superfície permitir.
4. Registrar hashes, capturas, resultados e limites em validation/style-panel-20261026 e docs/integracao-arquivos.md. Snapshot anterior guardado em validation/style-panel-20261026/before. Sem commit/push solicitado.

Pontos de atenção: nomes longos e tipo não devem deslocar ⋯; cor do texto pode exigir superfície integral de contraste; ícone e nome devem permanecer em hover/foco; menu não aplica estilo; seleção acompanha o documento, não o último clique. Validar funções documentais existentes, desfazer e salvar/reabrir na amostra, sem alterar contratos.
