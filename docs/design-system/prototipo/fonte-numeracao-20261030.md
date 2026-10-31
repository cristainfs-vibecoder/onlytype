# Fonte da numeração — 30/10/2026

Desenho aprovado a partir da imagem da conversa, com duas exceções solicitadas: remover Idioma e as linhas entre os recursos da fonte.

[Claro](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg/ONLYOFFICE?node-id=1046-11272) · [Escuro](https://www.figma.com/design/qVq7OzPrIS97ITDx0TVAfg/ONLYOFFICE?node-id=1184-6977)

## Composição

Janela compartilhada de 1040×704, com título local Fonte da numeração e sem abas ou seletor de estilos. Componentes principais preservados. Prévia compartilhada de 352×492, com folha branca de cantos quadrados nos dois temas. Configurações com rolagem à esquerda e prévia fixa à direita. Cancelar e OK usam botões compartilhados. A entrada Fonte da numeração abre a versão do mesmo tema.

Família, tamanho, formato, posição, tachado, caixa, cor, realce, fundo do marcador, espaçamento e deslocamento reaproveitam os controles da Fonte. Recursos formam uma lista única, sem subdivisões e sem separadores entre linhas; cada recurso usa select Automático / Ativado / Desativado. O catálogo de referência contém 57 entradas, incluindo conjuntos estilísticos; a implementação deverá limitar o catálogo à família/face efetivamente resolvida. Automático preserva o comportamento padrão/herdado do recurso, distinto de Desativado.

## Contrato e cobertura

| Propriedades | Dono / evidência reaproveitada | Decisão / limites |
| --- | --- | --- |
| Família, tamanho, negrito, itálico, sublinhado, cor | Marcador do nível; controles existentes de MarkerFontBasic.jsx | Somente marcador; não escrever a fonte do parágrafo. |
| Posição, caixa, tachado, realce e fundo | Marcador; MarkerFormatting.jsx | Duplo tachado permanece importado/indisponível para nova autoria. |
| Espaçamento e deslocamento | Campos de marcador já mapeados em numbering-draft-state.js | Exposição consolidada proposta; validar limites/unidades ao implementar. |
| Recursos OpenType | Marcador; MarkerResources.jsx e marker-resources.js | Lista plana substitui as categorias visuais. Catálogo depende da face; não garante que toda fonte tenha todos os recursos. |
| Prévia | Número e nome do estilo vinculado | Amostra ilustrativa 1.1., 1.2., 1.3. com Título 2. Numerais em serifada azul; nome em fonte preta independente. Não comprova composição dinâmica do motor. |
| Seguir formatação do texto | Herança do marcador | O protótipo restaura recursos a Automático e os atributos básicos à fonte do texto vinculado. A implementação deverá usar inheritMarkerFormatting e resolver o estilo real do nível. |
| Idioma | Fora desta tela por decisão explícita | Removido do desenho; demais abas preservadas. |

## Verificação e entrega

Conferidos ambos os temas por captura e leitura estrutural: janela 1040×704, folha branca com raio zero, ausência de Idioma, ausência de traços nas 57 linhas de recursos e ausência de imagens achatadas no conteúdo. UI usa Inter; a amostra serifada usa Source Serif 4 como referência visual. Recursos usam variáveis próprias compartilhadas entre os dois temas, seletores existentes e menu com os três estados. Destinos dos botões Fonte conferidos estruturalmente.

Atualização dinâmica concluída no Figma: os dois modos usam a amostra compartilhada `1187:9478`, com números ligados a variáveis próprias e nomes de estilo separados. Família/face, tamanho, negrito/itálico/sublinhado, tachado simples, cor, realce, fundo, espaçamento e deslocamento atualizam apenas os números. Sobrescrito/subscrito ajustam tamanho e posição. Caixa não muda estes exemplos numéricos. OK confirma o rascunho; Cancelar o restaura; Seguir formatação do texto usa a aparência do texto vinculado e recursos Automático. Testados percursos representativos no navegador interno em ambos modos; no escuro, confirmado aplicado 12, rascunho 14 e Cancelar de volta a 12. Valores exibidos pelos controles acompanham as variáveis. As ações usam condições independentes com captura do estado anterior: o arquivo não preserva mais de duas alternativas por condição. A renderização completa dos recursos OpenType, entrada numérica arbitrária, filtragem por face, teclado/foco, contraste e acessibilidade permanecem critérios do fluxo de implementação. Critério documental: alterar apenas o marcador, preservar o estilo vinculado, desfazer/refazer e exportar/reabrir sem perder atributos não editados.

Somente Figma e documentação. Nenhum código do aplicativo, serviço ou instalação de produção alterado. Capturas anteriores à revisão deste diálogo são históricas. IDs confirmados no manifesto `numberingFontDialog20261030`.

Capturas atuais: [claro](fonte-numeracao-dinamica-claro-20261030.png) e [escuro](fonte-numeracao-dinamica-escuro-20261030.png). [IDs e evidências da ligação dinâmica](fonte-numeracao-dinamica-20261030.json). O estado estático anterior destas telas foi substituído. A folha e a janela mantêm suas dimensões. Recursos OpenType não são simulados por mudanças falsas no nome do estilo; a composição tipográfica deve usar o motor na aplicação.
