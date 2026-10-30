"""Produce the design coverage ledger from the existing 475-entry inventory."""
import csv, json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DOCS = ROOT.parent.parent
items = json.loads((DOCS / 'referencias/estilos-2026-10-23/inventario.json').read_text())
frames = {
 'Geral': ('59:425', '59:2201'), 'Fonte > Básico': ('47:3', '59:1795'),
 'Fonte > Recursos': ('59:755', '59:2529'), 'Parágrafo': ('59:242', '59:2018'),
 'Tabulações': ('59:951', '59:2723'), 'Bordas e fundo': ('59:1169', '59:2930'),
 'Numeração': ('59:1406', '59:3157'), 'Idioma': ('59:1610', '59:3353'),
}
destinations = {1:'Geral', 2:'Fonte > Básico', 3:'Fonte > Básico', 4:'Idioma', 5:'Fonte > Recursos', 6:'Transversal', 7:'Parágrafo', 8:'Parágrafo', 9:'Tabulações', 10:'Bordas e fundo', 11:'Numeração', 12:'Numeração > Fonte do nível (futuro)', 13:'Tabela (contexto futuro)', 14:'Linha (contexto futuro)', 15:'Célula (contexto futuro)', 16:'Regiões condicionais de tabela (contexto futuro)', 17:'Capitular e moldura (investigação)', 18:'Documento e seção', 19:'Conteúdo ou visualização', 20:'Painel de estilos', 21:'Interno', 22:'Sem suporte comprovado'}
owners = {1:'Estilo',2:'Texto do estilo',3:'Texto do estilo / script',4:'Idioma do texto',5:'Texto do estilo / face efetiva',6:'Propriedade própria e herança',7:'Parágrafo',8:'Parágrafo / regra própria NoIndentAfter',9:'Parágrafo / array de paradas',10:'Parágrafo / lado da borda ou sombreamento',11:'Vínculo e nível de lista',12:'Texto do nível de lista',13:'Tabela',14:'Linha',15:'Célula',16:'Região condicional de tabela',17:'Moldura do parágrafo',18:'Documento ou seção',19:'Conteúdo / seleção / visualização',20:'Painel e preferências locais',21:'Modelo interno',22:'Não demonstrado no motor instalado'}
controls = {
 '01-001':'Campo de nome', '01-002':'Lista de tipos', '01-003':'Lista de bases compatíveis', '01-004':'Opção Sem estilo base', '01-006':'Indicador Vinculado e restrições', '01-014':'Ação Novo estilo', '01-015':'Troca de tipo prepara cópia', '01-016':'Lista de estilos', '01-017':'Prévia representativa',
 '02-001':'Lista de famílias', '02-002':'Campo numérico 96×32', '02-003':'B independente', '02-004':'I independente', '02-005':'U independente', '02-006':'Grupo de ícones Tachado', '02-007':'Grupo de ícones Tachado', '02-008':'Grupo de ícones Caixa', '02-009':'Grupo de ícones Caixa', '02-010':'Ícone sobrescrito exclusivo', '02-011':'Ícone subscrito exclusivo', '02-012':'Campo numérico Espaçamento', '02-013':'Campo numérico Deslocamento', '02-014':'Amostra e paleta RGB', '02-015':'Opção Automática da paleta', '02-017':'Paleta visual de 16 cores + Nenhum',
 '04-001':'Lista Latino + origem e retorno à herança', '06-001':'Menu ⋯ da propriedade', '06-002':'Ação Herdar caractere', '06-003':'Tooltip/menu de origem', '06-004':'Valor e origem independentes',
 '07-001':'Quatro ícones de alinhamento', '07-002':'Campo numérico À esquerda', '07-003':'Campo numérico À direita', '07-004':'Campo numérico Primeira linha', '07-005':'Campo numérico Antes', '07-006':'Campo numérico Depois', '07-007':'Auto liga/desliga, medida preservada (proposta)', '07-008':'Auto liga/desliga, medida preservada (proposta)', '07-009':'Lista da regra de entrelinha', '07-010':'Campo com unidade dependente', '07-011':'Interruptor contextual', '07-012':'Interruptor Manter linhas', '07-013':'Interruptor Manter com o próximo', '07-014':'Interruptor Viúvas/órfãs', '07-015':'Interruptor Quebra antes', '07-016':'Lista Nível estrutural', '08-001':'Interruptor Próximo sem recuo', '08-002':'Sem controle adicional', '08-003':'Sem controle adicional',
 '09-001':'Lista de paradas + campo + Adicionar/Atualizar/Remover', '09-002':'Três ícones de alinhamento', '09-004':'Nenhum líder; implícito',
 '10-022':'Amostra de fundo e paleta RGB', '10-023':'Fundo preservado; remoção geral não comprovada',
 '11-001':'Lista de vínculo', '11-002':'Lista Nível do estilo', '11-003':'Ícone Criar numeração', '11-004':'Ícone Criar hierarquia', '11-005':'Ícone Criar marcadores', '11-006':'Opção Sem vínculo próprio', '11-007':'Catálogo de 65 formatos', '11-008':'Seletor inline de símbolos', '11-009':'Campo de padrão com tokens', '11-010':'Inserir nível anterior', '11-011':'Campo Iniciar em', '11-012':'Lista Reinício', '11-013':'Opção Nunca', '11-014':'Tab/Espaço/Nada diretos', '11-015':'Três ícones de alinhamento', '11-016':'Campo Posição', '11-017':'Campo Recuo do texto', '11-018':'Interruptor + campo Tabulação em', '11-019':'Lista Fonte do marcador', '11-020':'Lista/tamanho Igual ao texto', '11-021':'B do nível', '11-022':'I do nível', '11-023':'Paleta Cor do marcador', '11-026':'Início do nível / preservar override específico', '11-027':'Somente subconjunto integrado; preservar demais overrides', '11-028':'Valor importado indisponível, preservado',
}

