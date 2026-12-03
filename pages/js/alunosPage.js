window.AlunosPage = window.AlunosPage || (() => {
  let alunosPagina = [];
  let paginaAtual = 1;
  let itensPorPagina = 10;
  let totalRegistros = 0;
  let totalPaginas = 1;
  let cachePaginas = {};
  let alunoAtualFicha = null;
  let carregamentoInicialFeito = false;

  function escapeHTML(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function init() {
    carregamentoInicialFeito = false;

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

  async function carregarLista(forcar = false, isManual = false) {
    if (forcar) cachePaginas = {};
    const tbody = document.getElementById('aluno-tbody');
    if (!tbody) return;

    if (!forcar && cachePaginas[paginaAtual]) {
      const emCache = cachePaginas[paginaAtual];
      alunosPagina = emCache.data;
      totalRegistros = emCache.total;
      totalPaginas = emCache.totalPaginas;
      renderizarTabela();
      return;
    }

    const isPrimeiroAcesso = !carregamentoInicialFeito;

    if (isPrimeiroAcesso && typeof LoadingOverlay !== 'undefined') {
      LoadingOverlay.mostrar('Carregando estudantes...');
    }

    if (isManual && typeof ButtonManager !== 'undefined') {
      ButtonManager.loading('btn-aluno-atualizar', 'Atualizando...');
    }

    if (typeof TableSkeleton !== 'undefined') {
      TableSkeleton.render('aluno-tbody', itensPorPagina || 10, ['short', 'text', 'short', 'short', 'short', 'badge', 'actions']);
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

      if (!res || !res.success) {
        if (!res?.authError && !res?.accessDenied && typeof Toast !== 'undefined') {
          Toast.erro('Erro ao Listar', res?.error || 'Falha ao carregar alunos.');
        }
        tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; color:#ef4444; padding:20px;">Erro ao carregar lista de estudantes.</td></tr>';
        if (isManual && typeof ButtonManager !== 'undefined') {
          ButtonManager.feedback('btn-aluno-atualizar', { tipo: 'error', texto: 'Falhou', duracao: 1600 });
        }
        return;
      }

      alunosPagina = Array.isArray(res.data) ? res.data : [];
      totalRegistros = res.total ?? alunosPagina.length;
      paginaAtual = res.paginaAtual || paginaAtual;
      totalPaginas = res.totalPaginas || Math.max(1, Math.ceil(totalRegistros / itensPorPagina));

      cachePaginas[paginaAtual] = {
        data: alunosPagina,
        total: totalRegistros,
        totalPaginas
      };

      renderizarTabela();

      if (isManual && typeof ButtonManager !== 'undefined') {
        ButtonManager.feedback('btn-aluno-atualizar', { tipo: 'success', texto: 'Atualizado!', duracao: 1200 });
      } else if (typeof ButtonManager !== 'undefined') {
        ButtonManager.reset('btn-aluno-atualizar');
      }
    } catch (err) {
      if (typeof Toast !== 'undefined') {
        Toast.erro('Erro de Conexão', 'Não foi possível buscar os estudantes.');
      }
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; color:#ef4444; padding:20px;">Falha de conexão com o servidor.</td></tr>';
      if (isManual && typeof ButtonManager !== 'undefined') {
        ButtonManager.feedback('btn-aluno-atualizar', { tipo: 'error', texto: 'Falhou', duracao: 1600 });
      }
    } finally {
      if (isPrimeiroAcesso) {
        carregamentoInicialFeito = true;
        if (typeof LoadingOverlay !== 'undefined') {
          LoadingOverlay.ocultar();
        }
      }
    }
  }
  function renderizarTabela() {
    const tbody = document.getElementById('aluno-tbody');
    if (!tbody) return;

    if (!alunosPagina.length) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; color:var(--erp-muted); padding:20px;">Nenhum aluno encontrado.</td></tr>';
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
              <button type="button" class="erp-btn sm edit" onclick="event.stopPropagation(); AlunosPage.editar(${idx})">Editar</button>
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

    ['aluno-btn-first', 'aluno-btn-prev'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.disabled = paginaAtual <= 1;
    });
    ['aluno-btn-next', 'aluno-btn-last'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.disabled = paginaAtual >= totalPaginas;
    });
  }

  function aplicarFiltros() {
    paginaAtual = 1;
    carregarLista(true);
  }

  function limparFiltros() {
    ['aluno-filtro-busca', 'aluno-filtro-turno', 'aluno-filtro-status'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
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
  async function abrirModal(aluno = null) {
    const turnoBruto = String(aluno?.turno || '').trim().toLowerCase();
    const mapaTurnos = { manhã: 'Manhã', manha: 'Manhã', tarde: 'Tarde', noite: 'Noite', integral: 'Integral' };

    const dadosPreparados = aluno
      ? {
          ...aluno,
          turno: mapaTurnos[turnoBruto] || aluno.turno || '',
          status: String(aluno.status || 'ativo').toLowerCase()
        }
      : { status: 'ativo' };

    await ModalManager.abrir({
      id: 'modal-aluno',
      arquivo: '../pages/modals/modal-cadastro-aluno.html',
      titulo: aluno ? `Editar Aluno: ${aluno.nome}` : 'Novo Aluno',
      subtitulo: aluno ? `Matrícula ${aluno.matricula || '-'}` : 'Preencha os dados cadastrais, de contato e vínculo escolar do estudante',
      dados: dadosPreparados,

      onOpen: (modalEl) => {
        const inputId = modalEl.querySelector('#aluno-id');
        if (inputId) {
          inputId.value = aluno?.id || '';
          inputId.dataset.matriculaOriginal = aluno?.matricula_original || aluno?.matricula || '';
        }
      },

      onSubmit: async (dadosForm) => {
        await executarSalvamento(dadosForm);
      }
    });
  }

  function fecharModal() {
    ModalManager.fechar('modal-aluno');
    const inputId = document.getElementById('aluno-id');
    if (inputId) {
      inputId.value = '';
      delete inputId.dataset.matriculaOriginal;
    }
  }

  async function editar(indice) {
    const aluno = alunosPagina.at(Number(indice));
    if (!aluno) {
      if (typeof Toast !== 'undefined') Toast.aviso('Aviso', 'Estudante não localizado na página atual.');
      return;
    }
    await abrirModal(aluno);
  }

  async function executarSalvamento(dadosForm = null) {
    const inputId = document.getElementById('aluno-id');
    const id = dadosForm?.id ?? (inputId ? inputId.value : '');
    const matriculaOriginal = inputId ? (inputId.dataset.matriculaOriginal || '') : '';
    const isEdicao = Boolean(id || matriculaOriginal);

    const payload = {
      acao: isEdicao ? 'editar_aluno' : 'criar_aluno',
      id,
      matricula_original: matriculaOriginal,
      nome: (dadosForm?.nome ?? document.getElementById('aluno-nome')?.value ?? '').trim(),
      matricula: (dadosForm?.matricula ?? document.getElementById('aluno-matricula')?.value ?? '').trim(),
      cpf: (dadosForm?.cpf ?? document.getElementById('aluno-cpf')?.value ?? '').trim(),
      email: (dadosForm?.email ?? document.getElementById('aluno-email')?.value ?? '').trim(),
      telefone: (dadosForm?.telefone ?? document.getElementById('aluno-telefone')?.value ?? '').trim(),
      whatsapp: (dadosForm?.whatsapp ?? document.getElementById('aluno-whatsapp')?.value ?? '').trim(),
      curso: (dadosForm?.curso ?? document.getElementById('aluno-curso')?.value ?? '').trim(),
      serie: dadosForm?.serie ?? document.getElementById('aluno-serie')?.value ?? '',
      turma: dadosForm?.turma ?? document.getElementById('aluno-turma')?.value ?? '',
      turno: dadosForm?.turno ?? document.getElementById('aluno-turno')?.value ?? '',
      status: dadosForm?.status ?? document.getElementById('aluno-status')?.value ?? 'ativo'
    };

    fecharModal();
    aplicarSkeletonAluno(isEdicao, id, matriculaOriginal);

    if (typeof LoadingOverlay !== 'undefined') {
      LoadingOverlay.mostrar(isEdicao ? 'Atualizando dados do aluno...' : 'Cadastrando aluno...');
    }

    try {
      const res = await erpApiPost(payload);
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

      if (!res || !res.success) {
        if (document.getElementById('aluno-tbody')) renderizarTabela();
        if (document.getElementById('ficha-aluno-container') && typeof FichaAlunoPage !== 'undefined') {
          const salvoRaw = sessionStorage.getItem('erp_ficha_aluno_dados');
          if (salvoRaw) FichaAlunoPage.atualizarDadosNaTela(JSON.parse(salvoRaw));
        }

        if (typeof Toast !== 'undefined') {
          Toast.erro('Erro ao Salvar', res?.error || 'Não foi possível salvar o aluno.');
        }
        await abrirModal(payload);
        return;
      }

      const idFinal = res.id || id || '';
      const alunoAtualizado = { ...payload, id: idFinal };

      if (document.getElementById('ficha-aluno-container')) {
        if (typeof FichaAlunoPage !== 'undefined' && typeof FichaAlunoPage.atualizarDadosNaTela === 'function') {
          FichaAlunoPage.atualizarDadosNaTela(alunoAtualizado);
        }
        sessionStorage.removeItem('erp_alunos_estado_lista');
      }

      if (document.getElementById('aluno-tbody')) {
        if (isEdicao) {
          const idx = alunosPagina.findIndex(
            (a) => (id && String(a.id) === String(id)) ||
                   (matriculaOriginal && String(a.matricula) === String(matriculaOriginal))
          );
          if (idx !== -1) {
            alunosPagina[idx] = { ...alunosPagina[idx], ...alunoAtualizado };
          }
        } else {
          alunosPagina.unshift(alunoAtualizado);
          totalRegistros += 1;
        }

        if (cachePaginas[paginaAtual]) {
          cachePaginas[paginaAtual].data = alunosPagina;
          cachePaginas[paginaAtual].total = totalRegistros;
        }

        renderizarTabela();
      }

      if (typeof Toast !== 'undefined') {
        Toast.sucesso('Sucesso!', res.message || 'Dados do aluno salvos!');
      }
    } catch (err) {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      if (document.getElementById('aluno-tbody')) renderizarTabela();
      if (document.getElementById('ficha-aluno-container') && typeof FichaAlunoPage !== 'undefined') {
        const salvoRaw = sessionStorage.getItem('erp_ficha_aluno_dados');
        if (salvoRaw) FichaAlunoPage.atualizarDadosNaTela(JSON.parse(salvoRaw));
      }

      if (typeof Toast !== 'undefined') {
        Toast.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
      }
      await abrirModal(payload);
    }
  }

  async function salvar(event) {
    if (event && typeof event.preventDefault === 'function') {
      event.preventDefault();
    }
    await executarSalvamento(null);
  }

  async function excluir(id, nome) {
    const ok = await ModalAlert.confirmar(
      'Excluir Aluno',
      `Deseja realmente excluir o aluno "${nome}"?`,
      'Sim, excluir',
      'Cancelar'
    );
    if (!ok) return;

    if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.mostrar('Excluindo aluno...');
    try {
      const res = await erpApiPost({ acao: 'excluir_aluno', id });
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

      if (!res || !res.success) {
        if (typeof Toast !== 'undefined') Toast.erro('Erro ao Excluir', res?.error || 'Não foi possível excluir.');
        else await ModalAlert.erro('Erro ao Excluir', res?.error || 'Não foi possível excluir.');
        return;
      }

      if (typeof Toast !== 'undefined') Toast.sucesso('Excluído', res.message || 'Aluno removido.');
      carregarLista(true);
    } catch (err) {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      if (typeof Toast !== 'undefined') Toast.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
    }
  }

  function aplicarSkeletonAluno(isEdicao, id, matriculaOriginal) {
    if (typeof TableSkeleton !== 'undefined' && TableSkeleton.initStyles) {
      TableSkeleton.initStyles();
    }

    if (document.getElementById('ficha-aluno-container')) {
      const nomeEl = document.getElementById('ficha-nome');
      const resumoEl = document.getElementById('ficha-resumo-academico');
      if (nomeEl) nomeEl.innerHTML = '<span class="erp-skeleton-box" style="width: 240px; height: 22px;"></span>';
      if (resumoEl) resumoEl.innerHTML = '<span class="erp-skeleton-box" style="width: 310px; height: 14px; margin-top: 4px;"></span>';

      ['ficha-matricula', 'ficha-cpf', 'ficha-serie-turma', 'ficha-turno', 'ficha-telefone', 'ficha-whatsapp', 'ficha-email'].forEach((campoId) => {
        const el = document.getElementById(campoId);
        if (el) el.innerHTML = '<span class="erp-skeleton-box" style="width: 85px; height: 16px;"></span>';
      });
    }

    const tbody = document.getElementById('aluno-tbody');
    if (tbody && isEdicao) {
      const idx = alunosPagina.findIndex(
        (a) => (id && String(a.id) === String(id)) ||
               (matriculaOriginal && String(a.matricula) === String(matriculaOriginal))
      );
      const linha = idx !== -1 ? tbody.rows[idx] : null;
      if (linha) {
        linha.innerHTML = `
          <td><span class="erp-skeleton-box" style="width: 75px; height: 15px;"></span></td>
          <td><span class="erp-skeleton-box" style="width: 180px; height: 15px;"></span></td>
          <td><span class="erp-skeleton-box" style="width: 95px; height: 15px;"></span></td>
          <td><span class="erp-skeleton-box" style="width: 65px; height: 15px;"></span></td>
          <td><span class="erp-skeleton-box" style="width: 115px; height: 15px;"></span></td>
          <td><span class="erp-skeleton-box" style="width: 60px; height: 22px; border-radius: 99px;"></span></td>
          <td style="text-align:right;"><span class="erp-skeleton-box" style="width: 110px; height: 26px; border-radius: 6px;"></span></td>
        `;
      }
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
    irParaFicha,
    fecharFicha,
    abrirWhatsAppFicha,
    imprimirFicha,
    editar,
    salvar,
    salvarAluno: salvar,
    excluir
  };
})();
