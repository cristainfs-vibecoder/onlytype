# Organização e redução de peso do Figma

Executar sem Meta, com GPT-6.1 Terra/alto/rápido. Ler README desta pasta. O usuário autorizou remover o desnecessário e otimizar o arquivo **mantendo integridade, componentes úteis e fluxos**. Não alterar código do aplicativo nem implementar o novo conceito de Numeração; coordenar as áreas que se cruzam com a conversa de conceito.

Auditoria somente de leitura feita pelo subagente `/root/auditar_leveza_figma`:

- Oito páginas no arquivo. Página `602:2` concentra os conceitos de Numeração/Tabela.
- Roots `605:9` e `605:760` retornaram 1.222 nós cada no XML de metadata, sem expandir conteúdo das instâncias.
- Família de painéis `646:2827`: 42 variantes, 21 seções por tema. Prévia atual `641:1295`: 179 nós no mestre.
- Manifesto registra 116 menus complementares por tema, mais menus básicos/principais; 995 conexões claras e 994 escuras. Modelo inicial registrou 958 variáveis centrais.
- Existem 22 quadros auxiliares da atualização inicial e cadeias posteriores de sincronização/abrir/Aplicar/OK/Cancelar. São funcionais: dividiram operações em 120 ações para contornar limite de pilha observado. **Não apagar só porque parecem auxiliares.**

## Candidatos prioritários, ainda sem exclusão

`605:278` (Claro) e `605:991` (Escuro) são “Histórico · prévia básica”, ocultos, 352×408, substituídos visualmente pelas instâncias `641:2363`/`641:3429`. Cada um contém 104 textos + quadro: 96 marcadores (2 contextos × 3 itens × 2 famílias × 4 tamanhos × 2 pesos) e oito textos. Exclusão potencial de 210 nós, sem promessa de ganho perceptível.

Alta confiança quanto à redundância visual, **mas sem allowlist de exclusão comprovada contra o grafo vivo completo**. Antes de remover, confirmar que quadros e descendentes não são destinos, não possuem ações necessárias e não são reutilizados em outro fluxo. Metadata não expõe reações, bindings ou mestre de instância suficientes para provar isso.

Menus antigos claros candidatos: `605:74`, `605:129`, `605:209`. Comparar com os complementares `646:2531`, `646:2507`, `646:2643` e submenus; os scripts posteriores redirecionam controles, mas a substituição total das ligações precisa ser conferida. Variáveis `pn/.../show/...` podem ter sobrado da prévia histórica; pesquisar referências antes de retirar. **Não apagar namespace pn inteiro**: família/tamanho/peso/cor ainda alimentam a prévia atual. Fundos “Fechar menu” podem ser consolidados somente com reconfiguração comprovada das ações, não por exclusão isolada.

## Preservar

Roots `605:9`, `605:760`, `605:383`, `605:1096`; launcher `605:1473`; célula `605:3`; família `646:2827`; mestre `641:1295` e instâncias atuais. Helpers `617:...` registrados no manifesto e cadeias `650:...`/`661:...`. Nove níveis, estados próprios/herdados/false/zero, catálogos por face, indisponibilidade, temas, rascunho/aplicado e Aplicar/Cancelar/OK. Páginas anteriores ainda têm referências ativas nos manifests: não demonstrado que sejam abandonadas.

Mudanças parciais atuais a preservar: `605:23` virou Seletor, x772/y20/244×32, rótulo Lista editorial; removida a interação que alternava para Numeração Escuro. `605:21` Voltar oculto e desbloqueado. Cabeçalho ainda em desenvolvimento pela conversa de conceito.

## Entrega e verificação

Criar ponto recuperável antes de exclusões; inventariar escopo e referências; remover somente o que provar dispensável; manter registro dos IDs e da economia de nós/regras/variáveis. Conferir prévias nos dois temas, troca de nível, recursos por face, menus e Aplicar/Cancelar/reabrir. Comparar abertura da mesma página sob condições equivalentes antes/depois; não atribuir travamento a tamanho nem prometer leveza sem medir. Mover helpers para uma seção só organiza a vista e não reduz peso por si.

Publicar relatório nesta pasta e comunicar à conversa de conceito o que mudou. Não usar Meta. Se uma exclusão segura não puder ser demonstrada, preservar e relatar a limitação; procurar outras melhorias comprováveis.
