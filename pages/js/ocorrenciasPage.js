const OcorrenciasPage = (() => {
  let ocorrenciasPagina = [];
  let resultadosBuscaAlunos = [];
  let alunosSelecionados = [];
  let paginaAtual = 1;
  let itensPorPagina = 10;
  let totalRegistros = 0;
  let totalPaginas = 1;
  let cachePaginas = {};
  let salvandoEmAndamento = false;
  let carregamentoInicialFeito = false;

  function escapeHTML(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  async function init() {
    paginaAtual = 1;
    cachePaginas = {};
    const select = document.getElementById('ocorrencia-itens-pagina');
    if (select) itensPorPagina = Number(select.value || 10);

    const btnPrev = document.getElementById('ocorrencia-btn-prev');
    const btnNext = document.getElementById('ocorrencia-btn-next');
    const btnLast = document.getElementById('ocorrencia-btn-last');

    if (btnPrev) btnPrev.onclick = () => mudarPagina(paginaAtual - 1);
    if (btnNext) btnNext.onclick = () => mudarPagina(paginaAtual + 1);
    if (btnLast) btnLast.onclick = () => mudarPagina(totalPaginas);

    carregarLista(true);

    const alunoPreSelecionadoRaw = sessionStorage.getItem('erp_nova_ocorrencia_aluno');
    if (alunoPreSelecionadoRaw) {
      sessionStorage.removeItem('erp_nova_ocorrencia_aluno');
      try {
        const aluno = JSON.parse(alunoPreSelecionadoRaw);
        await abrirModal();
        if (aluno && aluno.nome) {
          alunosSelecionados = [{
            matricula: aluno.matricula || '',
            nome: aluno.nome || '',
            serie: aluno.serie || '',
            turma: aluno.turma || '',
            turno: aluno.turno || ''
          }];
          renderizarChipsAlunos();
        }
      } catch (e) {
        // Ignora erro caso o JSON esteja inválido
      }
    }
  }

  async function buscarAlunos() {
    const inputBusca = document.getElementById('ocorrencia-busca-aluno');
    const containerResultados = document.getElementById('ocorrencia-resultados-alunos');
    const btnBuscar = document.getElementById('btn-buscar-aluno-ocorrencia');
    if (!inputBusca || !containerResultados) return;

    const termo = inputBusca.value.trim();
    if (!termo) {
      if (typeof Toast !== 'undefined') Toast.aviso('Atenção', 'Digite um nome ou matrícula para buscar.');
      inputBusca.focus();
      return;
    }

    const executarPesquisa = async () => {
      if (typeof TableSkeleton !== 'undefined' && TableSkeleton.initStyles) {
        TableSkeleton.initStyles();
      }

      containerResultados.style.display = 'block';
      containerResultados.innerHTML = Array(3).fill(`
        <div style="padding:10px 14px; border-bottom:1px solid var(--erp-border); display:flex; justify-content:space-between; align-items:center; gap:10px;">
          <div style="flex:1;">
            <span class="erp-skeleton-box" style="width: 62%; height: 14px; display:block; margin-bottom:6px;"></span>
            <span class="erp-skeleton-box" style="width: 44%; height: 11px; display:block;"></span>
          </div>
          <span class="erp-skeleton-box" style="width: 84px; height: 28px; border-radius: 6px; flex-shrink:0;"></span>
        </div>
      `).join('');

      try {
        const res = await erpApiGet({
          recurso: 'alunos',
          pagina: 1,
          itensPorPagina: 25,
          busca: termo
        });

        if (!res.success) {
          containerResultados.innerHTML = `<div style="padding:12px; color:#ef4444; font-size:0.9rem;">${escapeHTML(res.error || 'Erro ao buscar alunos.')}</div>`;
          return;
        }

        resultadosBuscaAlunos = res.data || [];

        if (!resultadosBuscaAlunos.length) {
          containerResultados.innerHTML = '<div style="padding:12px; color:var(--erp-muted); font-size:0.9rem;">Nenhum aluno encontrado com esse termo.</div>';
          return;
        }

        containerResultados.innerHTML = resultadosBuscaAlunos.map((a, idx) => {
          const infoTurma = [a.serie, a.turma, a.turno].filter(Boolean).join(' • ') || 'Sem turma definida';
          const jaAdicionado = alunosSelecionados.some(sel => String(sel.matricula) === String(a.matricula));

          return `
            <div
              onclick="OcorrenciasPage.selecionarAluno(${idx})"
              style="padding:10px 14px; border-bottom:1px solid var(--erp-border); cursor:pointer; display:flex; justify-content:space-between; align-items:center; gap:10px; transition:background 0.15s;"
              onmouseover="this.style.background='var(--erp-control-bg)'"
              onmouseout="this.style.background='transparent'"
            >
              <div>
                <div style="font-weight:600; color:var(--erp-text); font-size:0.92rem;">${escapeHTML(a.nome)}</div>
                <div style="font-size:0.8rem; color:var(--erp-muted);">Matrícula: <strong>${escapeHTML(a.matricula)}</strong> | ${escapeHTML(infoTurma)}</div>
              </div>
              <span class="erp-btn sm ${jaAdicionado ? 'secondary' : ''}" style="pointer-events:none;">
                ${jaAdicionado ? '✓ Adicionado' : '+ Adicionar'}
              </span>
            </div>
          `;
        }).join('');
      } catch (err) {
        containerResultados.innerHTML = '<div style="padding:12px; color:#ef4444; font-size:0.9rem;">Falha de conexão ao buscar alunos.</div>';
      }
    };

    if (btnBuscar && typeof BtnLoader !== 'undefined') {
      await BtnLoader.executar(btnBuscar, executarPesquisa, 'Buscando...');
    } else {
      await executarPesquisa();
    }
  }




  function selecionarAluno(indice) {
    const aluno = resultadosBuscaAlunos.at(indice);
    if (!aluno) return;

    const jaExiste = alunosSelecionados.some(a => String(a.matricula) === String(aluno.matricula));
    if (jaExiste) {
      if (typeof Toast !== 'undefined') Toast.aviso('Já incluído', `${aluno.nome} já está na lista desta ocorrência.`);
      return;
    }

    alunosSelecionados.push({
      matricula: aluno.matricula || '',
      nome: aluno.nome || '',
      serie: aluno.serie || '',
      turma: aluno.turma || '',
      turno: aluno.turno || ''
    });

    renderizarChipsAlunos();

    const inputBusca = document.getElementById('ocorrencia-busca-aluno');
    if (inputBusca) {
      inputBusca.value = '';
      inputBusca.focus();
    }

    const containerResultados = document.getElementById('ocorrencia-resultados-alunos');
    if (containerResultados) {
      containerResultados.style.display = 'none';
      containerResultados.innerHTML = '';
    }
  }

  function removerAlunoChip(indice) {
    const veioDaFicha = sessionStorage.getItem('erp_ocorrencia_origem_ficha') === '1';
    if (veioDaFicha && indice === 0) {
      if (typeof Toast !== 'undefined') {
        Toast.aviso('Aluno Vinculado', 'O estudante principal não pode ser removido nesta ficha.');
      }
      return;
    }

    alunosSelecionados.splice(indice, 1);
    renderizarChipsAlunos();
  }

  function renderizarChipsAlunos() {
    const container = document.getElementById('ocorrencia-alunos-chips');
    const contador = document.getElementById('ocorrencia-qtd-chips');

    if (contador) contador.textContent = alunosSelecionados.length;
    if (!container) return;

    if (!alunosSelecionados.length) {
      container.innerHTML = '<span style="color:var(--erp-muted); font-size:0.86rem;">Nenhum aluno selecionado. O 1º adicionado será o aluno principal e os demais serão envolvidos.</span>';
      return;
    }

    const veioDaFicha = sessionStorage.getItem('erp_ocorrencia_origem_ficha') === '1';

    container.innerHTML = alunosSelecionados.map((a, idx) => {
      const isPrincipal = idx === 0;
      const bloquearRemocao = isPrincipal && veioDaFicha;
      const detalhe = [a.serie, a.turma, a.turno].filter(Boolean).join('/');
      const infoExtra = [a.matricula, detalhe].filter(Boolean).join(' • ');

      const badgeRole = isPrincipal
        ? '<span style="background:var(--erp-primary); color:#fff; font-size:0.7rem; padding:2px 7px; border-radius:99px; text-transform:uppercase; letter-spacing:0.3px;">Principal</span>'
        : '<span style="background:rgba(100,116,139,0.2); color:var(--erp-text); font-size:0.7rem; padding:2px 7px; border-radius:99px; text-transform:uppercase; letter-spacing:0.3px;">Envolvido</span>';

      const acaoChip = bloquearRemocao
        ? '<span title="Estudante vinculado a esta ficha" style="font-size:0.8rem; opacity:0.75; margin-left:2px;">🔒</span>'
        : `<button
            type="button"
            onclick="OcorrenciasPage.removerAlunoChip(${idx})"
            title="Remover aluno"
            style="background:none; border:none; color:inherit; cursor:pointer; font-weight:700; font-size:0.95rem; padding:0 2px; line-height:1;"
          >✕</button>`;

      return `
        <span style="display:inline-flex; align-items:center; gap:8px; padding:6px 12px; border-radius:99px; background:${isPrincipal ? 'rgba(59,130,246,0.14)' : 'var(--erp-surface)'}; color:${isPrincipal ? 'var(--erp-primary)' : 'var(--erp-text)'}; border:1px solid ${isPrincipal ? 'rgba(59,130,246,0.35)' : 'var(--erp-border)'}; font-size:0.84rem; font-weight:600;">
          ${badgeRole}
          <span>${escapeHTML(a.nome)} ${infoExtra ? `<small style="opacity:0.8;">(${escapeHTML(infoExtra)})</small>` : ''}</span>
          ${acaoChip}
        </span>
      `;
    }).join('');
  }

  function definirAlunoPrincipal(aluno) {
    if (!aluno || !aluno.nome) return;
    alunosSelecionados = [{
      matricula: aluno.matricula || '',
      nome: aluno.nome || '',
      serie: aluno.serie || '',
      turma: aluno.turma || '',
      turno: aluno.turno || ''
    }];
    renderizarChipsAlunos();
  }
  async function carregarLista(forcar = false, isManual = false) {
    if (forcar) cachePaginas = {};
    if (!document.getElementById('ocorrencia-tbody')) return;

    if (!forcar && cachePaginas[paginaAtual]) {
      const emCache = cachePaginas[paginaAtual];
      ocorrenciasPagina = emCache.data;
      totalRegistros = emCache.total;
      totalPaginas = emCache.totalPaginas;
      renderizarTabela();
      return;
    }

    const isPrimeiroAcesso = !carregamentoInicialFeito;

    // 1. Overlay bloqueia a tela APENAS no primeiro acesso (F5)
    if (isPrimeiroAcesso && typeof LoadingOverlay !== 'undefined') {
      LoadingOverlay.mostrar('Carregando ocorrências...');
    }

    // 2. ButtonManager trava e anima o botão APENAS no clique manual em "Atualizar"
    if (isManual && typeof ButtonManager !== 'undefined') {
      ButtonManager.loading('btn-occ-atualizar', 'Atualizando...');
    }

    // 3. Skeleton sempre aparece na tabela enquanto busca os dados
    if (typeof TableSkeleton !== 'undefined') {
      TableSkeleton.render('ocorrencia-tbody', itensPorPagina || 10, ['short', 'text', 'text', 'short', 'short', 'short', 'short', 'badge', 'badge', 'actions']);
    }

    const busca = (document.getElementById('ocorrencia-filtro-busca')?.value || '').trim();
    const turno = (document.getElementById('ocorrencia-filtro-turno')?.value || '').trim();
    const tipo = (document.getElementById('ocorrencia-filtro-tipo')?.value || '').trim();
    const gravidade = (document.getElementById('ocorrencia-filtro-gravidade')?.value || '').trim();
    const status = (document.getElementById('ocorrencia-filtro-status')?.value || '').trim();

    try {
      const res = await erpApiGet({
        recurso: 'ocorrencias',
        pagina: paginaAtual,
        itensPorPagina,
        busca,
        turno,
        tipo,
        gravidade,
        status
      });

      if (!res.success) {
        if (!res.authError && !res.accessDenied) {
          if (typeof Toast !== 'undefined') Toast.erro('Erro ao Listar', res.error || 'Falha ao carregar ocorrências.');
          else await ModalAlert.erro('Erro ao Listar', res.error || 'Falha ao carregar ocorrências.');
        }
        if (isManual && typeof ButtonManager !== 'undefined') {
          ButtonManager.feedback('btn-occ-atualizar', { tipo: 'error', texto: 'Falhou', duracao: 1600 });
        }
        return;
      }

      ocorrenciasPagina = res.data || [];
      totalRegistros = res.total ?? ocorrenciasPagina.length;
      paginaAtual = res.paginaAtual || 1;
      totalPaginas = res.totalPaginas || 1;

      cachePaginas[paginaAtual] = { data: ocorrenciasPagina, total: totalRegistros, totalPaginas };
      renderizarTabela();

      ButtonManager.reset('btn-occ-atualizar');

    } catch (err) {
      if (typeof Toast !== 'undefined') Toast.erro('Erro de Conexão', err.message || 'Não foi possível buscar as ocorrências.');
      else await ModalAlert.erro('Erro de Conexão', err.message || 'Não foi possível buscar as ocorrências.');

      if (isManual && typeof ButtonManager !== 'undefined') {
        ButtonManager.feedback('btn-occ-atualizar', {
          tipo: 'error',
          texto: 'Falhou',
          duracao: 1600
        });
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





  function formatarDataBR(dataISO) {
    if (!dataISO) return '-';
    const partes = String(dataISO).split('T').at(0).split('-');
    if (partes.length === 3) return `${partes.at(2)}/${partes.at(1)}/${partes.at(0)}`;
    return dataISO;
  }

  function renderizarBadgeGravidade(gravidade) {
    const g = String(gravidade || '').toLowerCase();
    let bg = 'rgba(100,116,139,0.16)';
    let color = '#64748b';

    if (g === 'leve') {
      bg = 'rgba(245,158,11,0.16)';
      color = '#d97706';
    } else if (g === 'média' || g === 'media') {
      bg = 'rgba(249,115,22,0.16)';
      color = '#ea580c';
    } else if (g === 'grave') {
      bg = 'rgba(239,68,68,0.16)';
      color = '#dc2626';
    } else if (g === 'positiva') {
      bg = 'rgba(16,185,129,0.16)';
      color = '#059669';
    }

    return `<span class="erp-badge" style="background:${bg}; color:${color};">${escapeHTML(gravidade || '-')}</span>`;
  }

  function renderizarBadgeStatus(status) {
    const s = String(status || '').toLowerCase();
    const labels = {
      aberta: 'Aberta',
      em_acompanhamento: 'Em Acompanhamento',
      resolvida: 'Resolvida'
    };
    const classe = s === 'resolvida' ? 'ativo' : 'inativo';
    return `<span class="erp-badge ${classe}">${escapeHTML(labels[s] || status || '-')}</span>`;
  }

  function renderizarTabela() {
    const tbody = document.getElementById('ocorrencia-tbody');
    if (!tbody) return;

    if (!ocorrenciasPagina.length) {
      tbody.innerHTML = '<tr><td colspan="10" style="text-align:center; color:var(--erp-muted);">Nenhuma ocorrência encontrada.</td></tr>';
    } else {
      tbody.innerHTML = ocorrenciasPagina.map((o, idx) => {
        const nomeSeguro = String(o.aluno_nome || '').replace(/'/g, "\\'");
        const envolvidosTexto = String(o.envolvidos || '').trim();

        return `
          <tr
            onclick="OcorrenciasPage.imprimirTermo(${idx})"
            title="Clique na linha para imprimir o Termo de Ocorrência"
            style="cursor:pointer; transition:background 0.15s;"
            onmouseover="this.style.background='var(--erp-control-bg)'"
            onmouseout="this.style.background='transparent'"
          >
            <td style="white-space:nowrap;">${formatarDataBR(o.data_ocorrencia)}</td>
            <td style="min-width: 240px; max-width: 320px; white-space: normal;">
              <strong style="display: block; line-height: 1.35;">
                ${escapeHTML(o.aluno_nome || '-')}
              </strong>
              <small style="display: block; margin-top: 2px; color: var(--erp-muted);">
                Mat: ${escapeHTML(o.matricula || '-')}
              </small>
            </td>
            <td style="min-width: 240px; max-width: 320px; white-space: normal;">
              ${envolvidosTexto ? escapeHTML(envolvidosTexto) : '<span style="color:var(--erp-muted); font-size:0.85rem;">Nenhum</span>'}
            </td>
            <td>${escapeHTML(o.serie || '-')}</td>
            <td>${escapeHTML(o.turma || '-')}</td>
            <td>${escapeHTML(o.turno || '-')}</td>
            <td>${escapeHTML(o.tipo || '-')}</td>
            <td>${renderizarBadgeGravidade(o.gravidade)}</td>
            <td>${renderizarBadgeStatus(o.status)}</td>
            <td style="text-align:right; white-space:nowrap;">
              <button type="button" class="erp-btn sm edit" onclick="event.stopPropagation(); OcorrenciasPage.editar('${escapeHTML(o.id)}')">Editar</button>
              <button type="button" class="erp-btn sm danger" onclick="event.stopPropagation(); OcorrenciasPage.excluir('${escapeHTML(o.id)}', '${nomeSeguro}')">Excluir</button>
            </td>
          </tr>
        `;
      }).join('');
    }

    const inicio = (paginaAtual - 1) * itensPorPagina;
    const de = totalRegistros === 0 ? 0 : inicio + 1;
    const ate = Math.min(inicio + ocorrenciasPagina.length, totalRegistros);

    const infoEl = document.getElementById('ocorrencia-paginacao-info');
    if (infoEl) infoEl.textContent = `Exibindo ${de}–${ate} de ${totalRegistros} registros`;

    const pagEl = document.getElementById('ocorrencia-pagina-atual');
    if (pagEl) pagEl.textContent = `Página ${paginaAtual} de ${totalPaginas}`;

    ['ocorrencia-btn-first', 'ocorrencia-btn-prev'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.disabled = paginaAtual <= 1;
    });
    ['ocorrencia-btn-next', 'ocorrencia-btn-last'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.disabled = paginaAtual >= totalPaginas;
    });
  }

  function aplicarFiltros() {
    paginaAtual = 1;
    carregarLista(true);
  }

  function limparFiltros() {
    ['ocorrencia-filtro-busca', 'ocorrencia-filtro-turno', 'ocorrencia-filtro-tipo', 'ocorrencia-filtro-gravidade', 'ocorrencia-filtro-status']
      .forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
      });
    paginaAtual = 1;
    carregarLista(true);
  }

  function alterarTamanhoPagina() {
    itensPorPagina = Number(document.getElementById('ocorrencia-itens-pagina')?.value || 10);
    paginaAtual = 1;
    carregarLista(true);
  }

  function mudarPagina(nova) {
    if (nova < 1 || nova > totalPaginas || nova === paginaAtual) return;
    paginaAtual = nova;
    carregarLista(false);
  }

  async function abrirModal(ocorrencia = null) {
    let modal = document.getElementById('modal-ocorrencia');
    if (!modal) {
      try {
        const resp = await fetch('../pages/modals/modal-ocorrencia.html');
        if (!resp.ok) throw new Error('Falha ao carregar o modal de ocorrências.');
        const htmlTexto = await resp.text();

        const parser = new DOMParser();
        const doc = parser.parseFromString(htmlTexto, 'text/html');
        modal = doc.getElementById('modal-ocorrencia');

        if (modal) {
          document.body.appendChild(modal);
        }
      } catch (err) {
        if (typeof Toast !== 'undefined') {
          Toast.erro('Erro', 'Não foi possível abrir o formulário de ocorrência.');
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

    document.getElementById('form-ocorrencia').reset();
    document.getElementById('ocorrencia-id').value = ocorrencia?.id || '';
    document.getElementById('modal-ocorrencia-titulo').textContent = ocorrencia ? 'Editar Ocorrência' : 'Nova Ocorrência';

    const containerResultados = document.getElementById('ocorrencia-resultados-alunos');
    if (containerResultados) {
      containerResultados.style.display = 'none';
      containerResultados.innerHTML = '';
    }

    const campoBusca = document.getElementById('ocorrencia-busca-aluno');
    const btnBuscar = document.getElementById('btn-buscar-aluno-ocorrencia');
    if (campoBusca) {
      campoBusca.value = '';
      campoBusca.disabled = false;
    }
    if (btnBuscar) btnBuscar.disabled = false;

    if (ocorrencia) {
      alunosSelecionados = [];

      if (ocorrencia.aluno_nome) {
        alunosSelecionados.push({
          matricula: ocorrencia.matricula || '',
          nome: ocorrencia.aluno_nome,
          serie: ocorrencia.serie || '',
          turma: ocorrencia.turma || '',
          turno: ocorrencia.turno || ''
        });
      }

      const listaEnvolvidos = String(ocorrencia.envolvidos || '')
        .split(',')
        .map(item => item.trim())
        .filter(Boolean);

      listaEnvolvidos.forEach(item => {
        const match = item.match(/^(.*?)\s*\(([^)]+)\)$/);
        if (match) {
          alunosSelecionados.push({ nome: match.at(1).trim(), matricula: match.at(2).trim(), serie: '', turma: '', turno: '' });
        } else {
          alunosSelecionados.push({ nome: item, matricula: '', serie: '', turma: '', turno: '' });
        }
      });

      document.getElementById('ocorrencia-data').value = String(ocorrencia.data_ocorrencia || '').split('T').at(0);
      document.getElementById('ocorrencia-tipo').value = ocorrencia.tipo || 'Disciplinar';
      document.getElementById('ocorrencia-gravidade').value = ocorrencia.gravidade || 'Leve';
      document.getElementById('ocorrencia-notificado').value = ocorrencia.responsavel_notificado || 'Não';
      document.getElementById('ocorrencia-status').value = ocorrencia.status || 'aberta';
      document.getElementById('ocorrencia-descricao').value = ocorrencia.descricao || '';
    } else {
      alunosSelecionados = [];
      const hoje = new Date().toISOString().split('T').at(0);
      document.getElementById('ocorrencia-data').value = hoje;
    }

    renderizarChipsAlunos();

    modal.style.display = 'flex';
    requestAnimationFrame(() => {
      modal.classList.add('show');
    });
  }
  function fecharModal(limparOrigem = true) {
    const modal = document.getElementById('modal-ocorrencia');
    if (!modal) return;

    if (limparOrigem) {
      sessionStorage.removeItem('erp_ocorrencia_origem_ficha');
    }
    modal.classList.remove('show');
    setTimeout(() => {
      modal.style.display = 'none';
    }, 250);
  }

  function editar(id) {
    const ocorrencia = ocorrenciasPagina.find(o => String(o.id) === String(id));
    if (ocorrencia) abrirModal(ocorrencia);
  }

  async function salvar(event) {
    event.preventDefault();
    if (salvandoEmAndamento) return;

    if (!alunosSelecionados.length) {
      if (typeof Toast !== 'undefined') Toast.aviso('Aluno Obrigatório', 'Adicione pelo menos um aluno antes de salvar.');
      else await ModalAlert.erro('Aluno Obrigatório', 'Adicione pelo menos um aluno antes de salvar.');
      document.getElementById('ocorrencia-busca-aluno')?.focus();
      return;
    }

    salvandoEmAndamento = true;

    const alunoPrincipal = alunosSelecionados.at(0);
    const demaisEnvolvidos = alunosSelecionados
      .slice(1)
      .map(a => (a.matricula ? `${a.nome} (${a.matricula})` : a.nome))
      .join(', ');

    const id = document.getElementById('ocorrencia-id').value;
    const payload = {
      acao: id ? 'editar_ocorrencia' : 'criar_ocorrencia',
      id,
      matricula: alunoPrincipal.matricula || '',
      aluno_nome: alunoPrincipal.nome || '',
      envolvidos: demaisEnvolvidos,
      serie: alunoPrincipal.serie || '',
      turma: alunoPrincipal.turma || '',
      turno: alunoPrincipal.turno || '',
      data_ocorrencia: document.getElementById('ocorrencia-data').value,
      tipo: document.getElementById('ocorrencia-tipo').value,
      gravidade: document.getElementById('ocorrencia-gravidade').value,
      responsavel_notificado: document.getElementById('ocorrencia-notificado').value,
      status: document.getElementById('ocorrencia-status').value,
      descricao: document.getElementById('ocorrencia-descricao').value.trim()
    };

    const naTelaDaFicha =
      sessionStorage.getItem('erp_ocorrencia_origem_ficha') === '1' ||
      Boolean(document.getElementById('ficha-ocorrencias-tbody'));

    fecharModal(false);

    const btnSalvar = document.getElementById('ocorrencia-btn-salvar');
    const executarSalvamento = async () => {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.mostrar('Salvando ocorrência...');
      try {
        const res = await erpApiPost(payload);
        if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

        if (!res.success) {
          if (typeof Toast !== 'undefined') Toast.erro('Erro ao Salvar', res.error || 'Não foi possível salvar a ocorrência.');
          else await ModalAlert.erro('Erro ao Salvar', res.error || 'Não foi possível salvar a ocorrência.');
          const modal = document.getElementById('modal-ocorrencia');
          if (modal) {
            modal.style.display = 'flex';
            requestAnimationFrame(() => modal.classList.add('show'));
          }
          return;
        }

        sessionStorage.removeItem('erp_ocorrencia_origem_ficha');

        if (naTelaDaFicha) {
          if (typeof FichaAlunoPage !== 'undefined' && typeof FichaAlunoPage.recarregarHistorico === 'function') {
            await FichaAlunoPage.recarregarHistorico();
          }
        } else {
          await carregarLista(true);
        }

        if (typeof Toast !== 'undefined') Toast.sucesso('Sucesso', res.message || 'Ocorrência salva com sucesso!');
        else await ModalAlert.sucesso('Sucesso', res.message);
      } catch (err) {
        if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
        if (typeof Toast !== 'undefined') Toast.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
        else await ModalAlert.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
      } finally {
        salvandoEmAndamento = false;
      }
    };

    if (btnSalvar && typeof BtnLoader !== 'undefined') {
      await BtnLoader.executar(btnSalvar, executarSalvamento, 'Salvando...');
    } else {
      await executarSalvamento();
    }
  }

  async function excluir(id, alunoNome) {
    const ok = await ModalAlert.confirmar(
      'Excluir Ocorrência',
      `Deseja realmente excluir esta ocorrência de "${alunoNome}"?`,
      'Sim, excluir',
      'Cancelar'
    );
    if (!ok) return;

    if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.mostrar('Excluindo ocorrência...');
    try {
      const res = await erpApiPost({ acao: 'excluir_ocorrencia', id });
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

      if (!res.success) {
        if (typeof Toast !== 'undefined') Toast.erro('Erro ao Excluir', res.error || 'Não foi possível excluir.');
        else await ModalAlert.erro('Erro ao Excluir', res.error || 'Não foi possível excluir.');
        return;
      }

      await carregarLista(true);
      if (typeof Toast !== 'undefined') Toast.sucesso('Excluída', res.message || 'Ocorrência removida.');
      else await ModalAlert.sucesso('Excluída', res.message);
    } catch (err) {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      if (typeof Toast !== 'undefined') Toast.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
      else await ModalAlert.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
    }
  }

  async function imprimirTermo(indice) {
    const pos = Number(indice);
    if (Number.isNaN(pos) || pos < 0 || pos >= ocorrenciasPagina.length) return;

    const ocorrencia = ocorrenciasPagina.at(pos);
    if (!ocorrencia) return;

    let dadosEscola = null;
    try {
      const cacheCfg = localStorage.getItem('erp_escola');
      if (cacheCfg) {
        dadosEscola = JSON.parse(cacheCfg);
      } else {
        const resCfg = await erpApiGet({ recurso: 'escola' });
        if (resCfg && resCfg.success && resCfg.data) {
          dadosEscola = resCfg.data;
          localStorage.setItem('erp_escola', JSON.stringify(dadosEscola));
        }
      }
    } catch (e) {
      dadosEscola = null;
    }

    localStorage.setItem('erp_print_ocorrencia_payload', JSON.stringify({
      ocorrencia,
      escola: dadosEscola
    }));

    const largura = window.screen.availWidth || 1280;
    const altura = window.screen.availHeight || 800;
    const janela = window.open(
      `../pages/imprimir-ocorrencia.html?t=${Date.now()}`,
      '_blank',
      `width=${largura},height=${altura},top=0,left=0,scrollbars=yes,resizable=yes`
    );

    if (janela) {
      janela.moveTo(0, 0);
      janela.resizeTo(largura, altura);
    }
  }

  return {
    init,
    buscarAlunos,
    selecionarAluno,
    removerAlunoChip,
    carregarLista,
    aplicarFiltros,
    limparFiltros,
    alterarTamanhoPagina,
    mudarPagina,
    abrirModal,
    fecharModal,
    editar,
    salvar,
    excluir,
    definirAlunoPrincipal,
    imprimirTermo
  };
})();
