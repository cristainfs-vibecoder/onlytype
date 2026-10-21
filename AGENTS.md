# ONLYOFFICE nativo e leve

Antes de alterar código, aplique `karpathy-guidelines` e os princípios de `superdoc-nativo-e-leve`, também neste projeto, conforme solicitado pelo usuário.

- Preserve o funcionamento nativo e reutilize primeiro configurações, APIs e extensões oficiais da versão instalada.
- Acrescente apenas a interface ou capacidade comprovadamente ausente. Não recrie documento, seleção, histórico, estilos ou paginação fora do motor.
- Não acrescente dependências, polling, varreduras do DOM ou trabalho por tecla/seleção para resolver uma interação localizada.
- Alterações internas indispensáveis devem ser mínimas, isoladas, verificadas por versão/hash e desativáveis com restauração dos originais. Nunca aplique patches aproximados após atualização.
- Teste em DOCX fictício separado: interação, preservação da formatação não alterada, desfazer/refazer e salvar/reabrir. Proteja sessões pendentes antes de reiniciar ou recarregar.
- Não prometa desempenho sem medição proporcional. Registre decisões duráveis em `docs/integracao-arquivos.md`, sem criar documentação paralela desnecessária.
