const FichaAlunoPage = (() => {
  let alunoAtual = null;
  let ocorrenciasAluno = [];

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

    // 1. Lê o aluno exato salvo no clique da tabela
    const salvoRaw = sessionStorage.getItem('erp_ficha_aluno_dados');
    if (salvoRaw) {
      try {
        alunoAtual = JSON.parse(salvoRaw);
      } catch (e) {
        alunoAtual = null;
      }
    }


    // 2. Se não houver no sessionStorage (ex: usuário atualizou a página com F5), busca pelo ID da URL
    const idUrl = obterIdDaUrl();
    if (!alunoAtual || (idUrl && String(alunoAtual.id) !== String(idUrl))) {
      if (!idUrl) {
        window.location.hash = '#alunos';
        return;
      }

      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.mostrar('Carregando ficha...');
      try {
        const resAlunos = await erpApiGet({ recurso: 'alunos', pagina: 1, itensPorPagina: 500 });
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

    // Preenche a tela e carrega as ocorrências
    preencherDadosCadastrais(alunoAtual);
    await carregarOcorrenciasDoAluno(alunoAtual);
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
    document.getElementById('ficha-curso').textContent = a.curso || 'Não informado';
    document.getElementById('ficha-serie-turma').textContent = serieTurma;
    document.getElementById('ficha-turno').textContent = a.turno || 'Não informado';
    document.getElementById('ficha-telefone').textContent = a.telefone || 'Não informado';
    document.getElementById('ficha-email').textContent = a.email || 'Não informado';

    const btnWhats = document.getElementById('ficha-btn-whatsapp');
    const foneLimpo = String(a.telefone || '').replace(/\D/g, '');
    if (btnWhats) btnWhats.style.display = foneLimpo.length >= 10 ? 'inline-flex' : 'none';
  }

  async function carregarOcorrenciasDoAluno(aluno) {
    const tbody = document.getElementById('ficha-ocorrencias-tbody');
    const resumoEl = document.getElementById('ficha-resumo-ocorrencias');
    if (!tbody) return;

    if (typeof TableSkeleton !== 'undefined') {
      TableSkeleton.render('ficha-ocorrencias-tbody', 1, ['short', 'badge', 'short', 'badge', 'text', 'short', 'badge']);
    } else {
      tbody.innerHTML = Array.from({ length: 4 }).map(() => `
        <tr>
          <td><div class="skeleton-box" style="height:14px; width:75px; border-radius:4px; background:var(--erp-border); opacity:0.5;"></div></td>
          <td><div class="skeleton-box" style="height:20px; width:70px; border-radius:99px; background:var(--erp-border); opacity:0.5;"></div></td>
          <td><div class="skeleton-box" style="height:14px; width:90px; border-radius:4px; background:var(--erp-border); opacity:0.5;"></div></td>
          <td><div class="skeleton-box" style="height:20px; width:60px; border-radius:99px; background:var(--erp-border); opacity:0.5;"></div></td>
          <td><div class="skeleton-box" style="height:14px; width:100%; border-radius:4px; background:var(--erp-border); opacity:0.5;"></div></td>
          <td><div class="skeleton-box" style="height:14px; width:40px; border-radius:4px; background:var(--erp-border); opacity:0.5;"></div></td>
          <td><div class="skeleton-box" style="height:20px; width:75px; border-radius:99px; background:var(--erp-border); opacity:0.5;"></div></td>
        </tr>
      `).join('');
    }


    try {
      const matAluno = String(aluno.matricula || '').trim().toLowerCase();
      const nomeAluno = String(aluno.nome || '').trim().toLowerCase();
      const res = await erpApiGet({ recurso: 'ocorrencias', pagina: 1, itensPorPagina: 500 });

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

      tbody.innerHTML = lista.map((o) => {

        const [ano, mes, dia] = String(o.data_ocorrencia || '').split('T').at(0).split('-');
        const dataBR = (ano && mes && dia) ? `${dia}/${mes}/${ano}` : (o.data_ocorrencia || '-');

        const ehPrincipal = (matAluno && String(o.matricula || '').trim().toLowerCase() === matAluno) ||
                            (nomeAluno && String(o.aluno_nome || '').trim().toLowerCase() === nomeAluno);

        const badgePapel = ehPrincipal
          ? '<span class="erp-badge" style="background:rgba(37,99,235,0.14); color:var(--erp-primary);">Principal</span>'
          : '<span class="erp-badge" style="background:rgba(245,158,11,0.16); color:#d97706;">Envolvido</span>';

        const statusBadge = String(o.status).toLowerCase() === 'resolvida' ? 'ativo' : 'inativo';

        return `
          <tr>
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

    async function novaOcorrencia() {
    if (!alunoAtual) return;

    // Se o modal de ocorrências ainda não estiver na tela, busca apenas o HTML do modal
    if (!document.getElementById('modal-ocorrencia')) {
      try {
        const resp = await fetch('../pages/ocorrencias.html');
        if (!resp.ok) throw new Error('Falha ao carregar modal de ocorrências.');
        const htmlTexto = await resp.text();

        const parser = new DOMParser();
        const doc = parser.parseFromString(htmlTexto, 'text/html');
        const modalEl = doc.getElementById('modal-ocorrencia');

        if (modalEl) {
          document.body.appendChild(modalEl);
        }
      } catch (err) {
        if (typeof Toast !== 'undefined') Toast.erro('Erro', 'Não foi possível abrir o formulário de ocorrência.');
        return;
      }
    }

    // Marca que o modal foi aberto a partir da Ficha do Estudante
    sessionStorage.setItem('erp_ocorrencia_origem_ficha', '1');

    // Abre o modal e já insere o estudante atual como chip Principal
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

  async function recarregarHistorico() {
    if (alunoAtual) {
      await carregarOcorrenciasDoAluno(alunoAtual);
    }
  }

  function abrirWhatsApp() {
    if (!alunoAtual?.telefone) return;
    let fone = String(alunoAtual.telefone).replace(/\D/g, '');
    if (fone.length === 10 || fone.length === 11) fone = '55' + fone;
    window.open(`https://wa.me{fone}`, '_blank');
  }

  async function editarCadastro() {
    if (!alunoAtual) return;

    // 1. Se o modal de aluno ainda não estiver no DOM, busca apenas o #modal-aluno do alunos.html
    if (!document.getElementById('modal-aluno')) {
      try {
        const resp = await fetch('../pages/alunos.html');
        if (!resp.ok) throw new Error('Falha ao carregar formulário de aluno.');
        const htmlTexto = await resp.text();

        const parser = new DOMParser();
        const doc = parser.parseFromString(htmlTexto, 'text/html');
        const modalEl = doc.getElementById('modal-aluno');

        if (modalEl) {
          document.body.appendChild(modalEl);
        }
      } catch (err) {
        if (typeof Toast !== 'undefined') Toast.erro('Erro', 'Não foi possível abrir o formulário de edição.');
        return;
      }
    }

    // 2. Abre o modal de edição preenchido com os dados do estudante atual
    if (typeof AlunosPage !== 'undefined') {
      AlunosPage.abrirModal(alunoAtual);
    }
  }

  function atualizarDadosNaTela(dadosAtualizados) {
    if (!dadosAtualizados) return;
    alunoAtual = { ...alunoAtual, ...dadosAtualizados };
    sessionStorage.setItem('erp_ficha_aluno_dados', JSON.stringify(alunoAtual));
    preencherDadosCadastrais(alunoAtual);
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


  return { 
    init, 
    abrirWhatsApp, 
    editarCadastro, 
    imprimir,
    novaOcorrencia,
    recarregarHistorico,
    atualizarDadosNaTela
  };
})();
