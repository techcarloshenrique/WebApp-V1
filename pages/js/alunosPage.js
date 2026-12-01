const AlunosPage = (() => {
  let alunosPagina = [];
  let paginaAtual = 1;
  let itensPorPagina = 10;
  let totalRegistros = 0;
  let totalPaginas = 1;
  let cachePaginas = {};
  let alunoAtualFicha = null;
  let ocorrenciasFichaAtual = [];

  function escapeHTML(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }


  function init() {
    const btnPrev = document.getElementById('aluno-btn-prev');
    const btnNext = document.getElementById('aluno-btn-next');
    const btnLast = document.getElementById('aluno-btn-last');

    if (btnPrev) btnPrev.onclick = () => mudarPagina(paginaAtual - 1);
    if (btnNext) btnNext.onclick = () => mudarPagina(paginaAtual + 1);
    if (btnLast) btnLast.onclick = () => mudarPagina(totalPaginas);

    const estadoSalvoRaw = sessionStorage.getItem('erp_alunos_estado_lista');
    if (estadoSalvoRaw) {
      sessionStorage.removeItem('erp_alunos_estado_lista');
      try {
        const estado = JSON.parse(estadoSalvoRaw);
        paginaAtual = estado.paginaAtual || 1;
        itensPorPagina = estado.itensPorPagina || 10;

        const selectTam = document.getElementById('aluno-itens-pagina');
        const buscaEl = document.getElementById('aluno-filtro-busca');
        const turnoEl = document.getElementById('aluno-filtro-turno');
        const statusEl = document.getElementById('aluno-filtro-status');

        if (selectTam) selectTam.value = String(itensPorPagina);
        if (buscaEl) buscaEl.value = estado.busca || '';
        if (turnoEl) turnoEl.value = estado.turno || '';
        if (statusEl) statusEl.value = estado.status || '';

        if (Array.isArray(estado.listaAtual) && estado.listaAtual.length > 0) {
          alunosPagina = estado.listaAtual;
          totalRegistros = estado.totalRegistros ?? alunosPagina.length;
          totalPaginas = estado.totalPaginas || 1;
          renderizarTabela();
          return;
        }
      } catch (e) {
        // Segue fluxo normal se falhar
      }
    }

    paginaAtual = 1;
    cachePaginas = {};
    const select = document.getElementById('aluno-itens-pagina');
    if (select) itensPorPagina = Number(select.value || 10);

    carregarLista(true);
  }



  async function carregarLista(forcar = false) {
    if (forcar) cachePaginas = {};
    if (!document.getElementById('aluno-tbody')) return;

    if (!forcar && cachePaginas[paginaAtual]) {
      const emCache = cachePaginas[paginaAtual];
      alunosPagina = emCache.data;
      totalRegistros = emCache.total;
      totalPaginas = emCache.totalPaginas;
      renderizarTabela();
      return;
    }

    if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.mostrar('Carregando alunos...');
    if (typeof TableSkeleton !== 'undefined') {
      TableSkeleton.render('aluno-tbody', itensPorPagina, ['short', 'text', 'text', 'short', 'short', 'text', 'badge', 'short']);
    }

    const busca = (document.getElementById('aluno-filtro-busca')?.value || '').trim();
    const turno = (document.getElementById('aluno-filtro-turno')?.value || '').trim();
    const status = (document.getElementById('aluno-filtro-status')?.value || '').trim();

    try {
      const res = await erpApiGet({
        recurso: 'alunos',
        pagina: paginaAtual,
        itensPorPagina,
        busca,
        turno,
        status
      });

      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

      if (!res.success) {
        if (!res.authError && !res.accessDenied) {
          await ModalAlert.erro('Erro ao Listar', res.error || 'Falha ao carregar alunos.');
        }
        return;
      }

      alunosPagina = res.data || [];
      totalRegistros = res.total ?? alunosPagina.length;
      paginaAtual = res.paginaAtual || 1;
      totalPaginas = res.totalPaginas || 1;

      cachePaginas[paginaAtual] = { data: alunosPagina, total: totalRegistros, totalPaginas };
      renderizarTabela();
    } catch (err) {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      await ModalAlert.erro('Erro de Conexão', err.message || 'Não foi possível buscar os alunos.');
    }
  }

  function renderizarTabela() {
    const tbody = document.getElementById('aluno-tbody');
    if (!tbody) return;

        if (!alunosPagina.length) {
      tbody.innerHTML = '<tr><td colspan="8" style="text-align:center; color:var(--erp-muted);">Nenhum aluno encontrado.</td></tr>';
    } else {
      tbody.innerHTML = alunosPagina.map((a, idx) => {
        const badgeClass = String(a.status).toLowerCase() === 'ativo' ? 'ativo' : 'inativo';
        const serieTurma = [a.serie, a.turma].filter(Boolean).join(' - ') || '-';
        const nomeSeguro = String(a.nome || '').replace(/'/g, "\\'");

        return `
          <tr onclick="AlunosPage.irParaFicha(${idx})" style="cursor:pointer;" title="Clique para abrir a ficha completa">
            <td><strong>${escapeHTML(a.matricula)}</strong></td>
            <td>${escapeHTML(a.nome)}</td>
            <td style="min-width: 100px;">${escapeHTML(serieTurma)}</td>
            <td>${escapeHTML(a.turno || '-')}</td>
            <td>${escapeHTML(a.telefone || a.email || '-')}</td>
            <td><span class="erp-badge ${badgeClass}">${escapeHTML(a.status)}</span></td>
            <td style="text-align:right; white-space:nowrap;">
              <button type="button" class="erp-btn sm edit" onclick="event.stopPropagation(); AlunosPage.editar('${escapeHTML(a.id)}')">Editar</button>
              <button type="button" class="erp-btn sm danger" onclick="event.stopPropagation(); AlunosPage.excluir('${escapeHTML(a.id)}', '${nomeSeguro}')">Excluir</button>
            </td>
          </tr>
        `;
      }).join('');
    }


    const inicio = (paginaAtual - 1) * itensPorPagina;
    const de = totalRegistros === 0 ? 0 : inicio + 1;
    const ate = Math.min(inicio + alunosPagina.length, totalRegistros);

    const infoEl = document.getElementById('aluno-paginacao-info');
    if (infoEl) infoEl.textContent = `Exibindo ${de}–${ate} de ${totalRegistros} registros`;

    const pagEl = document.getElementById('aluno-pagina-atual');
    if (pagEl) pagEl.textContent = `Página ${paginaAtual} de ${totalPaginas}`;

    ['aluno-btn-first', 'aluno-btn-prev'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.disabled = paginaAtual <= 1;
    });
    ['aluno-btn-next', 'aluno-btn-last'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.disabled = paginaAtual >= totalPaginas;
    });
  }

  function aplicarFiltros() {
    paginaAtual = 1;
    carregarLista(true);
  }

  function limparFiltros() {
    const buscaEl = document.getElementById('aluno-filtro-busca');
    const turnoEl = document.getElementById('aluno-filtro-turno');
    const statusEl = document.getElementById('aluno-filtro-status');
    if (buscaEl) buscaEl.value = '';
    if (turnoEl) turnoEl.value = '';
    if (statusEl) statusEl.value = '';
    paginaAtual = 1;
    carregarLista(true);
  }

  function alterarTamanhoPagina() {
    itensPorPagina = Number(document.getElementById('aluno-itens-pagina')?.value || 10);
    paginaAtual = 1;
    carregarLista(true);
  }

  function mudarPagina(nova) {
    if (nova < 1 || nova > totalPaginas || nova === paginaAtual) return;
    paginaAtual = nova;
    carregarLista(false);
  }

  function abrirModal(aluno = null) {


    const modal = document.getElementById('modal-aluno');
    if (!modal) return;
    
    document.getElementById('form-aluno').reset();
    document.getElementById('aluno-id').value = aluno?.id || '';
    document.getElementById('aluno-id').dataset.matriculaOriginal = aluno?.matricula || '';
    document.getElementById('modal-aluno-titulo').textContent = aluno ? 'Editar Aluno' : 'Novo Aluno';

    if (aluno) {
      document.getElementById('aluno-nome').value = aluno.nome || '';
      document.getElementById('aluno-matricula').value = aluno.matricula || '';
      document.getElementById('aluno-cpf').value = aluno.cpf || '';
      document.getElementById('aluno-email').value = aluno.email || '';
      document.getElementById('aluno-telefone').value = aluno.telefone || '';
      document.getElementById('aluno-curso').value = aluno.curso || '';
      document.getElementById('aluno-serie').value = aluno.serie || '';
      document.getElementById('aluno-turma').value = aluno.turma || '';
      document.getElementById('aluno-turno').value = aluno.turno || '';
      document.getElementById('aluno-status').value = aluno.status || 'ativo';
    }

    modal.classList.add('show');
  }

  function fecharModal() {
    const modal = document.getElementById('modal-aluno');
    if (!modal) return;

    modal.classList.remove('show');
  }

  function irParaFicha(indice) {
    const aluno = alunosPagina.at(indice);
    if (!aluno) return;

    const rotaAtual = window.location.hash.replace('#', '').split('?').at(0) || 'alunos';

    const estadoLista = {
      origemRota: rotaAtual,
      paginaAtual,
      itensPorPagina,
      totalRegistros,
      totalPaginas,
      listaAtual: alunosPagina,
      busca: document.getElementById('aluno-filtro-busca')?.value || '',
      turno: document.getElementById('aluno-filtro-turno')?.value || '',
      status: document.getElementById('aluno-filtro-status')?.value || ''
    };

    sessionStorage.setItem('erp_alunos_estado_lista', JSON.stringify(estadoLista));
    sessionStorage.setItem('erp_ficha_aluno_dados', JSON.stringify(aluno));
    sessionStorage.setItem('erp_ficha_aluno_id', String(aluno.id || aluno.matricula || ''));
    sessionStorage.setItem('erp_ficha_origem_rota', rotaAtual);

    window.location.hash = `#ficha-aluno?mat=${encodeURIComponent(aluno.matricula || '')}`;
  }







  function fecharFicha() {
    alunoAtualFicha = null;
    const fichaView = document.getElementById('aluno-ficha-view');
    const listaView = document.getElementById('aluno-lista-view') || document.querySelector('#app-content > .erp-card');

    if (fichaView) fichaView.style.display = 'none';
    if (listaView) listaView.style.display = 'block';
  }

  function abrirWhatsAppFicha() {
    if (!alunoAtualFicha?.telefone) return;
    let fone = String(alunoAtualFicha.telefone).replace(/\D/g, '');
    if (fone.length === 10 || fone.length === 11) fone = '55' + fone;
    window.open(`https://wa.me{fone}`, '_blank');
  }

  function imprimirFicha() {
    if (!alunoAtualFicha) return;
    window.print();
  }



  function editar(id) {
    const aluno = alunosPagina.find(a => String(a.id) === String(id));
    if (aluno) abrirModal(aluno);
  }

    async function salvar(event) {
    event.preventDefault();

    const inputId = document.getElementById('aluno-id');
    const id = inputId ? inputId.value : '';
    const matriculaOriginal = inputId ? (inputId.dataset.matriculaOriginal || '') : '';

    const payload = {
      acao: (id || matriculaOriginal) ? 'editar_aluno' : 'criar_aluno',
      id,
      matricula_original: matriculaOriginal,
      nome: document.getElementById('aluno-nome').value,
      matricula: document.getElementById('aluno-matricula').value,
      cpf: document.getElementById('aluno-cpf').value,
      email: document.getElementById('aluno-email').value,
      telefone: document.getElementById('aluno-telefone').value,
      curso: document.getElementById('aluno-curso').value,
      serie: document.getElementById('aluno-serie').value,
      turma: document.getElementById('aluno-turma').value,
      turno: document.getElementById('aluno-turno').value,
      status: document.getElementById('aluno-status').value
    };

    LoadingOverlay.mostrar('Salvando aluno...');
    try {
      const res = await erpApiPost(payload);
      LoadingOverlay.ocultar();

      if (!res.success) {
        await ModalAlert.erro('Erro ao Salvar', res.error || 'Não foi possível salvar o aluno.');
        return;
      }

            fecharModal();

      if (document.getElementById('ficha-aluno-container')) {
        if (typeof FichaAlunoPage !== 'undefined' && typeof FichaAlunoPage.atualizarDadosNaTela === 'function') {
          FichaAlunoPage.atualizarDadosNaTela(payload);
        }
        // Invalida o cache da lista para que, quando você clicar em "Voltar", a tabela também reflita a edição
        sessionStorage.removeItem('erp_alunos_estado_lista');
      }

      if (typeof Toast !== 'undefined') Toast.sucesso('Sucesso', res.message || 'Dados atualizados!');
      //else await ModalAlert.sucesso('Sucesso', res.message);

      await carregarLista(true);

      //await ModalAlert.sucesso('Sucesso', res.message);

    } catch (err) {
      LoadingOverlay.ocultar();
      await ModalAlert.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
    }
  }

  async function excluir(id, nome) {
    const ok = await ModalAlert.confirmar(
      'Excluir Aluno',
      `Deseja realmente excluir o aluno "${nome}"?`,
      'Sim, excluir',
      'Cancelar'
    );
    if (!ok) return;

    LoadingOverlay.mostrar('Excluindo aluno...');
    try {
      const res = await erpApiPost({ acao: 'excluir_aluno', id });
      LoadingOverlay.ocultar();

      if (!res.success) {
        await ModalAlert.erro('Erro ao Excluir', res.error || 'Não foi possível excluir.');
        return;
      }

      await ModalAlert.sucesso('Excluído', res.message);
      carregarLista(true);
    } catch (err) {
      LoadingOverlay.ocultar();
      await ModalAlert.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
    }
  }

  return {
    init,
    carregarLista,
    aplicarFiltros,
    limparFiltros,
    alterarTamanhoPagina,
    mudarPagina,
    abrirModal,
    fecharModal,
    irParaFicha, fecharFicha, abrirWhatsAppFicha, imprimirFicha,
    editar,
    salvar,
    excluir
  };
})();
