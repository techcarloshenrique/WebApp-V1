# Contexto de Arquitetura e Implementação — Nexus ERP

Este documento resume os componentes modulares, padrões de UI/UX, regras de backend e estruturas de cache implementados no **Nexus ERP** (sistema de gestão escolar em HTML/CSS/JS puro + Google Apps Script).

---

## 1. Ecossistema de Gerenciadores Modulares (Frontend)

Todos os gerenciadores seguem o padrão IIFE acoplado ao escopo global (`window.<NomeManager>`), utilizam variáveis CSS nativas do tema claro/escuro (`--erp-surface`, `--erp-text`, `--erp-border`, `--erp-primary`, `--erp-control-bg`, `--erp-control-hover`, `--erp-muted`) e ícones SVG inline.

### A. `ToolbarManager.js`
* **Layout e Densidade:** Suporta `modo: 'bloco'`, seletor de densidade (`sm`, `md`, `lg` salvo em `localStorage` na chave `erp_toolbar_size`) e botões compactos (`somenteIcone: true`).
* **Integração com Filtros:** O botão `[data-action="filtrar"]` recebe automaticamente um badge numérico (`.nexus-tb__badge`) exibindo a contagem de filtros ativos (flutuante no canto superior direito quando `somenteIcone: true` ou no mobile).
* **Controle de Permissões (RBAC):** Valida `perfis: [...]` comparando com `window.USUARIO_ATUAL?.nivelAcesso || window.USUARIO_ATUAL?.perfil`.

### B. `FilterBarManager.js` (v1.4)
* **Animação de Gaveta:** Desliza de trás da toolbar (`z-index: 10` sob `.nexus-toolbar` com `z-index: 20`) usando `max-height` e `translateY`.
* **Persistência Automática (`localStorage`):** Salva os filtros na chave `erp_fb_saved_<id>` (`persistir: true` por padrão). Ao limpar (`limpar()`), remove a chave do `localStorage` sem regravar e dispara `onClear`.
* **Comportamento de Abertura:** Respeita `abertoInicial: false` mesmo quando existem filtros salvos ativos (o usuário visualiza que há filtros ativos pelo badge na toolbar).
* **Skeleton de Carregamento:** Possui o método `setCarregando(true/false)`, exibindo uma barra shimmer única de `100%` de largura (`.nexus-fb__skeleton`) enquanto opções dinâmicas são buscadas no servidor.

### C. `TableColumnManager.js` (v1.0)
* **Personalização de Colunas:** Injeta um botão com menu suspenso de checkboxes na toolbar para o usuário escolher quais colunas exibir na tabela e na impressão.
* **Colunas Fixas:** Suporta `fixa: true` para impedir que colunas essenciais (ex: Matrícula, Nome) sejam ocultadas.
* **Persistência:** Salva as preferências em `localStorage` na chave `erp_table_cols_<id>` e oferece botão "Restaurar padrão".

### D. `ContextMenuManager.js` (v1.0)
* **Menu de Contexto (Botão Direito):** Suporta registro em linhas de tabela (`seletorItem: 'tr[data-idx]'`) e em áreas gerais da página, com posicionamento inteligente nas bordas da viewport.
* **Permissões e Divisores:** Filtra itens por `perfis: [...]` usando a mesma lógica RBAC da toolbar e remove automaticamente separadores (`'|'`) órfãos.

### E. `ModalManager.js`
* **Diálogos Nativos Estilizados:** Métodos assíncronos `alerta()`, `confirmar()` e `prompt()` com variantes (`padrao`, `info`, `sucesso`, `aviso`, `perigo`), ícones SVG, animação elástica (`cubic-bezier`), tremor (`shake`) na validação e `Ctrl + Enter` para envio.
* **Modais Externos:** Método `abrir({ id, arquivo, titulo, subtitulo, tamanho, dados, onOpen, onSubmit })` com cache de HTML, preenchimento automático de formulários via `name` e fechamento via `Esc`.

### F. `KeyboardShortcutsManager.js`
* **Cabeçalho Dividido (`erp-card-header`):** Layout em Grid (`1fr 2fr`) com título/descrição à esquerda e barra de atalhos à direita.
* **Limite de Exibição:** Exibe no máximo **3 atalhos** na barra (`slice(0, 3)`) seguidos pelo botão que abre o modal completo de atalhos (`Shift + ?`).

