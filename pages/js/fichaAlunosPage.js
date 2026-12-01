const FichaAlunoPage = (() => {
  let alunoAtual = null;
  let ocorrenciasAluno = [];
  let atendimentosAluno = [];

  function escapeHTML(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function gerarIniciais(nome) {
    const palavras = String(nome || 'AL').trim().split(/\s+/);
    const primeiraPalavra = palavras.at(0) || 'A';
    const ultimaPalavra = palavras.length > 1 ? (palavras.at(-1) || '') : '';

    const primeiraLetra = primeiraPalavra.slice(0, 1);
    const segundaLetra = ultimaPalavra
      ? ultimaPalavra.slice(0, 1)
      : (primeiraPalavra.slice(1, 2) || 'L');

    return (primeiraLetra + segundaLetra).toUpperCase();
  }

  function obterIdDaUrl() {
    const hash = window.location.hash || '';
    const partes = hash.split('?');
    const queryStr = partes.length > 1 ? partes.at(1) : '';
    const params = new URLSearchParams(queryStr);
    return params.get('id') || '';
  }

  async function init() {
    alunoAtual = null;
    ocorrenciasAluno = [];
    atendimentosAluno = [];

    const btnVoltar = document.getElementById('btn-voltar-ficha');
    const origem = sessionStorage.getItem('erp_ficha_origem_rota') || 'alunos';
    if (btnVoltar) {
      btnVoltar.textContent = origem === 'secretaria' ? '← Voltar para Secretaria' : '← Voltar para Alunos';
    }


    const salvoRaw = sessionStorage.getItem('erp_ficha_aluno_dados');
    if (salvoRaw) {
      try {
        alunoAtual = JSON.parse(salvoRaw);
      } catch (e) {
        alunoAtual = null;
      }
    }

    const idUrl = obterIdDaUrl();
    if (!alunoAtual || (idUrl && String(alunoAtual.id) !== String(idUrl))) {
      if (!idUrl) {
        window.location.hash = '#alunos';
        return;
      }

      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.mostrar('Carregando ficha...');
      try {
        const resAlunos = await erpApiGet({ recurso: 'alunos', pagina: 1, itensPorPagina: 5000 });
        if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

        if (resAlunos.success) {
          alunoAtual = (resAlunos.data || []).find(a => String(a.id) === String(idUrl)) || null;
        }
      } catch (err) {
        if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      }
    }

    if (!alunoAtual) {
      if (typeof Toast !== 'undefined') Toast.aviso('Aviso', 'Estudante não localizado.');
      window.location.hash = '#alunos';
      return;
    }

    preencherDadosCadastrais(alunoAtual);
    await Promise.all([
      carregarOcorrenciasDoAluno(alunoAtual),
      verificarBuscaAtivaDoAluno(alunoAtual),
      //carregarAtendimentosDoAluno(alunoAtual)
    ]);
  }

  function preencherDadosCadastrais(a) {
    document.getElementById('ficha-avatar').textContent = gerarIniciais(a.nome);
    document.getElementById('ficha-nome').textContent = a.nome || '-';

    const badge = document.getElementById('ficha-status-badge');
    if (badge) {
      badge.textContent = a.status || 'ativo';
      badge.className = `erp-badge ${String(a.status).toLowerCase() === 'ativo' ? 'ativo' : 'inativo'}`;
    }

    const serieTurma = [a.serie, a.turma ? `Turma ${a.turma}` : ''].filter(Boolean).join(' • ') || 'Sem turma';
    document.getElementById('ficha-resumo-academico').textContent =
      `Matrícula: ${a.matricula || '-'} • ${serieTurma} • ${a.turno || 'Turno não informado'}`;

    document.getElementById('ficha-matricula').textContent = a.matricula || '-';
    document.getElementById('ficha-cpf').textContent = a.cpf || 'Não informado';
    document.getElementById('ficha-serie-turma').textContent = serieTurma;
    document.getElementById('ficha-turno').textContent = a.turno || 'Não informado';

    const telEl = document.getElementById('ficha-telefone');
    const whatsEl = document.getElementById('ficha-whatsapp');
    if (telEl) telEl.textContent = a.telefone || 'Não informado';
    if (whatsEl) whatsEl.textContent = a.whatsapp || 'Não informado';

    document.getElementById('ficha-email').textContent = a.email || 'Não informado';

       const btnWhats = document.getElementById('ficha-btn-whatsapp');
    let whatsLimpo = String(a.whatsapp || '').replace(/\D/g, '');
    if (whatsLimpo.length === 10 || whatsLimpo.length === 11) {
      whatsLimpo = '55' + whatsLimpo;
    }

    if (btnWhats) {
      if (whatsLimpo.length >= 12) {
        btnWhats.href = `https://wa.me/${whatsLimpo}`;
        btnWhats.style.display = 'inline-flex';
      } else {
        btnWhats.style.display = 'none';
      }
    }
  }


  async function verificarBuscaAtivaDoAluno(aluno) {
    const avisoAnterior = document.getElementById('ficha-alerta-evasao');
    if (avisoAnterior) avisoAnterior.remove();

    if (!aluno || !aluno.matricula) return;

    try {
      const res = await erpApiGet({ recurso: 'frequencia', matricula: aluno.matricula });
      if (!res || !res.success || !Array.isArray(res.data) || !res.data.length) return;

      const historico = [...res.data].sort((a, b) => String(b.data || '').localeCompare(String(a.data || '')));
      let faltasSeguidas = 0;

      for (const dia of historico) {
        if (String(dia.status || '').toUpperCase() === 'F') {
          faltasSeguidas++;
        } else {
          break;
        }
      }

      if (faltasSeguidas < 3) return;

      const headerCard = document.getElementById('ficha-nome')?.closest('.erp-card');
      if (!headerCard) return;

      let fone = String(aluno.whatsapp || aluno.telefone || '').replace(/\D/g, '')
      
      if (fone.length === 10 || fone.length === 11) fone = '55' + fone;

      const msg = encodeURIComponent(
        `Olá! Somos da coordenação da escola. Notamos que o(a) estudante ${aluno.nome} acumulou ${faltasSeguidas} faltas consecutivas. Está tudo bem?`
      );



      const banner = document.createElement('div');
      banner.id = 'ficha-alerta-evasao';
      banner.className = 'erp-card';
      banner.style.cssText = 'margin-top:20px; border-left:4px solid #ef4444; background:rgba(239,68,68,0.06); display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;';
      banner.innerHTML = `
        <div>
          <strong style="color:#ef4444; font-size:0.98rem;">🚨 Alerta de Busca Ativa: ${faltasSeguidas} faltas consecutivas</strong>
          <p style="margin:3px 0 0 0; font-size:0.86rem; color:var(--erp-muted);">Este estudante atingiu o limite de ausências seguidas sem justificativa.</p>
        </div>
                ${fone.length >= 12
          ? `<a href="https://wa.me/${fone}?text=${msg}" target="_blank" class="erp-btn sm" style="display:inline-flex; align-items:center; gap:6px; background:#10b981; border-color:#10b981; color:#fff; text-decoration:none;">
              <svg xmlns="http://w3.org" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M12.031 6.172c-3.181 0-5.767 2.586-5.768 5.766-.001 1.298.38 2.27 1.019 3.287l-.582 2.128 2.182-.573c.978.58 1.911.928 3.145.929 3.178 0 5.767-2.587 5.768-5.766.001-3.187-2.575-5.77-5.764-5.771zm3.392 8.244c-.144.405-.837.774-1.17.824-.299.045-.677.063-1.092-.069-.252-.08-.575-.187-.988-.365-1.739-.751-2.874-2.502-2.961-2.617-.087-.116-.708-.94-.708-1.793s.448-1.273.607-1.446c.159-.173.346-.217.462-.217l.332.006c.106.005.249-.04.39.298.144.347.491 1.2.534 1.287.043.087.072.188.014.304-.058.116-.087.188-.173.289l-.26.304c-.087.086-.177.18-.076.354.101.174.449.741.964 1.201.662.591 1.221.774 1.394.86s.274.072.376-.043c.101-.116.433-.506.549-.68.116-.173.231-.145.39-.087s1.011.477 1.184.564.289.13.332.202c.045.072.045.419-.1.824zm-3.423-14.416c-6.627 0-12 5.373-12 12s5.373 12 12 12 12-5.373 12-12-5.373-12-12-12zm.029 18.88c-1.161 0-2.305-.292-3.318-.844l-3.677.964.984-3.595c-.607-1.052-.927-2.246-.926-3.468.001-3.825 3.113-6.937 6.937-6.937 1.856.001 3.598.723 4.907 2.034 1.31 1.311 2.031 3.054 2.03 4.908-.001 3.825-3.113 6.938-6.937 6.938z"/>
              </svg>
              Acionar Família no WhatsApp
            </a>`
          : ''}


      `;

      headerCard.insertAdjacentElement('afterend', banner);
    } catch (e) {
      // Silencioso caso a aba Frequencia ainda não tenha registros
    }
  }
  async function carregarOcorrenciasDoAluno(aluno) {
    const tbody = document.getElementById('ficha-ocorrencias-tbody');
    const resumoEl = document.getElementById('ficha-resumo-ocorrencias');
    if (!tbody) return;

    if (typeof TableSkeleton !== 'undefined') {
      TableSkeleton.render('ficha-ocorrencias-tbody', 4, ['short', 'badge', 'short', 'badge', 'text', 'short', 'badge']);
    }

    try {
      const matAluno = String(aluno.matricula || '').trim().toLowerCase();
      const nomeAluno = String(aluno.nome || '').trim().toLowerCase();
      const res = await erpApiGet({ recurso: 'ocorrencias', pagina: 1, itensPorPagina: 5000 });

      if (!res.success) {
        tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; color:#ef4444;">Erro ao carregar ocorrências.</td></tr>';
        return;
      }

      const lista = (res.data || []).filter((o) => {
        const ehPrincipal =
          (matAluno && String(o.matricula || '').trim().toLowerCase() === matAluno) ||
          (nomeAluno && String(o.aluno_nome || '').trim().toLowerCase() === nomeAluno);

        const envolvidos = String(o.envolvidos || '').toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
        const ehEnvolvido = envolvidos.some(item =>
          (matAluno && (item.includes(`(${matAluno})`) || item === matAluno)) ||
          (nomeAluno && item.includes(nomeAluno))
        );

        return ehPrincipal || ehEnvolvido;
      });

      ocorrenciasAluno = lista;

      if (resumoEl) {
        const abertas = lista.filter(o => String(o.status).toLowerCase() !== 'resolvida').length;
        resumoEl.innerHTML = `
          <span class="erp-badge" style="background:var(--erp-control-bg); color:var(--erp-text); border:1px solid var(--erp-border);">Total: <strong>${lista.length}</strong></span>
          <span class="erp-badge" style="background:rgba(239,68,68,0.14); color:#ef4444;">Abertas: <strong>${abertas}</strong></span>
        `;
      }

      if (!lista.length) {
        tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; color:var(--erp-muted); padding:20px;">Nenhuma ocorrência registrada.</td></tr>';
        return;
      }

      tbody.innerHTML = lista.map((o, idx) => {
        const [ano, mes, dia] = String(o.data_ocorrencia || '').split('T').at(0).split('-');
        const dataBR = (ano && mes && dia) ? `${dia}/${mes}/${ano}` : (o.data_ocorrencia || '-');

        const ehPrincipal =
          (matAluno && String(o.matricula || '').trim().toLowerCase() === matAluno) ||
          (nomeAluno && String(o.aluno_nome || '').trim().toLowerCase() === nomeAluno);

        const badgePapel = ehPrincipal
          ? '<span class="erp-badge" style="background:rgba(37,99,235,0.14); color:var(--erp-primary);">Principal</span>'
          : '<span class="erp-badge" style="background:rgba(245,158,11,0.16); color:#d97706;">Envolvido</span>';

        const statusBadge = String(o.status).toLowerCase() === 'resolvida' ? 'ativo' : 'inativo';

        return `
          <tr
            onclick="FichaAlunoPage.editarOcorrencia(${idx})"
            title="Clique para editar esta ocorrência"
            style="cursor:pointer; transition:background 0.15s;"
            onmouseover="this.style.background='var(--erp-control-bg)'"
            onmouseout="this.style.background='transparent'"
          >
            <td style="white-space:nowrap;">${dataBR}</td>
            <td>${badgePapel}</td>
            <td><strong>${escapeHTML(o.tipo || '-')}</strong></td>
            <td>${escapeHTML(o.gravidade || '-')}</td>
            <td style="max-width:340px; white-space:normal;">${escapeHTML(o.descricao || '-')}</td>
            <td>${escapeHTML(o.responsavel_notificado || 'Não')}</td>
            <td><span class="erp-badge ${statusBadge}">${escapeHTML(o.status || '-')}</span></td>
          </tr>
        `;
      }).join('');
    } catch (err) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; color:#ef4444;">Falha de conexão.</td></tr>';
    }
  }

    function voltarParaLista() {
    let rotaDestino = sessionStorage.getItem('erp_ficha_origem_rota') || 'alunos';
    try {
      const estadoRaw = sessionStorage.getItem('erp_alunos_estado_lista');
      if (estadoRaw) {
        const estado = JSON.parse(estadoRaw);
        if (estado.origemRota) rotaDestino = estado.origemRota;
      }
    } catch (e) {}

    sessionStorage.removeItem('erp_ficha_origem_rota');
    window.location.hash = `#${rotaDestino}`;
  }



  async function carregarModalExterno(idModal, caminhoArquivo) {
    let modal = document.getElementById(idModal);
    if (modal) return modal;

    try {
      const resp = await fetch(caminhoArquivo);
      if (!resp.ok) throw new Error(`Falha ao carregar ${caminhoArquivo}`);
      const htmlTexto = await resp.text();

      const parser = new DOMParser();
      const doc = parser.parseFromString(htmlTexto, 'text/html');
      modal = doc.getElementById(idModal);

      if (modal) {
        document.body.appendChild(modal);
      }
      return modal;
        } catch (err) {
      if (typeof Toast !== 'undefined') {
        Toast.erro('Erro', `Não foi possível carregar o formulário solicitado. (${err.message || err})`);
      }
      return null;
    }

  }

  async function novaOcorrencia() {
    if (!alunoAtual) return;

    const modal = await carregarModalExterno('modal-ocorrencia', '../pages/modals/modal-ocorrencia.html');
    if (!modal) return;

    sessionStorage.setItem('erp_ocorrencia_origem_ficha', '1');

    if (typeof OcorrenciasPage !== 'undefined') {
      OcorrenciasPage.abrirModal();
      OcorrenciasPage.definirAlunoPrincipal({
        matricula: alunoAtual.matricula || '',
        nome: alunoAtual.nome || '',
        serie: alunoAtual.serie || '',
        turma: alunoAtual.turma || '',
        turno: alunoAtual.turno || ''
      });
    }
  }

  async function editarOcorrencia(indice) {
    const ocorrencia = ocorrenciasAluno.at(Number(indice));
    if (!ocorrencia) return;

    const modal = await carregarModalExterno('modal-ocorrencia', '../pages/modals/modal-ocorrencia.html');
    if (!modal) return;

    sessionStorage.setItem('erp_ocorrencia_origem_ficha', '1');

    if (typeof OcorrenciasPage !== 'undefined') {
      OcorrenciasPage.abrirModal(ocorrencia);
    }
  }

  async function recarregarHistorico() {
    if (alunoAtual) {
      await carregarOcorrenciasDoAluno(alunoAtual);
    }
  }

  function abrirWhatsApp() {
    const numeroBase = alunoAtual?.whatsapp || alunoAtual?.telefone;
    if (!numeroBase) return;

    let fone = String(numeroBase).replace(/\D/g, '');
    if (fone.length === 10 || fone.length === 11) {
      fone = '55' + fone;
    }

    window.open(`https://wa.me/${fone}`, '_blank');
  }


  async function editarCadastro() {
    if (!alunoAtual) return;

    const modal = await carregarModalExterno('modal-aluno', '../pages/modals/cadastro-aluno.html');
    if (!modal) return;

    if (typeof AlunosPage !== 'undefined') {
      await AlunosPage.abrirModal(alunoAtual);
    }
  }


  function atualizarDadosNaTela(dadosAtualizados) {
    if (!dadosAtualizados) return;
    alunoAtual = { ...alunoAtual, ...dadosAtualizados };
    sessionStorage.setItem('erp_ficha_aluno_dados', JSON.stringify(alunoAtual));
    preencherDadosCadastrais(alunoAtual);
  }
  async function imprimir() {
    if (!alunoAtual) return;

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

    localStorage.setItem('erp_print_ficha_payload', JSON.stringify({
      aluno: alunoAtual,
      ocorrencias: ocorrenciasAluno,
      escola: dadosEscola
    }));

    const largura = window.screen.availWidth || 1280;
    const altura = window.screen.availHeight || 800;
    const janela = window.open(
      '../pages/imprimir-ficha-aluno.html',
      '_blank',
      `width=${largura},height=${altura},top=0,left=0,scrollbars=yes,resizable=yes`
    );

    if (janela) {
      janela.moveTo(0, 0);
      janela.resizeTo(largura, altura);
    }
  }

  async function carregarAtendimentosDoAluno(aluno) {
    if (!aluno || !aluno.matricula) return;

    let secao = document.getElementById('ficha-secao-atendimentos');
    if (!secao) {
      const containerPrincipal = document.getElementById('ficha-ocorrencias-tbody')?.closest('.erp-card');
      if (!containerPrincipal) return;

      secao = document.createElement('div');
      secao.id = 'ficha-secao-atendimentos';
      secao.className = 'erp-card';
      secao.style.marginTop = '20px';

      secao.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
          <div>
            <h3 style="margin:0; font-size:1.08rem; color:var(--erp-text);">🤝 Atendimentos à Família & Encaminhamentos</h3>
            <p style="margin:2px 0 0 0; font-size:0.84rem; color:var(--erp-muted);">Clique em qualquer atendimento para imprimir a Ata de Comparecimento em A4.</p>
          </div>
          <button type="button" class="erp-btn sm" onclick="FichaAlunoPage.abrirModalAtendimento()">+ Registrar Atendimento</button>
        </div>
        <div class="erp-table-wrap">
          <table class="erp-table">
            <thead>
              <tr>
                <th>Data</th>
                <th>Canal</th>
                <th>Responsável</th>
                <th>Assunto / Encaminhamento</th>
                <th>Resumo</th>
                <th style="text-align:right;">Ações</th>
              </tr>
            </thead>
            <tbody id="ficha-atendimentos-tbody">
              <tr>
                <td colspan="6" style="text-align:center; color:var(--erp-muted);">Carregando atendimentos...</td>
              </tr>
            </tbody>
          </table>
        </div>
      `;
      containerPrincipal.insertAdjacentElement('afterend', secao);
    }

    const tbody = document.getElementById('ficha-atendimentos-tbody');
    if (!tbody) return;

    if (typeof TableSkeleton !== 'undefined') {
      TableSkeleton.render('ficha-atendimentos-tbody', 3, ['short', 'badge', 'short', 'text', 'text', 'actions']);
    }

    try {
      const res = await erpApiGet({ recurso: 'atendimentos', matricula: aluno.matricula });
      atendimentosAluno = (res && res.success && Array.isArray(res.data)) ? res.data : [];

      if (!atendimentosAluno.length) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:var(--erp-muted); padding:16px;">Nenhum atendimento registrado para este estudante.</td></tr>';
        return;
      }

      tbody.innerHTML = atendimentosAluno.map((atd, idx) => {
        const [ano, mes, dia] = String(atd.data || '').split('T').at(0).split('-');
        const dataBR = (ano && mes && dia) ? `${dia}/${mes}/${ano}` : (atd.data || '-');
        return `
          <tr
            onclick="FichaAlunoPage.imprimirAtaAtendimento(${idx})"
            title="Clique para imprimir Ata de Atendimento"
            style="cursor:pointer; transition:background 0.15s;"
            onmouseover="this.style.background='var(--erp-control-bg)'"
            onmouseout="this.style.background='transparent'"
          >
            <td style="white-space:nowrap;">${dataBR}</td>
            <td><span class="erp-badge">${escapeHTML(atd.canal || 'Presencial')}</span></td>
            <td>${escapeHTML(atd.responsavel_atendido || '-')}</td>
            <td><strong>${escapeHTML(atd.assunto || '-')}</strong><br><small style="color:var(--erp-muted);">Enc: ${escapeHTML(atd.encaminhamento || 'Nenhum')}</small></td>
            <td style="max-width:320px; white-space:normal;">${escapeHTML(atd.resumo || '-')}</td>
            <td style="text-align:right; white-space:nowrap;">
              <button type="button" class="erp-btn sm edit" onclick="event.stopPropagation(); FichaAlunoPage.editarAtendimento(${idx})">Editar</button>
            </td>
          </tr>
        `;
      }).join('');
    } catch (e) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:#ef4444; padding:16px;">Falha ao carregar atendimentos.</td></tr>';
    }
  }


  async function abrirModalAtendimento(atd = null) {
    if (!alunoAtual) return;

    const modal = await carregarModalExterno('modal-atendimento-familia', '../pages/modals/modal-atendimento.html');
    if (!modal) return;

    // 1. Mantém a caixa compacta apenas com o chip do estudante da ficha
    const boxBusca = document.getElementById('atd-box-busca-aluno');
    const inputBusca = document.getElementById('atd-input-busca-aluno');
    const wrapperInput = inputBusca?.closest('div[style*="position:relative"]');
    const listaResultados = document.getElementById('atd-resultados-alunos');
    const chipEl = document.getElementById('atd-aluno-chip');

    if (boxBusca) {
      boxBusca.style.display = 'flex';
      boxBusca.style.height = 'auto';
    }
    if (wrapperInput) wrapperInput.style.display = 'none';
    if (listaResultados) {
      listaResultados.style.display = 'none';
      listaResultados.innerHTML = '';
    }
    if (chipEl) {
      chipEl.style.marginTop = '2px';
      chipEl.innerHTML = `
        <span style="display:inline-flex; align-items:center; gap:8px; padding:5px 12px; border-radius:99px; background:rgba(37,99,235,0.14); color:var(--erp-primary); font-size:0.84rem; font-weight:600;">
          🔒 ${escapeHTML(alunoAtual.nome)} (Mat: ${escapeHTML(alunoAtual.matricula || '-')})
        </span>
      `;
    }

    // 2. Direciona o formulário e os botões para FichaAlunoPage
    const form = document.getElementById('form-atendimento-familia');
    if (form) form.onsubmit = (e) => FichaAlunoPage.salvarAtendimento(e);

    ['btn-fechar-modal-atd', 'btn-cancelar-modal-atd'].forEach(id => {
      const btn = document.getElementById(id);
      if (btn) btn.onclick = () => FichaAlunoPage.fecharModalAtendimento();
    });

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

    // 3. Preenche os dados (Novo vs Edição)
    const idInput = document.getElementById('atd-id');
    if (idInput) idInput.value = atd?.id || '';

    const tituloEl = document.getElementById('modal-atd-titulo');
    if (tituloEl) {
      tituloEl.textContent = atd ? 'Editar Atendimento à Família' : 'Registrar Atendimento à Família';
    }

    if (atd) {
      document.getElementById('atd-data').value = String(atd.data || '').split('T').at(0);
      document.getElementById('atd-canal').value = atd.canal || 'Presencial';
      document.getElementById('atd-resp').value = atd.responsavel_atendido || 'MÃE';
      document.getElementById('atd-enc').value = atd.encaminhamento || 'Nenhum';
      document.getElementById('atd-assunto').value = atd.assunto || '';
      document.getElementById('atd-resumo').value = atd.resumo || '';
    } else {
      document.getElementById('atd-data').value = new Date().toISOString().split('T').at(0);
      document.getElementById('atd-canal').value = 'Presencial';
      document.getElementById('atd-resp').value = 'MÃE';
      document.getElementById('atd-assunto').value = '';
      document.getElementById('atd-resumo').value = '';
    }

    // 4. Exibe o modal suavemente
    modal.style.display = 'flex';
    requestAnimationFrame(() => {
      modal.classList.add('show');
    });
  }





  function fecharModalAtendimento() {
    const modal = document.getElementById('modal-atendimento-familia');
    if (!modal) return;

    modal.classList.remove('show');
    setTimeout(() => {
      modal.style.display = 'none';
    }, 250);
  }


  function fecharModalAtendimento() {
    const modal = document.getElementById('modal-atendimento-familia');
    if (modal) {
      modal.classList.remove('show');
      modal.style.display = 'none';
    }
  }

  async function salvarAtendimento(event) {
    event.preventDefault();
    if (!alunoAtual) return;

    const payload = {
      acao: 'criar_atendimento',
      data: document.getElementById('atd-data').value,
      matricula: alunoAtual.matricula || '',
      aluno_nome: alunoAtual.nome || '',
      serie: alunoAtual.serie || '',
      turma: alunoAtual.turma || '',
      turno: alunoAtual.turno || '',
      canal: document.getElementById('atd-canal').value,
      responsavel_atendido: document.getElementById('atd-resp').value.trim(),
      encaminhamento: document.getElementById('atd-enc').value,
      assunto: document.getElementById('atd-assunto').value.trim(),
      resumo: document.getElementById('atd-resumo').value.trim()
    };

    fecharModalAtendimento();
    if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.mostrar('Salvando atendimento...');

    try {
      const res = await erpApiPost(payload);
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      
      if (res && res.success) {
        if (typeof Toast !== 'undefined') Toast.sucesso('Registrado', res.message);
        await carregarAtendimentosDoAluno(alunoAtual);
      } else {
        if (typeof Toast !== 'undefined') Toast.erro('Erro', res?.error || 'Falha ao salvar atendimento.');
        abrirModalAtendimento();
      }
    } catch (e) {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      if (typeof Toast !== 'undefined') Toast.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
      abrirModalAtendimento();
    }
  }

  function editarAtendimento(indice) {
    const atd = atendimentosAluno.at(Number(indice));
    if (atd) abrirModalAtendimento(atd);
  }

  function imprimirAtaAtendimento(indice) {
    const atd = atendimentosAluno.at(Number(indice));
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
    function abrirModalDeclaracao() {
    if (!alunoAtual) return;

    let modal = document.getElementById('modal-declaracao');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'modal-declaracao';
      modal.className = 'erp-modal';
      modal.style.cssText = 'display:none; position:fixed; inset:0; background:rgba(15,23,42,0.55); z-index:9999; align-items:center; justify-content:center; padding:16px;';
      modal.innerHTML = `
        <div class="erp-card" style="width:100%; max-width:480px; margin:0;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
            <h3 style="margin:0; font-size:1.15rem; color:var(--erp-text);">Emitir Declaração Escolar</h3>
            <button type="button" onclick="FichaAlunoPage.fecharModalDeclaracao()" style="background:none; border:none; font-size:1.25rem; cursor:pointer; color:var(--erp-muted);">✕</button>
          </div>
          <form onsubmit="FichaAlunoPage.emitirDeclaracao(event)">
            <div class="erp-field" style="margin-bottom:14px;">
              <label for="decl-tipo-select">Modelo de Documento *</label>
              <select id="decl-tipo-select" class="erp-select" required>
                <option value="matricula">Declaração de Matrícula</option>
                <option value="frequencia">Declaração de Frequência Escolar</option>
                <option value="transferencia">Declaração Provisória de Transferência</option>
                <option value="conclusao">Declaração de Conclusão</option>
              </select>
            </div>
            <div class="erp-field" style="margin-bottom:18px;">
              <label for="decl-obs-input">Observação Adicional (Opcional)</label>
              <textarea id="decl-obs-input" class="erp-input" rows="3" placeholder="Ex: Válida para fins de passe livre estudantil / Bolsa Família..."></textarea>
            </div>
            <div style="display:flex; justify-content:flex-end; gap:10px;">
              <button type="button" class="erp-btn secondary" onclick="FichaAlunoPage.fecharModalDeclaracao()">Cancelar</button>
              <button type="submit" class="erp-btn">🖨️ Gerar e Imprimir</button>
            </div>
          </form>
        </div>
      `;
      document.body.appendChild(modal);
    }

    const obsInput = document.getElementById('decl-obs-input');
    if (obsInput) obsInput.value = '';

    modal.style.display = 'flex';
    modal.classList.add('show');
  }

  function fecharModalDeclaracao() {
    const modal = document.getElementById('modal-declaracao');
    if (modal) {
      modal.classList.remove('show');
      modal.style.display = 'none';
    }
  }

  async function emitirDeclaracao(event) {
    event.preventDefault();
    if (!alunoAtual) return;

    const tipo = document.getElementById('decl-tipo-select')?.value || 'matricula';
    const observacao = document.getElementById('decl-obs-input')?.value.trim() || '';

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

    const emissorNome = (typeof USUARIO_ATUAL !== 'undefined' && USUARIO_ATUAL?.nome)
      ? `${USUARIO_ATUAL.nome}${USUARIO_ATUAL.cargo ? ' (' + USUARIO_ATUAL.cargo + ')' : ''}`
      : '';

    localStorage.setItem('erp_print_declaracao_payload', JSON.stringify({
      aluno: alunoAtual,
      tipo,
      observacao,
      emissor: emissorNome,
      escola: dadosEscola
    }));

    try {
      erpApiPost({
        acao: 'registrar_log',
        evento: 'EMITIR_DECLARACAO',
        status: 'SUCESSO',
        detalhes: `Declaração (${tipo}) emitida para ${alunoAtual.nome} (Mat: ${alunoAtual.matricula || '-'})`
      });
    } catch (e) {
      // Silencioso
    }

    fecharModalDeclaracao();

    const mapaArquivos = {
      matricula: '../pages/declaracao-matricula.html',
      frequencia: '../pages/declaracao-frequencia.html',
      transferencia: '../pages/declaracao-transferencia.html',
      conclusao: '../pages/declaracao-conclusao.html'
    };

    const arquivoDestino = mapaArquivos[tipo] || mapaArquivos.matricula;

    const largura = window.screen.availWidth || 1280;
    const altura = window.screen.availHeight || 800;
    const janela = window.open(
      `${arquivoDestino}?t=${Date.now()}`,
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
    abrirWhatsApp,
    editarCadastro,
    imprimir,
    novaOcorrencia,
    editarOcorrencia,
    recarregarHistorico,
    atualizarDadosNaTela,
    abrirModalAtendimento,
    fecharModalAtendimento,
    salvarAtendimento,
    editarAtendimento,
    imprimirAtaAtendimento,
    abrirModalDeclaracao,
    fecharModalDeclaracao,
    emitirDeclaracao,
    voltarParaLista
  };
})();

