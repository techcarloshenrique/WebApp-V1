# Contexto Completo de Arquitetura e Implementação — Nexus ERP (v3.0)

Este documento consolida toda a arquitetura modular, assinaturas reais de gerenciadores, novos componentes globais de UX/Segurança criados e o estado atual das telas do **Nexus ERP** (HTML5/CSS3/Vanilla JS + Backend Google Apps Script). Use este arquivo como prompt inicial em uma nova conversa para continuar o desenvolvimento sem perda de contexto.

---

## 1. Visão Geral da Arquitetura & Padrões do Projeto

* **Stack:** HTML5, CSS3 (variáveis nativas `--erp-surface`, `--erp-text`, `--erp-border`, `--erp-primary`, `--erp-control-bg`, `--erp-control-hover`, `--erp-muted`), Vanilla JavaScript (padrão IIFE acoplado ao escopo global `window.<NomeManager>`) e Backend em **Google Apps Script** (`erpApiGet`, `erpApiPost`).
* **Módulos de Navegação (`painel.html`):**
  * **Rotina Escolar:** Alunos (`#alunos`), Ficha Individual (`#ficha-aluno`), Frequências (`#frequencia`), Ocorrências (`#ocorrencias`), Atendimentos (`#atendimentos`).
  * **Relatórios e Documentos:** Central de Relatórios, Documentos Emitidos.
  * **Institucional & Adm/Segurança:** Dados da Escola, Usuários, Configurações (`sistema_config`), Logs de Acesso.

---

## 2. Assinaturas Reais dos Gerenciadores de Interface

> **Importante:** Os gerenciadores de UI do projeto utilizam métodos estáticos `.criar()` e `.registrar()` (e **não** `new Manager()`).

### A. `ToolbarManager.criar(seletor, opcoes)`
* **Configuração:** `{ id, modo: 'bloco', seletorDensidade: true, busca: { placeholder, debounce: 400, apenasNoEnter, onSearch }, acoes: [...] }`.
* **Busca com Debounce Automático (400ms):** Dispara `onSearch(termo)` 400ms após parar de digitar; dispara imediatamente no `Enter`, no botão nativo `"X"` (`search`) ou no clique na lupa (`svg`), bloqueando chamadas duplicadas via `ultimoTermo`.
* **Controle de Botões:** `toolbarInstancia.setEstadoBotao(actionId, { desabilitado, visivel })`.

### B. `FilterBarManager.criar(seletor, opcoes)`
* **Configuração:** `{ modo: 'bloco', recolhivel: true, abertoInicial: false, toolbarVinculada: toolbarInstancia, aplicarManual: true, campos: [...], onChange, onClear }`.
* **Métodos:** `alternarVisibilidade()`, `obterValores()`, `definirValor(campoId, val, dispararChange)`, `atualizarOpcoes(campoId, lista)`, `limpar(dispararChange)`, `setCarregando(bool)`.
* **Estilização em Linha Única:** Selects da `.nexus-filterbar` ajustados com `min-width: 135px; max-width: 175px;` para manter campos e botões na mesma linha.

### C. `TableColumnManager.criar(opcoes)`
* **Configuração:** `{ id, toolbarVinculada: toolbarInstancia, colunas: [{ id, label, fixa?, visivel?, render: (item) => html }], onChange }`.
* **Métodos:** `obterColunasVisiveis()`.

### D. `ContextMenuManager.registrar(opcoes)`
* **Configuração:** `{ id, target, seletorItem?, obterContexto?, onBeforeOpen?, titulo, itens: (ctx) => [...] }`.

---

## 3. Componentes Globais de UX, Saída e Segurança Implementados

1. **`NexusExportUtils` (`ExportUtils.js`):**
   * `NexusExportUtils.baixarCSV({ registros, colunas, extratorTexto, nomeArquivo })`: Exporta CSV UTF-8 (`\uFEFF`) com separador `;` respeitando colunas visíveis.
   * `NexusExportUtils.abrirImpressao({ url, storageKey, payload })`: Valida existência do HTML via `HEAD` e grava payload antes de abrir nova aba.
2. **`NexusSecurityUtils.js` (v1.0):**
   * Centraliza `escapeHTML(str)`, `sanitizarCelulaCSV(valor)` (proteção contra *CSV Injection* neutralizando `=`, `+`, `-`, `@` no início das células), `limparTextoEntrada`, `validarEmail`, `validarCPF`, `normalizarTelefone` e `validarUrlSegura`.
