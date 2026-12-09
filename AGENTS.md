# ONLYOFFICE nativo e leve

O produto atual é a camada `desktop/` sobre o ONLYOFFICE Desktop Editors oficial 10.0.0 para macOS; o app Swift com servidor e interface web foi removido.

Antes de planejar, analisar, alterar, depurar, revisar ou testar código, aplique `karpathy-guidelines` e a skill `onlyoffice-nativo-e-leve`. No Claude, as skills equivalentes são `onlyoffice-desenvolver`, `onlyoffice-extensao-motor` e `onlyoffice-promover-versao`.

Alterações maiores devem ser implementadas e verificadas em instância separada, na raiz permanente `<test-root>`, e promovidas para produção somente após aprovação explícita do usuário para a candidata verificada. Respeite as cópias e threads em andamento conforme a skill.

- Preserve o funcionamento nativo e reutilize primeiro configurações, APIs e extensões oficiais da versão instalada.
- Acrescente apenas a interface ou capacidade comprovadamente ausente. Não recrie documento, seleção, histórico, estilos ou paginação fora do motor.
- Não acrescente dependências, polling, varreduras do DOM ou trabalho por tecla/seleção para resolver uma interação localizada.
- Alterações internas indispensáveis devem ser mínimas, isoladas, verificadas por versão/hash e desativáveis com restauração dos originais. Nunca aplique patches aproximados após atualização.
- Teste em DOCX fictício separado: interação, preservação da formatação não alterada, desfazer/refazer e salvar/reabrir. Proteja sessões pendentes antes de reiniciar ou recarregar.
- Não prometa desempenho sem medição proporcional. Registre decisões duráveis em `docs/integracao-arquivos.md`, sem criar documentação paralela desnecessária.
- Não deixe sobras no Mac. Ao fim de cada tarefa, mova para o Lixo temporários, builds intermediários, worktrees e clones temporários, cópias `*.previous` já conferidas, amostras e capturas que não sejam evidência citada no registro. Depois de validar uma versão em produção, mantenha no iCloud o instalador atual e o da versão anterior, para rollback, e mova os mais antigos para o Lixo.
- Antes de desenhar ou alterar a interface própria, consulte as regras no [Design System](https://claude.ai/artifact/AttSzFZN8HsrNp66F9zdiw) e as telas no [canvas de design](https://claude.ai/artifact/LU7RDBmQEFKM4F12rfQknY); o código continua sendo a fonte dos valores (ver `docs/design-system.md`).
