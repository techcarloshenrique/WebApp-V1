# Contexto do Projeto: Nexus ERP (v4.0)

## 1. Visão Geral & Arquitetura
* **Sistema:** Nexus ERP (Gestão Escolar / Institucional).
* **Frontend:** HTML5, CSS3, Vanilla JS modular com gerenciadores estáticos globais (`window.<Manager>`).
* **Backend:** Google Apps Script (GAS) utilizando Google Sheets como banco de dados, seguindo o padrão de resposta `{ success: true|false, data, message, error }`.
* **Princípio de Resposta:** Blocos de código divididos em no máximo **200 linhas** para facilitar a cópia.

---

## 2. Módulos & Utilitários Globais Implementados

### Core & UI Managers
* **`ToolbarManager.js` (v1.2):** Barra de ferramentas contextual com debounce na busca, atalhos (`Alt+N`, `Ctrl+S`, `Alt+F`), controle de permissões por perfil (`perfis`), densidade persistente (`sm`, `md`, `lg`), dropdowns (suporta `opcoes` e `itens` com `sublabel`) e injeção/remoção dinâmica de botões em tempo de execução via `adicionarOuAtualizarAcao(defAcao, { antesDe })` e `removerAcao(actionId)`.
* **`FilterBarManager.js`:** Barra de filtros recolhível vinculada à toolbar.
* **`TableColumnManager.js`:** Gerenciador de visibilidade de colunas persistente em `localStorage`.
* **`ModalManager.js`:** Carregamento assíncrono de modais externos (`modals/*.html`), preenchimento/extração automática de formulários, diálogos (`alerta`, `confirmar`) e ocultação imediata do `LoadingOverlay` em caso de erro de rede/404.
* **`TableSkeleton.js` / `EmptyStateManager.js` / `TableRowHighlight.js`:** Estados de carregamento animado, estados vazios contextuais e destaque visual de linhas recém-salvas/editadas.
* **`DirtyFormGuard.js` / `NetworkStatusManager.js` / `NexusSecurityUtils.js`:** Proteção contra perda de dados não salvos, validação de conectividade antes de `POST` e sanitização (`escapeHTML`).

### Sistema Dinâmico de Impressões (`PrintManager` + Aba Administrativa)
* **`js/PrintManager.js` (v1.1):**
  * Lê os modelos ativos da aba `Config_Impressoes` no Google Sheets com cache em `sessionStorage` (`erp_cache_config_impressoes_v1`, TTL 10 min, invalidado automaticamente no `F5`, salvar, excluir e atualizar).
  * **`PrintManager.vincularToolbar({ tela, toolbar, obterPayload, antesDe, fallbacks })`:**
    * *0 modelos ativos:* remove/oculta o botão de impressão da toolbar.
    * *1 modelo ativo:* cria botão único direto.
    * *2+ modelos ativos:* cria botão dropdown **Imprimir ▾** exibindo rótulo e formato (`A4 • Retrato`, `A5 • Paisagem`, etc.).
  * Injeta `configPagina: { tipo_papel, orientacao }` e `_metaImpressao` no payload salvo em `sessionStorage`/`localStorage` (com fallback de `storage_key` por tela) e registra auditoria assíncrona (`registrar_log_impressao`).
  * **`PrintManager.aplicarConfiguracaoPagina(configPagina)`:** Injeta `@page { size: A4|A5|letter portrait|landscape !important; }` e ajusta o container de pré-visualização na tela.
* **Backend (`ImpressaoService.gs` + `Code.gs`):**
  * Abas na planilha: `Config_Impressoes` (`id, chave, rotulo, arquivo, tela, storage_key, tipo_papel, orientacao, ordem, exige_selecao, ativo, atualizado_em, atualizado_por`) e `Logs_Impressao`.
  * Rotas: `doGet` (`recurso === 'config_impressoes'`) e `doPost` (`salvar_config_impressao`, `excluir_config_impressao`, `registrar_log_impressao`).
* **Aba Administrativa em Configurações (`#configuracoes?tab=impressoes`):**
  * **`pages/sistema-config.html` + `js/sistemaConfigPage.js`:** Navegação por abas com persistência em `localStorage` + query `?tab=` no hash da URL (mantém a aba no `F5`) e loading animado (spinner + skeleton).
  * **`pages/sys-impressoes.html` + `modals/modal-sys-impressao.html` + `js/ConfigImpressoesTab.js`:** CRUD completo de modelos de impressão usando `TableSkeleton`, seleção de linha por clique (habilitando Editar/Excluir na toolbar) e duplo clique para edição.

---

## 3. Telas & Relatórios Já Integrados
1. **Alunos (`pages/alunos.html` + `js/alunosPage.js`):**
   * Migrado para arquitetura modular, integrado ao `PrintManager.vincularToolbar({ tela: 'alunos', ... })`.
   * Template **`pages/relatorios/imprimir-lista-alunos.html`** atualizado com `aplicarOrientacaoDoPayload(payload)` respeitando `tipo_papel` e `orientacao`.
2. **Ocorrências (`pages/ocorrencias.html` + `js/ocorrenciasPage.js`):**
   * Migrado para arquitetura modular (pendente apenas vincular o `PrintManager` e finalizar o template de impressão).
3. **Configurações do Sistema (`pages/sistema-config.html` + `js/sistemaConfigPage.js`):**
   * Abas: Processos, Relatórios, Lixeira, Auditoria & Logs e **Impressões**.

---

## 4. Próximos Passos Mapeados
1. **Criar `pages/relatorios/imprimir-lista-ocorrencias.html`** (lendo `'erp_impressao_ocorrencias_payload'` no formato institucional com suporte dinâmico a `A4`/`A5` e `retrato`/`paisagem`) e conectar `PrintManager.vincularToolbar({ tela: 'ocorrencias', ... })` no `ocorrenciasPage.js`.
2. **Migrar `pages/frequencia.html` + `js/frequenciaPage.js`** para a arquitetura modular (`ToolbarManager`, `FilterBarManager`, `TableColumnManager`, `PrintManager`) e conectar aos alertas de Busca Ativa.
3. **Migrar `pages/atendimentos.html` + `js/atendimentosPage.js`** para o mesmo padrão modular.
