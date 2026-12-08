# Contexto Completo de Arquitetura e Implementação — Nexus ERP (v2.0)

Este documento consolida toda a arquitetura modular, assinaturas reais de APIs internas, componentes de UX/Segurança criados e regras de negócio implementadas no **Nexus ERP** (sistema de gestão escolar em HTML/CSS/JS puro + Google Apps Script). Use este arquivo como prompt inicial em uma nova conversa para retomar o desenvolvimento com 100% de contexto.

---

## 1. Visão Geral da Arquitetura & Menus do Sistema

* **Stack:** HTML5, CSS3 (variáveis nativas `--erp-surface`, `--erp-text`, `--erp-border`, `--erp-primary`, `--erp-control-bg`, `--erp-control-hover`, `--erp-muted`), Vanilla JS (padrão IIFE acoplado a `window.<NomeManager>`) e Backend em **Google Apps Script** (`erpApiGet`, `erpApiPost`).
* **Módulos de Navegação (Sidebar):**
  * **Rotina Escolar:** Alunos (`#alunos`), Ficha Individual (`#ficha-aluno`), Frequências (`#frequencia`), Ocorrências (`#ocorrencias`), Atendimentos (`#atendimentos`).
  * **Relatórios e Documentos:** Central de Relatórios, Documentos Emitidos.
  * **Institucional & Adm/Segurança:** Dados da Escola, Usuários, Configurações (`sistema_config`), Logs de Acesso.

---

## 2. Assinaturas Reais dos Gerenciadores Modulares (Frontend)

> **Atenção:** Os gerenciadores abaixo utilizam métodos estáticos `.criar()` e `.registrar()` (e **não** `new Manager()`).

### A. `ToolbarManager.criar(seletor, opcoes)`
* **Configuração:** `{ id, modo: 'bloco', seletorDensidade: true, busca: { placeholder, debounce: 400, apenasNoEnter, onSearch }, acoes: [...] }`.
* **Busca com Debounce Automático (400ms):** Aguarda `400ms` após a digitação para chamar `onSearch(termo)`, dispara imediatamente no `Enter`, no botão `"X"` (`search`) ou no clique da lupa (`svg`), e evita consultas duplicadas via `ultimoTermo`.
* **Controle de Botões:** `toolbarInstancia.setEstadoBotao(actionId, { desabilitado, visivel })`.
* **Badge de Filtros:** O botão com `id: 'filtrar'` recebe automaticamente `.nexus-tb__badge` quando vinculado à `FilterBarManager`.

### B. `FilterBarManager.criar(seletor, opcoes)`
* **Configuração:** `{ modo: 'bloco', recolhivel: true, abertoInicial: false, toolbarVinculada: toolbarInstancia, aplicarManual: true, campos: [...], onChange, onClear }`.
* **Métodos principais:** `alternarVisibilidade()`, `obterValores()`, `definirValor(campoId, val, dispararChange)`, `atualizarOpcoes(campoId, lista)`, `limpar(dispararChange)`, `setCarregando(bool)`.
* **Regra de `onClear`:** Limpa os inputs e o cache de filtros no `sessionStorage`, mantendo a tabela atual intacta até o usuário clicar em **Atualizar**.

### C. `TableColumnManager.criar(opcoes)`
* **Configuração:** `{ id: 'alunos', toolbarVinculada: toolbarInstancia, colunas: [{ id, label, fixa?, visivel?, render: (item) => html }], onChange }`.
* **Métodos principais:** `obterColunasVisiveis()` (retorna array de objetos coluna ativos).

### D. `ContextMenuManager.registrar(opcoes)`
* **Configuração:** `{ id, target, seletorItem?, obterContexto?, onBeforeOpen?, titulo, itens: (ctx) => [...] }`.
* **Suporte:** Divisores (`'|'`), atalhos visuais (`atalho: '2× Clique'`), RBAC (`perfis: perfisPagina`) e estados (`desabilitado`, `variante: 'danger' | 'success'`).

### E. `ModalManager` & `DrawerManager`
* **`ModalManager.abrir({ id, arquivo, titulo, subtitulo, dados, onOpen, onSubmit })`** e **`ModalManager.confirmar({ titulo, mensagem, textoConfirmar, perigo })`**.
* **`DrawerManager.abrir({ id, arquivo, titulo, tamanho, dados, onOpen })`**.

---

## 3. Novos Utilitários de Saída, UX e Segurança Implementados