rows=[]
for item in items:
    key=item['id']; cat=int(key[:2]); num=int(key[3:]); candidate=item['candidate']; dest=destinations[cat]
    if candidate in ('Sim','Condicional','Automático','Implícito'): support='Existente no recorte atual P/T'
    elif candidate in ('Parcial','Identifica'): support='Parcial; respeitar limite do contrato'
    elif candidate=='Preserva': support='Preservado; sem edição ativa'
    else: support='Investigação; sem contrato integrado comprovado'
    design='Controle desenhado' if key in controls or cat==5 or (cat==10 and num<=20) else 'Sem controle ativo; lacuna registrada'
    control=controls.get(key,'Nenhum controle ativo')
    if cat==5:
        control='Lista dinâmica: interruptor binário ou alternativas reais; herdar por recurso/conjunto'
    if cat==10 and num<=20:
        control=['Ícone do lado + Nenhum/Contínuo diretos','Campo Espessura 0,25–6 pt','Campo Distância 0–31 pt','Amostra e paleta RGB'][(num-1)%4]
    if cat in (13,14,15,16): support='Modelo nativo identificado; editor integrado deste contexto ausente'; design='Futuro contexto; sem usar Fonte/Parágrafo como substituto'
    if cat==12 or key in ('11-024','11-025','11-028','11-029'):
        support='Preservado; sem edição ativa'; design='Preservar importação'; control=controls.get(key,'Nenhum controle ativo')
    if cat==17: design='Investigação de contexto; não integrar como propriedade simples'
    if cat in (18,19,21): support='Fora do editor de propriedades de estilo'; design='Excluído das sete abas'
    if cat==20: support='Existente no painel; recorte atual P/T'; design='Preservar no painel, fora das sete abas'
    if cat==22: support='Sem suporte comprovado na versão instalada'; design='Excluído até prova de leitura/escrita/remoção/persistência'
    if key in ('07-007','07-008'): support='Setter público identificado; integração atual ausente'; design='Proposta desenhada; validar integração antes de implementar'
    if key=='04-001': support='Parcial: 7 opções na UI; comando aceita catálogo maior; herança condicionada'
    if key=='06-007': support='Restrição atual: edição de caractere/idioma bloqueada em vinculado'; design='Estado preservado e aviso por tooltip'
    if key=='09-009': design='Lacuna: remover todas próprias não integrado'
    if key=='11-026': design='Parcial: início do nível demonstrado; override específico da instância não substituído'
    interaction='Sem interação de edição; preservar ou tratar no contexto indicado'
    if design.startswith(('Controle','Proposta')) or key=='06-007': interaction='Interação correspondente no protótipo; rascunho compartilhado, Aplicar/OK/Cancelar; escolhas finitas documentadas'
    if cat==5: interaction='Catálogo varia por família/face; zero, desligado e herdado distintos; carregando/erro/vazio'
    if key in ('08-002','08-003'): interaction='Efeito da regra própria; não criar outro controle'
    root=frames.get(dest)
    verification='Contrato e destino revisados; teste individual de apresentação ainda não certificado'
    if key in ('02-007','02-008','02-017','07-007','09-002','11-005','11-014','11-015') or (cat==10 and num in (1,17)):
        verification='Interação representativa percorrida em apresentação; consultar evidências no estado.json'
    if design.startswith(('Excluído','Futuro','Lacuna','Investigação','Sem controle')): verification='Classificação documental; não alegar controle ou teste runtime'
    rows.append({'id':key,'categoria':item['category'],'opcao':item['option'],'dono':owners[cat],'destino':dest,'suporteAtual':support,'design':design,'controle':control,'interacao':interaction,'verificacao':verification,'frames':{'claro':root[0],'escuro':root[1]} if root else {},'valoresELimites':item['values'],'mecanismo':item['mechanism'],'campos':item['fields'],'evidenciaEstudo':item['evidence'],'observacaoEstudo':item['gap']})