3. **`NetworkStatusManager.js` (v1.1):**
   * Monitora conectividade (`online`/`offline`), exibe banner no topo e fornece `NetworkStatusManager.validarAntesDeEnviar()` antes de chamadas `erpApiPost`.
4. **`EmptyStateManager.js` (v1.0):**
   * `EmptyStateManager.renderTabela({ tbody, colspan, temFiltrosAtivos, onLimparFiltros, onAtualizar })` — exibe botão acionável **"Limpar filtros aplicados"** quando há filtro ativo.
5. **`TableRowHighlight.js` (v1.0):**
   * `TableRowHighlight.destacarPorIndice(tbody, indice, { duracao: 3000 })` — destaca suavemente em azul a linha recém-criada ou editada.
6. **`IdleSessionManager.js` (v1.0):**
   * Bloqueio de tela por inatividade (15 min padrão + aviso nos últimos 60s), persistido em `sessionStorage` (`erp_sessao_bloqueada_inatividade`) para evitar burla via `F5`. Aceita `onValidarDesbloqueio(senhaOuPin, usuario)` e `onEncerrarSessao()`.
7. **`DirtyFormGuard.js` (v1.3):**
   * Intercepta `Escape`, botões Cancelar/Fechar e cliques fora do cartão do modal (`pointerdown`/`mousedown`/`click`) perguntando antes de descartar alterações não salvas. Expõe `registrarEstadoLimpo(modal)` e `marcarComoAlterado(modal)`.
8. **`NotificationBellManager.js` (v1.0) + `AlertasService.gs`:**
   * Sino com contador no topo do `painel.html` que consulta `?recurso=alertas_operacionais` e exibe pendências do dia (ocorrências graves abertas, alertas de Busca Ativa e turmas sem chamada hoje), redirecionando com pré-filtros (`erp_alerta_filtro_destino`).

---

## 4. Estado Atual das Telas

### A. Tela de Alunos (`alunos.html` + `alunosPage.js`) — Concluída
* **Carregamento Sob Demanda:** Inicia limpa; restaura estado via `erp_alunos_estado_lista`.
* **Impressão:** Grava na chave exata `'erp_impressao_alunos_payload'` (`sessionStorage` + `localStorage`) enviando `{ alunos, busca, filtros, colunas }` para `pages/relatorios/imprimir-lista-alunos.html`.
* **Links WhatsApp:** Corrigidos para `https://wa.me{foneLimpo}`.

### B. Tela de Ocorrências (`ocorrencias.html` + `ocorrenciasPage.js`) — Concluída (Falta apenas o HTML de impressão da listagem)
* **Layout:** Alinhado ao `alunos.html` com `<div id="atalhos-pagina"></div>`, `<div id="toolbar-ocorrencias"></div>` e `<div id="filtros-ocorrencias"></div>`.
* **Funcionalidades:** Busca de alunos com seleção múltipla em chips (`Principal` vs `Envolvido`), `DirtyFormGuard` integrado aos chips e modal, `TableRowHighlight` ao salvar, `EmptyStateManager`, `ContextMenuManager`, impressão individual do Termo (`../pages/imprimir-ocorrencia.html` via `erp_print_ocorrencia_payload`) e exportação/impressão da listagem (`erp_impressao_ocorrencias_payload`).
* **Ajuste de Largura:** Colunas `aluno_nome` (`max-width: 220px`) e `envolvidos` (`max-width: 180px`) sem `min-width` fixo para que a coluna `Status` não vaze à direita.

---

## 5. Próximos Passos Sugeridos

1. **Criar `pages/relatorios/imprimir-lista-ocorrencias.html`:** Template A4 institucional (espelhado no `imprimir-lista-alunos.html`) lendo `'erp_impressao_ocorrencias_payload'` para finalizar o botão de impressão da listagem de Ocorrências.
2. **Migrar `frequencia.html` + `frequenciaPage.js`:** Aplicar a mesma arquitetura modular (`ToolbarManager` + `FilterBarManager` + `TableColumnManager` + `EmptyStateManager` + `TableRowHighlight`) e conectar ao alerta de Busca Ativa.
3. **Migrar `atendimentos.html` + `atendimentosPage.js`:** Replicar o mesmo padrão visual e funcional.