### 1. `NexusExportUtils` (`ExportUtils.js`)
* **`NexusExportUtils.baixarCSV({ registros, colunas, extratorTexto, nomeArquivo })`:** Gera CSV com BOM UTF-8 (`\uFEFF`) e separador `;` para Excel PT-BR, respeitando apenas as colunas ativas.
* **`NexusExportUtils.abrirImpressao({ url, storageKey, payload })`:** Executa `fetch(url, { method: 'HEAD' })` para validar se o template existe antes de gravar no `sessionStorage` e abrir nova aba.
  * *Nota:* Exige objeto com chaves nomeadas `{ url, storageKey, payload }`.

### 2. `NetworkStatusManager.js` (v1.1)
* Monitora `navigator.onLine` + eventos `online`/`offline` (com `pingUrl: null` por padrão e suporte opcional `mode: 'no-cors'` para evitar falsos alertas em `file://` ou 404).
* Exibe banner fixo no topo (`.nexus-net-banner`) e bloqueia botões de envio (`[data-network-guard]`, `.erp-modal button[type="submit"]`).
* Método de guarda: `NetworkStatusManager.validarAntesDeEnviar()` antes de chamadas `erpApiPost`.

### 3. `EmptyStateManager.js` (v1.0)
* **`EmptyStateManager.renderTabela({ tbody, colspan, temFiltrosAtivos, onLimparFiltros, onAtualizar })`**:
  * Quando `temFiltrosAtivos === true`, exibe botão **"Limpar filtros aplicados"** dentro da própria tabela.
  * Quando `temFiltrosAtivos === false`, exibe orientação inicial e botão **"Carregar registros"**.

### 4. `TableRowHighlight.js` (v1.0)
* **`TableRowHighlight.destacarPorIndice(tbody, indice, { duracao: 3000 })`** e **`destacarPorBusca(tbody, termoOuId)`**.
* Aplica pulso suave em azul (`@keyframes nexusRowPulse`) por 3 segundos e rola suavemente até a linha recém-criada ou editada.

### 5. `IdleSessionManager.js` (v1.0)
* Bloqueia a tela após inatividade (`tempoInatividadeMs: 15 * 60 * 1000`) com aviso nos últimos `60s`.
* Persiste flag `erp_sessao_bloqueada_inatividade` no `sessionStorage` para impedir burla via `F5`.
* Aceita `onValidarDesbloqueio(senha, usuario)` e `onEncerrarSessao()`.

---

## 4. Estado Atual das Telas & Correções Realizadas

### A. Tela de Alunos (`alunosPage.js`)
* **Carregamento Sob Demanda:** Inicia limpa sem buscar toda a base automaticamente; restaura estado de paginação/filtros via `sessionStorage` (`erp_alunos_estado_lista`).
* **Cache de Opções de Filtro:** `erp_sistema_config_filtros_alunos` é limpo automaticamente no evento `reload` (`F5`).
* **Correções Aplicadas:**
  1. Links de WhatsApp corrigidos (`https://wa.me{foneLimpo}`) no menu de contexto, drawer de resumo e ficha individual.
  2. `EmptyStateManager` posicionado corretamente no bloco `if (!alunosPagina.length)` de `renderizarTabela()`.
  3. `TableRowHighlight.destacarPorIndice('#aluno-tbody', indiceDestaque)` integrado após salvar edição/criação.

### B. Tela de Ocorrências (`ocorrenciasPage.js`)
* **Recursos Preservados:** Busca de alunos com seleção múltipla em chips (`Principal` vs `Envolvido`), trava de remoção do aluno principal quando originado da Ficha Individual (`erp_ocorrencia_origem_ficha`), impressão individual do Termo de Ocorrência (`../pages/imprimir-ocorrencia.html`) e ações CRUD (`criar_ocorrencia`, `editar_ocorrencia`, `excluir_ocorrencia`).
* **Em Migração:** Refatorar `ocorrenciasPage.js` para usar `ToolbarManager.criar('#toolbar-ocorrencias')`, `FilterBarManager.criar('#filtros-ocorrencias')`, `TableColumnManager.criar({ id: 'ocorrencias' })`, `EmptyStateManager` e `NexusExportUtils.abrirImpressao({ url: '../pages/relatorios/imprimir-lista-ocorrencias.html', storageKey: 'erp_print_ocorrencias', payload })`.

---

## 5. Próximos Passos Sugeridos para a Nova Conversa

1. **Concluir `ocorrenciasPage.js` + `imprimir-lista-ocorrencias.html`:** Finalizar a migração modular da tela de Ocorrências (combinando Toolbar, FilterBar, Colunas, EmptyState e TableRowHighlight) e criar o template A4 de listagem completa.
2. **Replicar nas demais telas:** Aplicar o mesmo padrão modular nas telas de **Frequências** e **Atendimentos**.
3. **Segurança & Auditoria:** Implementar `DirtyFormGuard.js` (proteção contra fechar modais com alterações não salvas) e `AuditLogService.gs` (alimentando a tela de **Logs de Acesso**).
