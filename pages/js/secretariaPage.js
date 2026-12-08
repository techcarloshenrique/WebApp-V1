const SecretariaPage = (() => {
  let abaAtual = 'alunos';
  let atendimentosIniciado = false;

  async function init() {
    atendimentosIniciado = false;
    const abaSalva = sessionStorage.getItem('erp_secretaria_aba_ativa') || 'alunos';
    await alternarAba(abaSalva);
  }

  async function alternarAba(aba) {
    abaAtual = aba;
    sessionStorage.setItem('erp_secretaria_aba_ativa', aba);

    const painelAlunos = document.getElementById('sec-aba-alunos');
    const painelAtendimentos = document.getElementById('sec-aba-atendimentos');
    const btnAlunos = document.getElementById('tab-btn-alunos');
    const btnAtendimentos = document.getElementById('tab-btn-atendimentos');

    if (painelAlunos) painelAlunos.style.display = aba === 'alunos' ? 'block' : 'none';
    if (painelAtendimentos) painelAtendimentos.style.display = aba === 'atendimentos' ? 'block' : 'none';

    if (btnAlunos) {
      btnAlunos.classList.toggle('active', aba === 'alunos');
    }
    if (btnAtendimentos) {
      btnAtendimentos.classList.toggle('active', aba === 'atendimentos');
    }


    // Verifica pelo DOM real se a tabela de alunos já está injetada na tela
    if (aba === 'alunos') {
      const jaRenderizado = Boolean(document.getElementById('aluno-tbody'));
      if (!jaRenderizado) {
        await carregarTelaAlunos();
      }
    }

    // Carrega os atendimentos da secretaria sob demanda
    if (aba === 'atendimentos' && !atendimentosIniciado) {
      atendimentosIniciado = true;
      SecretariaAtendimentosPage.init();
    }
  }

  async function carregarTelaAlunos() {
    const container = document.getElementById('container-tela-alunos');
    if (!container) return;

    if (typeof TableSkeleton !== 'undefined' && TableSkeleton.initStyles) {
      TableSkeleton.initStyles();
    }

    container.innerHTML = `
      <div class="erp-card" style="padding:20px;">
        <div style="display:flex; justify-content:space-between; margin-bottom:16px;">
          <span class="erp-skeleton-box" style="width: 220px; height: 24px;"></span>
          <span class="erp-skeleton-box" style="width: 140px; height: 36px; border-radius:8px;"></span>
        </div>
        ${Array(5).fill('<span class="erp-skeleton-box" style="width: 100%; height: 38px; display:block; margin-bottom:10px;"></span>').join('')}
      </div>
    `;

    try {
      const resp = await fetch('../pages/alunos.html');
      if (!resp.ok) throw new Error('Não foi possível carregar pages/alunos.html');
      container.innerHTML = await resp.text();

      if (typeof AlunosPage !== 'undefined' && typeof AlunosPage.init === 'function') {
        AlunosPage.init();
      }
    } catch (err) {
      container.innerHTML = `
        <div class="erp-card" style="padding:20px;">
          <h4 style="margin:0 0 6px; color:#ef4444;">Erro ao carregar Alunos</h4>
          <p style="margin:0; color:var(--erp-muted);">${err.message}</p>
        </div>
      `;
    }
  }


  return { init, alternarAba, carregarTelaAlunos };
})();

