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
      carregarAtendimentosDoAluno(alunoAtual)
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
    document.getElementById('ficha-curso').textContent = a.curso || 'Não informado';
    document.getElementById('ficha-serie-turma').textContent = serieTurma;
    document.getElementById('ficha-turno').textContent = a.turno || 'Não informado';
    document.getElementById('ficha-telefone').textContent = a.telefone || 'Não informado';
    document.getElementById('ficha-email').textContent = a.email || 'Não informado';

    const btnWhats = document.getElementById('ficha-btn-whatsapp');
    const foneLimpo = String(a.telefone || '').replace(/\D/g, '');
    if (btnWhats) btnWhats.style.display = foneLimpo.length >= 10 ? 'inline-flex' : 'none';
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

      let fone = String(aluno.telefone || '').replace(/\D/g, '');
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
          ? `<a href="https://wa.me{fone}?text=${msg}" target="_blank" class="erp-btn sm" style="background:#10b981; border-color:#10b981; text-decoration:none;">💬 Acionar Família no WhatsApp</a>`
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

  async function novaOcorrencia() {
    if (!alunoAtual) return;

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
    if (!alunoAtual?.telefone) return;
    if (typeof WhatsAppHelper !== 'undefined') {
      WhatsAppHelper.enviar({ aluno: alunoAtual, tipo: 'geral', registrarAtendimento: true });
      setTimeout(() => carregarAtendimentosDoAluno(alunoAtual), 1200);
      return;
    }
    let fone = String(alunoAtual.telefone).replace(/\D/g, '');
    if (fone.length === 10 || fone.length === 11) fone = '55' + fone;
    window.open(`https://wa.me{fone}`, '_blank');
  }

  async function editarCadastro() {
    if (!alunoAtual) return;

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
              </tr>
            </thead>
            <tbody id="ficha-atendimentos-tbody">
              <tr><td colspan="5" style="text-align:center; color:var(--erp-muted);">Carregando atendimentos...</td></tr>
            </tbody>
          </table>
        </div>
      `;
      containerPrincipal.insertAdjacentElement('afterend', secao);
    }

    try {
      const res = await erpApiGet({ recurso: 'atendimentos', matricula: aluno.matricula });
      atendimentosAluno = (res && res.success && Array.isArray(res.data)) ? res.data : [];
      const tbody = document.getElementById('ficha-atendimentos-tbody');
      if (!tbody) return;

      if (!atendimentosAluno.length) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color:var(--erp-muted); padding:16px;">Nenhum atendimento registrado para este estudante.</td></tr>';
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
          </tr>
        `;
      }).join('');
    } catch (e) {
      // Silencioso caso a aba Atendimentos ainda não exista
    }
  }

  function abrirModalAtendimento() {
    if (!alunoAtual) return;
    let modal = document.getElementById('modal-atendimento-familia');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'modal-atendimento-familia';
      modal.className = 'erp-modal';
      modal.style.cssText = 'display:none; position:fixed; inset:0; background:rgba(15,23,42,0.55); z-index:9999; align-items:center; justify-content:center; padding:16px;';
      modal.innerHTML = `
        <div class="erp-card" style="width:100%; max-width:560px; margin:0;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
            <h3 style="margin:0; font-size:1.15rem;">Registrar Atendimento à Família</h3>
            <button type="button" onclick="FichaAlunoPage.fecharModalAtendimento()" style="background:none; border:none; font-size:1.25rem; cursor:pointer; color:var(--erp-muted);">✕</button>
          </div>
          <form onsubmit="FichaAlunoPage.salvarAtendimento(event)">
            <div class="erp-grid-form" style="grid-template-columns:1fr 1fr;">
              <div class="erp-field"><label>Data *</label><input type="date" id="atd-data" class="erp-input" required /></div>
              <div class="erp-field"><label>Canal *</label>
                <select id="atd-canal" class="erp-select">
                  <option value="Presencial">Presencial na Escola</option>
                  <option value="WhatsApp">WhatsApp</option>
                  <option value="Ligação Telefônica">Ligação Telefônica</option>
                  <option value="Visita Domiciliar">Visita Domiciliar</option>
                </select>
              </div>
              <div class="erp-field"><label>Nome do Responsável Atendido</label><input type="text" id="atd-resp" class="erp-input" placeholder="Ex: Mãe / Pai / Avó..." /></div>
              <div class="erp-field"><label>Encaminhamento</label>
                <select id="atd-enc" class="erp-select">
                  <option value="Nenhum">Nenhum (Resolvido na escola)</option>
                  <option value="Psicólogo Escolar">Psicólogo Escolar</option>
                  <option value="Conselho Tutelar">Conselho Tutelar</option>
                  <option value="CRAS / Assistência Social">CRAS / Assistência Social</option>
                  <option value="Direção Escolar">Direção Escolar</option>
                </select>
              </div>
              <div class="erp-field" style="grid-column:1 / -1;"><label>Assunto *</label><input type="text" id="atd-assunto" class="erp-input" placeholder="Ex: Acompanhamento de frequência / Rendimento / Disciplina" required /></div>
              <div class="erp-field" style="grid-column:1 / -1;"><label>Resumo e Combinados *</label><textarea id="atd-resumo" class="erp-input" rows="4" required placeholder="Descreva o que foi conversado e os compromissos firmados..."></textarea></div>
            </div>
            <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:14px;">
              <button type="button" class="erp-btn secondary" onclick="FichaAlunoPage.fecharModalAtendimento()">Cancelar</button>
              <button type="submit" class="erp-btn">💾 Salvar Atendimento</button>
            </div>
          </form>
        </div>
      `;
      document.body.appendChild(modal);
    }
    document.getElementById('atd-data').value = new Date().toISOString().split('T').at(0);
    document.getElementById('atd-resp').value = '';
    document.getElementById('atd-assunto').value = '';
    document.getElementById('atd-resumo').value = '';
    modal.style.display = 'flex';
    modal.classList.add('show');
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

    if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.mostrar('Salvando atendimento...');
    try {
      const res = await erpApiPost(payload);
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      if (res && res.success) {
        if (typeof Toast !== 'undefined') Toast.sucesso('Registrado', res.message);
        fecharModalAtendimento();
        await carregarAtendimentosDoAluno(alunoAtual);
      } else {
        if (typeof Toast !== 'undefined') Toast.erro('Erro', res?.error || 'Falha ao salvar atendimento.');
      }
    } catch (e) {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      if (typeof Toast !== 'undefined') Toast.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
    }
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
    imprimirAtaAtendimento,
    abrirModalDeclaracao,
    fecharModalDeclaracao,
    emitirDeclaracao
  };
})();