### G. `NexusExportUtils.js` (v1.0)
* **Exportação CSV (`baixarCSV`):** Gera arquivos CSV com BOM UTF-8 (`\uFEFF`) compatíveis com Excel PT-BR, respeitando apenas as colunas ativas e usando `exportValue` ou `extratorTexto`.
* **Impressão Segura (`abrirImpressao`):** Verifica previamente se o arquivo HTML de impressão existe via `fetch(url, { method: 'HEAD' })`. Se retornar erro (`404`), exibe alerta no `ModalManager` em vez de abrir uma aba quebrada; se existir, grava o payload no `sessionStorage` e abre em nova aba.

---

## 2. Regras Implementadas na Tela de Alunos (`alunosPage.js`)

1. **Carregamento Sob Demanda:** A tela inicia limpa (sem buscar todos os alunos automaticamente ao abrir), exibindo orientação para buscar, filtrar ou clicar em **Atualizar**.
2. **Persistência de Sessão (`sessionStorage`):**
   * `erp_alunos_estado_lista`: Mantém a página atual da paginação, tamanho da página, termo de busca e registros ao dar `F5` ou voltar da Ficha Individual.
   * `erp_sistema_config_filtros_alunos`: Cache das opções de Série, Turma e Turno; é limpo automaticamente no evento de reload (`performance.getEntriesByType('navigation')[0].type === 'reload'`).
   * Ao clicar em **Limpar filtros** (`onClear`), limpa os campos e o storage dos filtros, mas mantém a tabela atual intacta até o usuário clicar em **Atualizar**.
3. **Ordenação Clicável (`<th>`):** Clique nos cabeçalhos ordena os dados (`asc` ▲ -> `desc` ▼ -> original ⇅) usando `localeCompare('pt-BR', { numeric: true })`.
4. **Formatação de Contatos:** Múltiplos telefones separados por vírgula são formatados com máscara `(XX) XXXXX-XXXX`, exibindo o principal na primeira linha e os secundários em fonte menor logo abaixo.
5. **Skeleton Dinâmico:** O `TableSkeleton` adapta a quantidade e largura das colunas conforme a seleção ativa no `TableColumnManager`.

---

## 3. Impressão Institucional (`pages/imprimir-alunos.html`)

* **Identidade Visual:** Cabeçalho institucional da escola (com leitura opcional de `sistema_config`), grade de parâmetros/filtros aplicados, contador total no título e no rodapé da tabela.
* **Paginação A4 Limpa:** Utiliza `table.print-layout` com `<tfoot>` espaçador (`.footer-space`) para impedir que a tabela sobreponha o rodapé eletrônico fixo (`.doc-footer` com código de controle).
* **Assinaturas:** Bloco `.signatures` (Secretaria Escolar / Coordenação Pedagógica) posicionado no fluxo normal para aparecer **apenas no final da última página**.
* **Sincronia Total:** Recebe todos os registros filtrados do servidor via parâmetro `todos: true`, aplica a ordenação ativa e renderiza apenas as colunas marcadas no `TableColumnManager`.

---

## 4. Backend (Google Apps Script — `AlunosService` & `doGet`)

* **`doGet(e)` (`recurso === 'alunos'`):** Repassa `pagina`, `itensPorPagina`, `busca`, `serie`, `turma`, `turno`, `status` e `todos`.
* **`AlunosService.listar(params)`:** Normaliza strings (remove acentos e espaços) para filtrar `busca`, `serie`, `turma`, `turno` e `status`. Quando `todos === 'true'`, retorna a lista filtrada completa sem fatiamento de paginação.

---

## 5. Próximos Passos Sugeridos

* Replicar essa mesma arquitetura modular nas próximas telas do sistema (**Ocorrências**, **Frequência** e **Atendimentos**), utilizando `ToolbarManager`, `FilterBarManager`, `TableColumnManager`, `ContextMenuManager` e `NexusExportUtils`.
* Corrigir links residuais de WhatsApp sem barra (`https://wa.me{fone}` -> `https://wa.me{fone}`) em `abrirDrawerResumo` e `abrirWhatsAppFicha`.
