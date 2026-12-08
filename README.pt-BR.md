# OnlyType

Tipografia de livro e estilos fáceis de gerenciar no ONLYOFFICE Desktop Editors.

[English](README.md) · Site: em breve

## O que é

Um plugin open-source com uma camada sobre o motor do ONLYOFFICE Desktop Editors oficial para macOS. Ele acrescenta:

- **Tipografia:** títulos equilibrados, composição do parágrafo inteiro, menos rios de branco, ajuste sutil da largura das letras, alinhamento óptico, controle da última linha, hifenização e recursos OpenType.
- **Estilos:** um painel lateral para buscar, agrupar e aplicar estilos, e um só editor para estilos de parágrafo, caractere, lista e tabela, com prévia.
- **Ferramentas do documento:** estilos de tabela, configurações de notas de rodapé e de fim, grade de desenho e modelos `.dotx` locais na tela inicial.
- **Agentes de IA:** um servidor MCP para o Claude, o Codex ou outro cliente MCP ler e editar o documento aberto. Notas, campos e links ficam protegidos, e cada escrita informa se o arquivo original foi gravado.

## Por que existe

Sou advogado, não programador. Gosto de tipografia, de diagramação e de documentos bem-feitos. Os editores que testei eram simples demais, pagos, cheios de telemetria ou complexos como o InDesign e o Affinity. O ONLYOFFICE é um motor open-source confiável, então construí em cima dele.

O código foi escrito com ajuda de agentes de IA (Claude e Codex), e o histórico de commits mostra isso. Abro o projeto para que quem entende mais de código possa revisá-lo e melhorá-lo.

## Por que não está na loja de plugins

Uma parte do projeto é um plugin comum. A outra muda o motor do editor, e é ela que permite os recursos de tipografia. A loja de plugins do ONLYOFFICE só aceita plugins que não mexem no motor. Por isso o projeto tem instalação própria.

## Requisitos

- macOS em Apple Silicon
- ONLYOFFICE Desktop Editors 10.0.0

## Instalar

Pelo pacote: baixe na página de Releases (ainda não publicada) e abra. Ele aplica a camada sobre o Desktop Editors instalado. Abrir outro pacote sobre uma camada já instalada troca a camada numa etapa só, refeita a partir do app original guardado; se algo falhar, a camada anterior volta. Isso vale para pacotes gerados a partir da versão 0.2.0, inclusive um mais antigo que a camada instalada. Pacotes anteriores a ela (como o 0.1.0) ainda pedem `onlyoffice-camada restaurar` antes.

```sh
onlyoffice-camada status      # o que está instalado
onlyoffice-camada verificar   # confere os arquivos da camada
onlyoffice-camada restaurar   # volta ao app original
```

Pelo código:

```sh
npm ci --prefix extensions/style-editor/ui
npm run build:styles                    # painel e editor de estilos
node packaging/macos/desktop/build.mjs  # pacote de instalação da camada
npm test
```

O manifesto e o instalador da camada ficam em `desktop/`. Os patches do motor e o código do plugin ficam em `extensions/`.

## Organização

| Caminho | O que contém |
| --- | --- |
| `extensions/style-editor/` | Painel e editor de estilos (React) |
| `extensions/paragraph-composer/` | Composição do parágrafo inteiro |
| `extensions/font-features/` | Alinhamento óptico, equilíbrio de linhas, OpenType |
| `extensions/notes/`, `extensions/grid/`, `extensions/hyphenation/` | Notas, grade de desenho, hifenização |
| `desktop/` | Camada do Desktop Editors, modelos, servidor MCP |
| `docs/integracao-arquivos.md` | Registro das decisões técnicas |

Algumas pastas (`server/`, `onlyoffice.command`, `image.txt`) são da versão anterior, que rodava o ONLYOFFICE Docs no Colima. Está prevista uma versão revisada do servidor local opcional.

## Contribuir

Issues e pull requests são bem-vindos, de um relato de teste a uma correção. Mantenha os PRs pequenos: descreva o problema, a mudança e como conferir. Rode `npm test` antes de abrir.

## Licença

GNU Affero General Public License v3.0, a mesma do ONLYOFFICE, porque uma parte deste projeto altera o motor do ONLYOFFICE. Veja o arquivo [LICENSE](LICENSE). As fontes incluídas mantêm as próprias licenças (SIL Open Font License, junto de cada fonte).

ONLYOFFICE é marca registrada da Ascensio System SIA. Este projeto é independente e não tem afiliação com a Ascensio System SIA.