const SecretariaAtendimentosPage = (() => {
  let atendimentosPagina = [];
  let paginaAtual = 1;
  let itensPorPagina = 10;
  let totalRegistros = 0;
  let totalPaginas = 1;
  let cachePaginas = {};
  let alunoSelecionadoModal = null;
  let resultadosBuscaModal = [];

  function escapeHTML(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatarDataBR(dataISO) {
    if (!dataISO) return '-';
    const partes = String(dataISO).split('T').at(0).split('-');
    return partes.length === 3 ? `${partes.at(2)}/${partes.at(1)}/${partes.at(0)}` : dataISO;
  }

  function getBadgeStatus(status) {
    const cores = {
      'Aberto': 'background:#fef3c7; color:#92400e;',
      'Em Andamento': 'background:#dbeafe; color:#1e40af;',
      'Pronto para Retirada': 'background:#e0e7ff; color:#3730a3;',
      'Concluído': 'background:#dcfce7; color:#166534;',
      'Cancelado': 'background:#fee2e2; color:#991b1b;'
    };
    const estilo = cores[status] || '';
    return `<span class="erp-badge" style="${estilo}">${escapeHTML(status || 'Aberto')}</span>`;
  }

  async function init() {
    paginaAtual = 1;
    cachePaginas = {};
    const select = document.getElementById('sec-itens-pagina');
    if (select) itensPorPagina = Number(select.value || 10);
    await carregarLista(true);
  }

  async function carregarLista(forcar = false) {
    if (forcar) cachePaginas = {};
    const tbody = document.getElementById('sec-atendimentos-tbody');
    if (!tbody) return;

    if (!forcar && cachePaginas[paginaAtual]) {
      const emCache = cachePaginas[paginaAtual];
      atendimentosPagina = emCache.data;
      totalRegistros = emCache.total;
      totalPaginas = emCache.totalPaginas;
      renderizarTabela();
      return;
    }

    // Exibe apenas o Skeleton na tabela (sem bloquear a tela com LoadingOverlay)
    if (typeof TableSkeleton !== 'undefined') {
      TableSkeleton.render('sec-atendimentos-tbody', itensPorPagina || 10, ['short', 'text', 'short', 'text', 'short', 'badge', 'text', 'actions']);
    }

    const busca = (document.getElementById('sec-filtro-busca')?.value || '').trim();
    const tipo_solicitacao = (document.getElementById('sec-filtro-tipo')?.value || '').trim();
    const status = (document.getElementById('sec-filtro-status')?.value || '').trim();

    try {
      const res = await erpApiGet({
        recurso: 'atendimentos_secretaria',
        pagina: paginaAtual,
        itensPorPagina,
        busca,
        tipo_solicitacao,
        status
      });

      if (!res || !res.success) {
        tbody.innerHTML = '<tr><td colspan="8" style="text-align:center; color:#ef4444;">Erro ao carregar atendimentos da secretaria.</td></tr>';
        return;
      }

      atendimentosPagina = Array.isArray(res.data) ? res.data : [];
      totalRegistros = res.total ?? atendimentosPagina.length;
      paginaAtual = res.paginaAtual || paginaAtual;
      totalPaginas = res.totalPaginas || Math.max(1, Math.ceil(totalRegistros / itensPorPagina));

      cachePaginas[paginaAtual] = {
        data: atendimentosPagina,
        total: totalRegistros,
        totalPaginas
      };

      renderizarTabela();
    } catch (err) {
      tbody.innerHTML = '<tr><td colspan="8" style="text-align:center; color:#ef4444;">Falha de conexão com o servidor.</td></tr>';
    }
  }



  function aplicarFiltros() {
    paginaAtual = 1;
    carregarLista(true);
  }

  function limparFiltros() {
    ['sec-filtro-busca', 'sec-filtro-tipo', 'sec-filtro-status'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    paginaAtual = 1;
    carregarLista(true);
  }

  function alterarTamanhoPagina() {
    itensPorPagina = Number(document.getElementById('sec-itens-pagina')?.value || 10);
    paginaAtual = 1;
    carregarLista(true);
  }

  function mudarPagina(destino) {
    let novaPagina = paginaAtual;
    if (destino === 'prev') novaPagina = paginaAtual - 1;
    else if (destino === 'next') novaPagina = paginaAtual + 1;
    else if (destino === 'last') novaPagina = totalPaginas;
    else novaPagina = Number(destino);

    if (novaPagina < 1 || novaPagina > totalPaginas || novaPagina === paginaAtual) return;
    paginaAtual = novaPagina;
    carregarLista(false);
  }

  function renderizarTabela() {
    const tbody = document.getElementById('sec-atendimentos-tbody');
    if (!tbody) return;

    if (!atendimentosPagina.length) {
      tbody.innerHTML = '<tr><td colspan="8" style="text-align:center; color:var(--erp-muted); padding:20px;">Nenhum protocolo encontrado.</td></tr>';
    } else {
      tbody.innerHTML = atendimentosPagina.map((atd, idx) => {
        const turmaTurno = [atd.serie, atd.turma, atd.turno].filter(Boolean).join(' • ') || '-';
        const protocolo = atd.protocolo || `#${String(atd.id || idx + 1).padStart(4, '0')}`;
        return `
          <tr
            onclick="SecretariaAtendimentosPage.imprimirComprovante(${idx})"
            title="Clique para imprimir Comprovante de Protocolo"
            style="cursor:pointer; transition:background 0.15s;"
            onmouseover="this.style.background='var(--erp-control-bg)'"
            onmouseout="this.style.background='transparent'"
          >
            <td style="white-space:nowrap;">
              <strong>${escapeHTML(protocolo)}</strong><br>
              <small style="color:var(--erp-muted);">${formatarDataBR(atd.data)}</small>
            </td>
            <td>
              <strong>${escapeHTML(atd.aluno_nome || '-')}</strong><br>
              <small style="color:var(--erp-muted);">Mat: ${escapeHTML(atd.matricula || '-')}</small>
            </td>
            <td>${escapeHTML(turmaTurno)}</td>
            <td>
              <strong>${escapeHTML(atd.tipo_solicitacao || '-')}</strong><br>
              <small style="color:var(--erp-muted);">Via: ${escapeHTML(atd.canal || 'Balcão')}</small>
            </td>
            <td>${escapeHTML(atd.solicitante || '-')}</td>
            <td style="white-space:nowrap;">
              ${getBadgeStatus(atd.status)}<br>
              ${atd.prazo_entrega ? `<small style="color:var(--erp-muted);">Prev: ${formatarDataBR(atd.prazo_entrega)}</small>` : ''}
            </td>
            <td style="max-width:250px; white-space:normal;">${escapeHTML(atd.observacoes || '-')}</td>
            <td style="text-align:right; white-space:nowrap;">
              <button type="button" class="erp-btn sm edit" onclick="event.stopPropagation(); SecretariaAtendimentosPage.editar(${idx})">Editar</button>
              <button type="button" class="erp-btn sm secondary" onclick="event.stopPropagation(); SecretariaAtendimentosPage.imprimirComprovante(${idx})">🖨️ Recibo</button>
            </td>
          </tr>
        `;
      }).join('');
    }

    const inicio = (paginaAtual - 1) * itensPorPagina;
    const de = totalRegistros === 0 ? 0 : inicio + 1;
    const ate = Math.min(inicio + atendimentosPagina.length, totalRegistros);

    const infoEl = document.getElementById('sec-paginacao-info');
    if (infoEl) infoEl.textContent = `Exibindo ${de}–${ate} de ${totalRegistros} registros`;

    const pagEl = document.getElementById('sec-pagina-atual');
    if (pagEl) pagEl.textContent = `Página ${paginaAtual} de ${totalPaginas}`;

    ['sec-btn-first', 'sec-btn-prev'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.disabled = paginaAtual <= 1;
    });
    ['sec-btn-next', 'sec-btn-last'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.disabled = paginaAtual >= totalPaginas;
    });
  }

  function imprimirComprovante(indice) {
    const atd = atendimentosPagina.at(Number(indice));
    if (!atd) return;

    localStorage.setItem('erp_print_protocolo_secretaria', JSON.stringify({
      atendimento: atd,
      escola: JSON.parse(localStorage.getItem('erp_escola') || 'null')
    }));

    const largura = window.screen.availWidth || 1280;
    const altura = window.screen.availHeight || 800;
    const janela = window.open(
      `../pages/imprimir-protocolo-secretaria.html?t=${Date.now()}`,
      '_blank',
      `width=${largura},height=${altura},top=0,left=0,scrollbars=yes,resizable=yes`
    );
    if (janela) {
      janela.moveTo(0, 0);
      janela.resizeTo(largura, altura);
    }
  }
  async function abrirModal(atd = null) {
    let modal = document.getElementById('modal-atendimento-secretaria');
    if (!modal) {
      try {
        const resp = await fetch('../pages/modals/modal-atendimento-secretaria.html');
        if (!resp.ok) throw new Error('Falha ao carregar o modal da secretaria.');
        const htmlTexto = await resp.text();
        const parser = new DOMParser();
        const doc = parser.parseFromString(htmlTexto, 'text/html');
        modal = doc.getElementById('modal-atendimento-secretaria');
        if (modal) document.body.appendChild(modal);
      } catch (err) {
        if (typeof Toast !== 'undefined') {
          Toast.erro('Erro', `Não foi possível abrir o formulário. (${err.message || err})`);
        }
        return;
      }
    }

    if (!modal) return;

    if (!document.getElementById('erp-modal-anim-style')) {
      const style = document.createElement('style');
      style.id = 'erp-modal-anim-style';
      style.textContent = `
        .erp-modal {
          opacity: 0;
          visibility: hidden;
          transition: opacity 0.25s ease, visibility 0.25s ease;
        }
        .erp-modal > .erp-card {
          transform: translateY(16px) scale(0.97);
          opacity: 0;
          transition: transform 0.28s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.25s ease;
        }
        .erp-modal.show {
          opacity: 1 !important;
          visibility: visible !important;
        }
        .erp-modal.show > .erp-card {
          transform: translateY(0) scale(1) !important;
          opacity: 1 !important;
        }
      `;
      document.head.appendChild(style);
    }

    const form = document.getElementById('form-atendimento-secretaria');
    if (form) form.onsubmit = (e) => SecretariaAtendimentosPage.salvarAtendimento(e);
    ['btn-fechar-modal-sec', 'btn-cancelar-modal-sec'].forEach(id => {
      const btn = document.getElementById(id);
      if (btn) btn.onclick = () => SecretariaAtendimentosPage.fecharModal();
    });

    const idInput = document.getElementById('sec-atd-id');
    if (idInput) idInput.value = atd?.id || '';

    const tituloEl = document.getElementById('modal-sec-titulo');
    if (tituloEl) {
      tituloEl.textContent = atd ? `Editar Protocolo ${atd.protocolo || ''}` : 'Novo Protocolo de Secretaria';
    }

    const inputBusca = document.getElementById('sec-input-busca-aluno');
    const wrapperInput = inputBusca?.closest('div[style*="position:relative"]');
    const listaResultados = document.getElementById('sec-resultados-alunos');
    const chipEl = document.getElementById('sec-aluno-chip');

    if (listaResultados) {
      listaResultados.style.display = 'none';
      listaResultados.innerHTML = '';
    }
    resultadosBuscaModal = [];

    if (atd) {
      alunoSelecionadoModal = {
        matricula: atd.matricula || '',
        nome: atd.aluno_nome || '',
        serie: atd.serie || '',
        turma: atd.turma || '',
        turno: atd.turno || ''
      };

      if (wrapperInput) wrapperInput.style.display = 'none';
      if (chipEl) {
        chipEl.innerHTML = `
          <span style="display:inline-flex; align-items:center; gap:8px; padding:5px 12px; border-radius:99px; background:rgba(37,99,235,0.14); color:var(--erp-primary); font-size:0.84rem; font-weight:600;">
            🔒 ${escapeHTML(atd.aluno_nome || '-')} (Mat: ${escapeHTML(atd.matricula || '-')})
          </span>
        `;
      }

      document.getElementById('sec-atd-data').value = String(atd.data || '').split('T').at(0);
      document.getElementById('sec-atd-prazo').value = String(atd.prazo_entrega || '').split('T').at(0);
      document.getElementById('sec-atd-tipo').value = atd.tipo_solicitacao || 'Declaração de Matrícula';
      document.getElementById('sec-atd-solicitante').value = atd.solicitante || 'PRÓPRIO ALUNO';
      document.getElementById('sec-atd-canal').value = atd.canal || 'Balcão da Secretaria';
      document.getElementById('sec-atd-status').value = atd.status || 'Aberto';
      document.getElementById('sec-atd-obs').value = atd.observacoes || '';
    } else {
      alunoSelecionadoModal = null;

      if (wrapperInput) wrapperInput.style.display = 'flex';
      if (inputBusca) {
        inputBusca.disabled = false;
        inputBusca.value = '';
      }
      if (chipEl) {
        chipEl.innerHTML = '<small style="color:var(--erp-muted);">Nenhum estudante selecionado.</small>';
      }

      document.getElementById('sec-atd-data').value = new Date().toISOString().split('T').at(0);
      document.getElementById('sec-atd-prazo').value = '';
      document.getElementById('sec-atd-tipo').value = 'Declaração de Matrícula';
      document.getElementById('sec-atd-solicitante').value = 'PRÓPRIO ALUNO';
      document.getElementById('sec-atd-canal').value = 'Balcão da Secretaria';
      document.getElementById('sec-atd-status').value = 'Aberto';
      document.getElementById('sec-atd-obs').value = '';
    }

    modal.style.display = 'flex';
    requestAnimationFrame(() => {
      modal.classList.add('show');
      if (!atd && inputBusca) inputBusca.focus();
    });
  }

  function fecharModal() {
    const modal = document.getElementById('modal-atendimento-secretaria');
    if (!modal) return;
    modal.classList.remove('show');
    setTimeout(() => { modal.style.display = 'none'; }, 250);
  }
  async function buscarAlunos() {
    const input = document.getElementById('sec-input-busca-aluno');
    const listaEl = document.getElementById('sec-resultados-alunos');
    const btnBuscar = document.getElementById('btn-buscar-aluno-sec');
    if (!input || !listaEl) return;

    const termo = input.value.trim();
    if (!termo) {
      if (typeof Toast !== 'undefined') Toast.aviso('Atenção', 'Digite um nome ou matrícula para buscar.');
      input.focus();
      return;
    }

    const executarPesquisa = async () => {
      input.disabled = true;
      listaEl.style.display = 'flex';
      listaEl.innerHTML = `
        <style>
          @keyframes erpSpinSec {
            to { transform: rotate(360deg); }
          }
        </style>
        <div style="display:flex; flex-direction:column; align-items:center; justify-content:center; gap:8px; padding:12px; width:100%; color:var(--erp-muted);">
          <div style="width:26px; height:26px; border:3px solid var(--erp-border); border-top-color:var(--erp-primary); border-radius:50%; animation:erpSpinSec 0.75s linear infinite;"></div>
          <span style="font-size:0.85rem; font-weight:500;">Buscando estudantes...</span>
        </div>
      `;

      try {
        const res = await erpApiGet({ recurso: 'alunos', pagina: 1, itensPorPagina: 15, busca: termo });
        resultadosBuscaModal = res.data || [];

        if (!resultadosBuscaModal.length) {
          listaEl.style.display = 'flex';
          listaEl.innerHTML = '<span style="font-size:0.86rem; color:var(--erp-muted); text-align:center; padding:12px; width:100%;">Nenhum estudante encontrado com esse termo.</span>';
          return;
        }

        listaEl.style.display = 'block';
        listaEl.innerHTML = resultadosBuscaModal.map((a, idx) => {
          const infoTurma = [a.serie, a.turma, a.turno].filter(Boolean).join(' • ') || 'Sem turma';
          return `
            <div
              onclick="SecretariaAtendimentosPage.selecionarAluno(${idx})"
              style="padding:10px 14px; border-bottom:1px solid var(--erp-border); cursor:pointer; display:flex; justify-content:space-between; align-items:center; gap:10px; transition:background 0.15s;"
              onmouseover="this.style.background='var(--erp-control-bg)'"
              onmouseout="this.style.background='transparent'"
            >
              <div>
                <div style="font-weight:600; color:var(--erp-text); font-size:0.9rem;">${escapeHTML(a.nome)}</div>
                <div style="font-size:0.78rem; color:var(--erp-muted);">Matrícula: <strong>${escapeHTML(a.matricula)}</strong> | ${escapeHTML(infoTurma)}</div>
              </div>
              <span class="erp-btn sm" style="pointer-events:none;">+ Selecionar</span>
            </div>
          `;
        }).join('');
      } catch (e) {
        listaEl.style.display = 'flex';
        listaEl.innerHTML = '<span style="font-size:0.86rem; color:#ef4444; text-align:center; padding:12px; width:100%;">Falha de conexão ao buscar alunos.</span>';
      } finally {
        input.disabled = false;
        input.focus();
      }
    };

    if (btnBuscar && typeof BtnLoader !== 'undefined') {
      await BtnLoader.executar(btnBuscar, executarPesquisa, 'Buscando...');
    } else {
      await executarPesquisa();
    }
  }

  function selecionarAluno(idx) {
    const aluno = resultadosBuscaModal.at(Number(idx));
    if (!aluno) return;
    alunoSelecionadoModal = aluno;

    document.getElementById('sec-resultados-alunos').style.display = 'none';
    document.getElementById('sec-input-busca-aluno').value = '';
    document.getElementById('sec-aluno-chip').innerHTML = `
      <span style="display:inline-flex; align-items:center; gap:8px; padding:5px 12px; border-radius:99px; background:rgba(37,99,235,0.14); color:var(--erp-primary); font-size:0.84rem; font-weight:600;">
        ✓ ${escapeHTML(aluno.nome)} (Mat: ${escapeHTML(aluno.matricula)})
      </span>
    `;
  }

  function editar(indice) {
    const atd = atendimentosPagina.at(Number(indice));
    if (atd) abrirModal(atd);
  }

  async function salvarAtendimento(event) {
    event.preventDefault();
    if (!alunoSelecionadoModal) {
      if (typeof Toast !== 'undefined') Toast.aviso('Aluno Obrigatório', 'Busque e selecione um estudante antes de salvar.');
      document.getElementById('sec-input-busca-aluno')?.focus();
      return;
    }

    const idAtd = document.getElementById('sec-atd-id')?.value || '';
    const payload = {
      acao: idAtd ? 'editar_atendimento_secretaria' : 'criar_atendimento_secretaria',
      id: idAtd,
      data: document.getElementById('sec-atd-data').value,
      prazo_entrega: document.getElementById('sec-atd-prazo').value,
      matricula: alunoSelecionadoModal.matricula || '',
      aluno_nome: alunoSelecionadoModal.nome || '',
      serie: alunoSelecionadoModal.serie || '',
      turma: alunoSelecionadoModal.turma || '',
      turno: alunoSelecionadoModal.turno || '',
      tipo_solicitacao: document.getElementById('sec-atd-tipo').value,
      solicitante: document.getElementById('sec-atd-solicitante').value,
      canal: document.getElementById('sec-atd-canal').value,
      status: document.getElementById('sec-atd-status').value,
      observacoes: document.getElementById('sec-atd-obs').value.trim()
    };

    fecharModal();
    if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.mostrar('Salvando protocolo...');

    try {
      const res = await erpApiPost(payload);
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

      if (res && res.success) {
        if (typeof Toast !== 'undefined') Toast.sucesso('Protocolo Salvo', res.message);
        paginaAtual = 1;
        await carregarLista(true);
      } else {
        if (typeof Toast !== 'undefined') Toast.erro('Erro', res?.error || 'Falha ao salvar protocolo.');
      }
    } catch (e) {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      if (typeof Toast !== 'undefined') Toast.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
    }
  }

  return {
    init,
    carregarLista,
    aplicarFiltros,
    limparFiltros,
    alterarTamanhoPagina,
    mudarPagina,
    imprimirComprovante,
    abrirModal,
    fecharModal,
    buscarAlunos,
    selecionarAluno,
    salvarAtendimento,
    editar
  };
})();
