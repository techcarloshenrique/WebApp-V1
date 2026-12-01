const AtendimentosPage = (() => {
  let atendimentosPagina = [];
  let paginaAtual = 1;
  let itensPorPagina = 10;
  let totalRegistros = 0;
  let totalPaginas = 1;
  let cachePaginas = {};
  let alunoSelecionadoModal = null;
  let resultadosBuscaModal = [];
  let carregamentoInicialFeito = false;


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

  async function init() {
    paginaAtual = 1;
    cachePaginas = {};
    carregamentoInicialFeito = false;
    const select = document.getElementById('sec-itens-pagina');
    if (select) itensPorPagina = Number(select.value || 10);
    await carregarLista(true, false);
  }

  async function carregarLista(forcar = false, isManual = false) {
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

    const isPrimeiroAcesso = !carregamentoInicialFeito;

    // 1. LoadingOverlay bloqueia a tela APENAS no primeiro carregamento (F5)
    if (isPrimeiroAcesso && typeof LoadingOverlay !== 'undefined') {
      LoadingOverlay.mostrar('Carregando protocolos da secretaria...');
    }

    // 2. ButtonManager trava e anima o botão APENAS no clique manual em "Atualizar"
    if (isManual && typeof ButtonManager !== 'undefined') {
      ButtonManager.loading('btn-sec-atualizar', 'Atualizando...');
    }

    // 3. Skeleton sempre aparece na tabela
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
        if (isManual && typeof ButtonManager !== 'undefined') {
          ButtonManager.feedback('btn-sec-atualizar', { tipo: 'error', texto: 'Falhou', duracao: 1600 });
        }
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

      if (isManual && typeof ButtonManager !== 'undefined') {
        ButtonManager.feedback('btn-sec-atualizar', {
          tipo: 'success',
          texto: 'Atualizado!',
          duracao: 1200
        });
      }
    } catch (err) {
      tbody.innerHTML = '<tr><td colspan="8" style="text-align:center; color:#ef4444;">Falha de conexão com o servidor.</td></tr>';
      if (isManual && typeof ButtonManager !== 'undefined') {
        ButtonManager.feedback('btn-sec-atualizar', { tipo: 'error', texto: 'Falhou', duracao: 1600 });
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


  function aplicarFiltros() {
    paginaAtual = 1;
    carregarLista(true);
  }

  function limparFiltros() {
    ['atd-filtro-busca', 'atd-filtro-canal', 'atd-filtro-enc'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    paginaAtual = 1;
    carregarLista(true);
  }

  function alterarTamanhoPagina() {
    itensPorPagina = Number(document.getElementById('atd-itens-pagina')?.value || 10);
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
    const tbody = document.getElementById('atendimentos-tbody');
    if (!tbody) return;

    if (!atendimentosPagina.length) {
      tbody.innerHTML = '<tr><td colspan="8" style="text-align:center; color:var(--erp-muted); padding:20px;">Nenhum atendimento encontrado.</td></tr>';
    } else {
      tbody.innerHTML = atendimentosPagina.map((atd, idx) => {
        const turmaTurno = [atd.serie, atd.turma, atd.turno].filter(Boolean).join(' • ') || '-';
        return `
          <tr
            onclick="AtendimentosPage.imprimirAta(${idx})"
            title="Clique para imprimir Ata de Atendimento"
            style="cursor:pointer; transition:background 0.15s;"
            onmouseover="this.style.background='var(--erp-control-bg)'"
            onmouseout="this.style.background='transparent'"
          >
            <td style="white-space:nowrap;">${formatarDataBR(atd.data)}</td>
            <td>
              <strong>${escapeHTML(atd.aluno_nome || '-')}</strong><br>
              <small style="color:var(--erp-muted);">Mat: ${escapeHTML(atd.matricula || '-')}</small>
            </td>
            <td>${escapeHTML(turmaTurno)}</td>
            <td><span class="erp-badge">${escapeHTML(atd.canal || 'Presencial')}</span></td>
            <td>${escapeHTML(atd.responsavel_atendido || '-')}</td>
            <td>
              <strong>${escapeHTML(atd.assunto || '-')}</strong><br>
              <small style="color:var(--erp-muted);">Enc: ${escapeHTML(atd.encaminhamento || 'Nenhum')}</small>
            </td>
            <td style="max-width:280px; white-space:normal;">${escapeHTML(atd.resumo || '-')}</td>
            <td style="text-align:right; white-space:nowrap;">
              <button type="button" class="erp-btn sm edit" onclick="event.stopPropagation(); AtendimentosPage.editar(${idx})">Editar</button>
              <button type="button" class="erp-btn sm secondary" onclick="event.stopPropagation(); AtendimentosPage.imprimirAta(${idx})">🖨️ Ata</button>
            </td>

          </tr>
        `;
      }).join('');
    }

    const inicio = (paginaAtual - 1) * itensPorPagina;
    const de = totalRegistros === 0 ? 0 : inicio + 1;
    const ate = Math.min(inicio + atendimentosPagina.length, totalRegistros);

    const infoEl = document.getElementById('atd-paginacao-info');
    if (infoEl) infoEl.textContent = `Exibindo ${de}–${ate} de ${totalRegistros} registros`;

    const pagEl = document.getElementById('atd-pagina-atual');
    if (pagEl) pagEl.textContent = `Página ${paginaAtual} de ${totalPaginas}`;

    ['atd-btn-first', 'atd-btn-prev'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.disabled = paginaAtual <= 1;
    });
    ['atd-btn-next', 'atd-btn-last'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.disabled = paginaAtual >= totalPaginas;
    });
  }

  function imprimirAta(indice) {
    const atd = atendimentosPagina.at(Number(indice));
    if (!atd) return;

    localStorage.setItem('erp_print_ata_payload', JSON.stringify({
      atendimento: atd,
      escola: JSON.parse(localStorage.getItem('erp_escola') || 'null')
    }));

    const largura = window.screen.availWidth || 1280;
    const altura = window.screen.availHeight || 800;
    const janela = window.open(
      `../pages/imprimir-ata-atendimento.html?t=${Date.now()}`,
      '_blank',
      `width=${largura},height=${altura},top=0,left=0,scrollbars=yes,resizable=yes`
    );
    if (janela) {
      janela.moveTo(0, 0);
      janela.resizeTo(largura, altura);
    }
  }

  async function abrirModal(atd = null) {
    let modal = document.getElementById('modal-atendimento-familia');
    if (!modal) {
      try {
        const resp = await fetch('../pages/modals/modal-atendimento.html');
        if (!resp.ok) throw new Error('Falha ao carregar o modal de atendimento.');
        const htmlTexto = await resp.text();
        const parser = new DOMParser();
        const doc = parser.parseFromString(htmlTexto, 'text/html');
        modal = doc.getElementById('modal-atendimento-familia');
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

    // 1. Direciona o formulário e os botões para o AtendimentosPage
    const form = document.getElementById('form-atendimento-familia');
    if (form) form.onsubmit = (e) => AtendimentosPage.salvarAtendimento(e);
    ['btn-fechar-modal-atd', 'btn-cancelar-modal-atd'].forEach(id => {
      const btn = document.getElementById(id);
      if (btn) btn.onclick = () => AtendimentosPage.fecharModal();
    });

    // 2. Configura o ID e o título conforme modo (Novo vs Edição)
    const idInput = document.getElementById('atd-id');
    if (idInput) idInput.value = atd?.id || '';

    const tituloEl = document.getElementById('modal-atd-titulo');
    if (tituloEl) {
      tituloEl.textContent = atd ? 'Editar Atendimento à Família' : 'Registrar Atendimento à Família';
    }

    // 3. Configura a caixa de estudante (travada na edição, busca livre na criação)
    const boxBusca = document.getElementById('atd-box-busca-aluno');
    const inputBusca = document.getElementById('atd-input-busca-aluno');
    const wrapperInput = inputBusca?.closest('div[style*="position:relative"]');
    const listaResultados = document.getElementById('atd-resultados-alunos');
    const chipEl = document.getElementById('atd-aluno-chip');

    if (boxBusca) {
      boxBusca.style.display = 'flex';
      boxBusca.style.height = 'auto';
    }
    if (listaResultados) {
      listaResultados.style.display = 'none';
      listaResultados.innerHTML = '';
    }

    resultadosBuscaModal = [];

    if (atd) {
      // Modo Edição: trava o estudante e preenche os dados existentes
      alunoSelecionadoModal = {
        matricula: atd.matricula || '',
        nome: atd.aluno_nome || '',
        serie: atd.serie || '',
        turma: atd.turma || '',
        turno: atd.turno || ''
      };

      if (wrapperInput) wrapperInput.style.display = 'none';
      if (chipEl) {
        chipEl.style.marginTop = '2px';
        chipEl.innerHTML = `
          <span style="display:inline-flex; align-items:center; gap:8px; padding:5px 12px; border-radius:99px; background:rgba(37,99,235,0.14); color:var(--erp-primary); font-size:0.84rem; font-weight:600;">
            🔒 ${escapeHTML(atd.aluno_nome || '-')} (Mat: ${escapeHTML(atd.matricula || '-')})
          </span>
        `;
      }

      document.getElementById('atd-data').value = String(atd.data || '').split('T').at(0);
      document.getElementById('atd-canal').value = atd.canal || 'Presencial';
      document.getElementById('atd-resp').value = atd.responsavel_atendido || 'MÃE';
      document.getElementById('atd-enc').value = atd.encaminhamento || 'Nenhum';
      document.getElementById('atd-assunto').value = atd.assunto || '';
      document.getElementById('atd-resumo').value = atd.resumo || '';
    } else {
      // Modo Criação: libera a busca de estudantes e limpa os campos
      alunoSelecionadoModal = null;

      if (wrapperInput) wrapperInput.style.display = 'block';
      if (inputBusca) {
        inputBusca.disabled = false;
        inputBusca.value = '';
      }
      if (chipEl) {
        chipEl.style.marginTop = '8px';
        chipEl.innerHTML = '<small style="color:var(--erp-muted);">Nenhum estudante selecionado.</small>';
      }

      document.getElementById('atd-data').value = new Date().toISOString().split('T').at(0);
      document.getElementById('atd-canal').value = 'Presencial';
      document.getElementById('atd-resp').value = 'MÃE';
      document.getElementById('atd-enc').value = 'Nenhum';
      document.getElementById('atd-assunto').value = '';
      document.getElementById('atd-resumo').value = '';
    }

    // 4. Exibe o modal suavemente
    modal.style.display = 'flex';
    requestAnimationFrame(() => {
      modal.classList.add('show');
      if (!atd && inputBusca) inputBusca.focus();
    });
  }



  function fecharModal() {
    const modal = document.getElementById('modal-atendimento-familia');
    if (!modal) return;
    modal.classList.remove('show');
    setTimeout(() => { modal.style.display = 'none'; }, 250);
  }

  async function buscarAlunos() {
    const input = document.getElementById('atd-input-busca-aluno');
    const listaEl = document.getElementById('atd-resultados-alunos');
    const btnBuscar = document.getElementById('btn-buscar-aluno-atd');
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
          @keyframes erpSpinAtd {
            to { transform: rotate(360deg); }
          }
        </style>
        <div style="display:flex; flex-direction:column; align-items:center; justify-content:center; gap:8px; color:var(--erp-muted);">
          <div style="width:26px; height:26px; border:3px solid var(--erp-border); border-top-color:var(--erp-primary); border-radius:50%; animation:erpSpinAtd 0.75s linear infinite;"></div>
          <span style="font-size:0.85rem; font-weight:500;">Buscando estudantes...</span>
        </div>
      `;

      try {
        const res = await erpApiGet({ recurso: 'alunos', pagina: 1, itensPorPagina: 15, busca: termo });
        resultadosBuscaModal = res.data || [];

        if (!resultadosBuscaModal.length) {
          listaEl.style.display = 'flex';
          listaEl.innerHTML = '<span style="font-size:0.86rem; color:var(--erp-muted); text-align:center; padding:12px;">Nenhum estudante encontrado com esse termo.</span>';
          return;
        }

        // Volta para 'block' para empilhar os estudantes verticalmente
        listaEl.style.display = 'block';
        listaEl.innerHTML = resultadosBuscaModal.map((a, idx) => {
          const infoTurma = [a.serie, a.turma, a.turno].filter(Boolean).join(' • ') || 'Sem turma';
          return `
            <div
              onclick="AtendimentosPage.selecionarAluno(${idx})"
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
        listaEl.innerHTML = '<span style="font-size:0.86rem; color:#ef4444; text-align:center; padding:12px;">Falha de conexão ao buscar alunos.</span>';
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

  function editar(indice) {
    const atd = atendimentosPagina.at(Number(indice));
    if (atd) abrirModal(atd);
  }


  function selecionarAluno(idx) {
    const aluno = resultadosBuscaModal.at(Number(idx));
    if (!aluno) return;
    alunoSelecionadoModal = aluno;

    document.getElementById('atd-resultados-alunos').style.display = 'none';
    document.getElementById('atd-input-busca-aluno').value = '';
    document.getElementById('atd-aluno-chip').innerHTML = `
      <span style="display:inline-flex; align-items:center; gap:8px; padding:5px 12px; border-radius:99px; background:rgba(37,99,235,0.14); color:var(--erp-primary); font-size:0.84rem; font-weight:600;">
        ✓ ${escapeHTML(aluno.nome)} (Mat: ${escapeHTML(aluno.matricula)})
      </span>
    `;
  }

  async function salvarAtendimento(event) {
    event.preventDefault();
    if (!alunoSelecionadoModal) {
      if (typeof Toast !== 'undefined') Toast.aviso('Aluno Obrigatório', 'Busque e selecione um estudante antes de salvar.');
      document.getElementById('atd-input-busca-aluno')?.focus();
      return;
    }

    const idAtd = document.getElementById('atd-id')?.value || '';
    const payload = {
      acao: idAtd ? 'editar_atendimento' : 'criar_atendimento',
      data: document.getElementById('atd-data').value,
      matricula: alunoSelecionadoModal.matricula || '',
      aluno_nome: alunoSelecionadoModal.nome || '',
      serie: alunoSelecionadoModal.serie || '',
      turma: alunoSelecionadoModal.turma || '',
      turno: alunoSelecionadoModal.turno || '',
      canal: document.getElementById('atd-canal').value,
      responsavel_atendido: document.getElementById('atd-resp').value.trim(),
      encaminhamento: document.getElementById('atd-enc').value,
      assunto: document.getElementById('atd-assunto').value.trim(),
      resumo: document.getElementById('atd-resumo').value.trim()
    };

    fecharModal();
    if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.mostrar('Salvando atendimento...');

    try {
      const res = await erpApiPost(payload);
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

      if (res && res.success) {
        if (typeof Toast !== 'undefined') Toast.sucesso('Registrado', res.message);
        paginaAtual = 1;
        await carregarLista(true);
      } else {
        if (typeof Toast !== 'undefined') Toast.erro('Erro', res?.error || 'Falha ao salvar atendimento.');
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
    imprimirAta,
    abrirModal,
    fecharModal,
    buscarAlunos,
    selecionarAluno,
    salvarAtendimento,
    editar
  };
})();