evidence_by_tab = {
 'Geral':['apresentacao-geral-validacoes.png','apresentacao-geral-copia-nome-preservado.png','apresentacao-ok-copia.png'],
 'Fonte > Básico':['apresentacao-fonte-icones.png','apresentacao-foco-tab-espaco.png','acoes-diretas-paleta-apresentacao.png'],
 'Fonte > Recursos':['apresentacao-catalogo-recuperado.png','apresentacao-opentype-alternativa.png','apresentacao-source-italico.png','apresentacao-zapf-sem-recursos.png','apresentacao-vinculado-opentype-preservado.png'],
 'Parágrafo':['acoes-diretas-auto-apresentacao.png','apresentacao-paragrafo-entrelinha-fluxo.png'],
 'Tabulações':['apresentacao-tabulacao-atualizada.png','apresentacao-tabulacao-removida.png','apresentacao-importacao-especial.png'],
 'Bordas e fundo':['apresentacao-bordas-icones.png','apresentacao-bordas-paleta.png','apresentacao-importacao-bordas.png'],
 'Numeração':['apresentacao-numeracao-nivel2.png','apresentacao-compacto-cancelar-restaurado.png','apresentacao-paleta-compacta.png','apresentacao-reinicio-importado.png'],
 'Idioma':['apresentacao-idioma-herdado-aplicado.png','apresentacao-idioma-cancelar-restaurado.png'],
}
for row in rows:
    row['evidenciasApresentacao']=[f for f in evidence_by_tab.get(row['destino'],[]) if (ROOT/f).exists()]
    active=row['design'].startswith(('Controle','Proposta')) or row['id']=='06-007'
    row['auditoriaEstrutural']='Auditoria inicial do painel; revisão focal de Fonte/Parágrafo/Bordas em densidade-auto-ids.json' if active else 'Classificação documental; sem editor ativo deste item'
    if active:
        row['verificacao']='Estrutura do painel auditada; apresentação representativa do grupo, sem afirmar teste isolado deste item'
        if row['id'].startswith('05-'):
            row['verificacao']='Mecanismo dinâmico verificado em3famílias; disponibilidade desta tag depende do catálogo real da face'
assert len(rows)==475 and len({r['id'] for r in rows})==475
rows.sort(key=lambda row: row['id'])
(ROOT/'matriz-cobertura.json').write_text(json.dumps({'schemaVersion':1,'date':'2026-10-24','source':'docs/referencias/estilos-2026-10-23/inventario.json','currentEvidence':'Auditorias de recortes P/T; contratos resumidos em estado.json e registro de design. Campos production/candidate do inventário são históricos e não foram copiados como conclusão atual.','figmaOnly':True,'rows':rows},ensure_ascii=False,indent=2)+'\n')
fields=['id','opcao','dono','destino','suporteAtual','design','controle','interacao','verificacao','auditoriaEstrutural','evidenciasApresentacao']
with (ROOT/'matriz-cobertura.csv').open('w',newline='') as f:
    w=csv.DictWriter(f,fieldnames=fields,extrasaction='ignore');w.writeheader()
    for row in rows:
        w.writerow({**row,'evidenciasApresentacao':'; '.join(row['evidenciasApresentacao'])})
print(json.dumps({'entries':len(rows),'categories':len({r['categoria'] for r in rows}),'uniqueIds':len({r['id'] for r in rows})}))
