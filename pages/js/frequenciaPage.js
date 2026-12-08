window.FrequenciaPage = window.FrequenciaPage || (() => {
  const state = {
    alunos: [],
    filtrados: [],
    lancamentos: new Map(), // matricula -> { status, justificativa }
    abaAtiva: 'chamada',
    salvando: false
  };

  const STATUS_OPCOES = [
    { valor: 'PRESENTE', label: 'P', titulo: 'Presente', cor: '#16a34a' },
    { valor: 'FALTA', label: 'F', titulo: 'Falta', cor: '#dc2626' },
    { valor: 'FALTA_JUSTIFICADA', label: 'FJ', titulo: 'Falta Justificada', cor: '#2563eb' },
    { valor: 'ATRASO', label: 'A', titulo: 'Atraso', cor: '#d97706' }
  ];

  function dataHojeISO() {
    const agora = new Date();
    const ano = agora.getFullYear();
    const mes = String(agora.getMonth() + 1).padStart(2, '0');
    const dia = String(agora.getDate()).padStart(2, '0');
    return `${ano}-${mes}-${dia}`;
  }

  function formatarDataBR(iso) {
    if (!iso) return '-';
    const partes = String(iso).slice(0, 10).split('-');
    return partes.length === 3 ? `${partes[2]}/${partes[1]}/${partes[0]}` : iso;
  }

  function escapeHTML(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function notificar(tipo, msg) {
    if (window.Toast && typeof Toast[tipo] === 'function') {
      Toast[tipo](msg);
    } else if (window.ModalAlert && typeof ModalAlert[tipo] === 'function') {
      ModalAlert[tipo](msg);
    } else {
      alert(msg);
    }
  }

  async function init() {
    const inputData = document.getElementById('freq-data');
    if (inputData && !inputData.value) {
      inputData.value = dataHojeISO();
    }

    vincularEventos();
    vincularEventosLeitor();
    await Promise.all([
      carregarAlunos(),
      carregarBuscaAtiva(true)
    ]);
    await sincronizarChamadaExistente();
  }

  function vincularEventos() {
    // Troca de abas
    document.querySelectorAll('.freq-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => alternarAba(btn.dataset.tab));
    });

    // Filtros da chamada
    ['freq-turno', 'freq-serie', 'freq-turma'].forEach(id => {
      document.getElementById(id)?.addEventListener('change', aplicarFiltroAlunos);
    });

    document.getElementById('freq-busca-aluno')?.addEventListener('input', aplicarFiltroAlunos);

    // Recarrega chamada salva ao mudar data ou disciplina
    document.getElementById('freq-data')?.addEventListener('change', sincronizarChamadaExistente);
    document.getElementById('freq-disciplina')?.addEventListener('change', sincronizarChamadaExistente);

    // Ações em lote e salvamento
    document.getElementById('btn-marcar-todos-presentes')?.addEventListener('click', marcarTodosPresentes);
    document.getElementById('btn-freq-salvar-topo')?.addEventListener('click', salvarChamada);
    document.getElementById('btn-freq-salvar-rodape')?.addEventListener('click', salvarChamada);

    document.getElementById('btn-freq-atualizar')?.addEventListener('click', async () => {
      await carregarAlunos();
      await sincronizarChamadaExistente();
      await carregarBuscaAtiva(true);
      if (state.abaAtiva === 'historico') await carregarHistorico();
      notificar('sucesso', 'Dados atualizados.');
    });

    // Histórico
    document.getElementById('btn-hist-freq-filtrar')?.addEventListener('click', carregarHistorico);
    document.getElementById('btn-hist-freq-limpar')?.addEventListener('click', () => {
      document.getElementById('hist-freq-data').value = '';
      document.getElementById('hist-freq-status').value = '';
      document.getElementById('hist-freq-busca').value = '';
      carregarHistorico();
    });

    // Busca ativa
    document.getElementById('btn-recarregar-busca-ativa')?.addEventListener('click', () => carregarBuscaAtiva(false));

    // Atalho Ctrl+S integrado ao KeyboardShortcutsManager
    document.addEventListener('keydown', handleAtalhoSalvar);
  }
  function handleAtalhoSalvar(e) {
    if (!document.getElementById('page-frequencia')) {
      document.removeEventListener('keydown', handleAtalhoSalvar);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      if (state.abaAtiva === 'chamada') salvarChamada();
    }
  }

  function alternarAba(tab) {
    state.abaAtiva = tab;

    document.querySelectorAll('.freq-tab-btn').forEach(btn => {
      const ativo = btn.dataset.tab === tab;
      btn.classList.toggle('active', ativo);
      btn.style.borderBottomColor = ativo ? 'var(--primary-color, #2563eb)' : 'transparent';
      btn.style.color = ativo ? 'var(--primary-color, #2563eb)' : 'inherit';
      btn.style.fontWeight = ativo ? '600' : '500';
      btn.style.opacity = ativo ? '1' : '0.75';
    });

    document.getElementById('tab-freq-chamada').style.display = tab === 'chamada' ? 'block' : 'none';
    document.getElementById('tab-freq-historico').style.display = tab === 'historico' ? 'block' : 'none';
    document.getElementById('tab-freq-busca-ativa').style.display = tab === 'busca-ativa' ? 'block' : 'none';
    document.getElementById('tab-freq-leitor').style.display = tab === 'leitor' ? 'block' : 'none';
    if (tab === 'leitor') {
      setTimeout(() => document.getElementById('input-leitor-matricula')?.focus(), 80);
    } else {
      pararCameraQR();
    }


    if (tab === 'historico') carregarHistorico();
    if (tab === 'busca-ativa') carregarBuscaAtiva(false);
  }

  async function carregarAlunos() {
    const tbody = document.getElementById('tbody-freq-chamada');
    if (window.TableSkeleton && tbody) {
      TableSkeleton.render(tbody, 5, 6);
    }

    try {
      const res = await erpApiGet({
        recurso: 'alunos',
        status: 'Ativo',
        itensPorPagina: 500
      });

      const lista = Array.isArray(res.data) ? res.data : (res.itens || []);
      state.alunos = lista.sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR'));

      preencherSelectsTurmaSerie();
      aplicarFiltroAlunos();
    } catch (err) {
      notificar('erro', err.message || 'Falha ao carregar estudantes.');
    }
  }

  function preencherSelectsTurmaSerie() {
    const selSerie = document.getElementById('freq-serie');
    const selTurma = document.getElementById('freq-turma');
    if (!selSerie || !selTurma) return;

    const serieAtual = selSerie.value;
    const turmaAtual = selTurma.value;

    const series = [...new Set(state.alunos.map(a => String(a.serie || '').trim()).filter(Boolean))].sort();
    const turmas = [...new Set(state.alunos.map(a => String(a.turma || '').trim()).filter(Boolean))].sort();

    selSerie.innerHTML = '<option value="">Todas as Séries</option>' +
      series.map(s => `<option value="${escapeHTML(s)}">${escapeHTML(s)}</option>`).join('');

    selTurma.innerHTML = '<option value="">Todas as Turmas</option>' +
      turmas.map(t => `<option value="${escapeHTML(t)}">${escapeHTML(t)}</option>`).join('');

    if (series.includes(serieAtual)) selSerie.value = serieAtual;
    if (turmas.includes(turmaAtual)) selTurma.value = turmaAtual;
  }

  async function sincronizarChamadaExistente() {
    const data = document.getElementById('freq-data')?.value;
    const disciplina = (document.getElementById('freq-disciplina')?.value || 'Geral').trim().toLowerCase();
    const badgeExistente = document.getElementById('freq-status-existente');

    state.lancamentos.clear();
    if (badgeExistente) badgeExistente.style.display = 'none';

    if (!data) {
      aplicarFiltroAlunos();
      return;
    }

    try {
      const res = await erpApiGet({
        recurso: 'frequencia',
        data: data,
        itensPorPagina: 200
      }, { silencioso: true });

      const registros = Array.isArray(res.data) ? res.data : (res.itens || []);
      const daDisciplina = registros.filter(r =>
        String(r.disciplina || 'Geral').trim().toLowerCase() === disciplina
      );

      daDisciplina.forEach(reg => {
        const mat = String(reg.matricula || '').trim();
        if (mat) {
          state.lancamentos.set(mat, {
            status: String(reg.status || 'PRESENTE').toUpperCase(),
            justificativa: String(reg.justificativa || '')
          });
        }
      });

      if (daDisciplina.length > 0 && badgeExistente) {
        badgeExistente.style.display = 'inline';
      }
    } catch (_) {
      // Falha silenciosa: mantém lista pronta para novo lançamento
    }

    aplicarFiltroAlunos();
  }

  function aplicarFiltroAlunos() {
    const turno = (document.getElementById('freq-turno')?.value || '').toLowerCase();
    const serie = (document.getElementById('freq-serie')?.value || '').toLowerCase();
    const turma = (document.getElementById('freq-turma')?.value || '').toLowerCase();
    const busca = (document.getElementById('freq-busca-aluno')?.value || '').trim().toLowerCase();

    state.filtrados = state.alunos.filter(aluno => {
      if (turno && String(aluno.turno || '').trim().toLowerCase() !== turno) return false;
      if (serie && String(aluno.serie || '').trim().toLowerCase() !== serie) return false;
      if (turma && String(aluno.turma || '').trim().toLowerCase() !== turma) return false;

      if (busca) {
        const alvo = `${aluno.nome || ''} ${aluno.matricula || ''}`.toLowerCase();
        if (!alvo.includes(busca)) return false;
      }
      return true;
    });

    // Garante estado padrão PRESENTE para alunos filtrados sem registro prévio
    state.filtrados.forEach(a => {
      const mat = String(a.matricula || '').trim();
      if (mat && !state.lancamentos.has(mat)) {
        state.lancamentos.set(mat, { status: 'PRESENTE', justificativa: '' });
      }
    });

    renderizarTabelaChamada();
    atualizarContadores();
  }

  function renderizarTabelaChamada() {
    const tbody = document.getElementById('tbody-freq-chamada');
    const lblTotal = document.getElementById('freq-total-listados');
    if (!tbody) return;

    if (lblTotal) {
      lblTotal.textContent = `${state.filtrados.length} aluno(s) exibido(s)`;
    }

    if (!state.filtrados.length) {
      tbody.innerHTML = `
        <tr>
          <td colspan="5" style="padding: 2rem; text-align: center; opacity: 0.65;">
            Nenhum estudante ativo encontrado para os filtros selecionados.
          </td>
        </tr>`;
      return;
    }

    tbody.innerHTML = state.filtrados.map(aluno => {
      const mat = String(aluno.matricula || '').trim();
      const atual = state.lancamentos.get(mat) || { status: 'PRESENTE', justificativa: '' };

      const botoesStatus = STATUS_OPCOES.map(op => {
        const selecionado = atual.status === op.valor;
        const estilo = selecionado
          ? `background: ${op.cor}; color: #fff; border-color: ${op.cor}; font-weight: 700;`
          : `background: transparent; color: inherit; border-color: var(--border-color, #cbd5e1); opacity: 0.75;`;

        return `
          <button type="button"
            class="btn-status-freq"
            data-matricula="${escapeHTML(mat)}"
            data-status="${op.valor}"
            title="${op.titulo}"
            style="min-width: 34px; height: 30px; padding: 0 0.45rem; border-radius: 6px; border: 1px solid; cursor: pointer; font-size: 0.78rem; transition: all 0.15s; ${estilo}">
            ${op.label}
          </button>`;
      }).join('');


      return `
        <tr style="border-bottom: 1px solid var(--border-color, #e2e8f0);">
          <td style="padding: 0.65rem 1rem; font-family: monospace; font-size: 0.85rem;">${escapeHTML(mat)}</td>
          <td style="padding: 0.65rem 1rem; font-weight: 600;">${escapeHTML(aluno.nome)}</td>
          <td style="padding: 0.65rem 1rem; font-size: 0.85rem;">
            ${escapeHTML(aluno.serie || '-')} · ${escapeHTML(aluno.turma || '-')} <span style="opacity: 0.7;">(${escapeHTML(aluno.turno || '-')})</span>
          </td>
          <td style="padding: 0.65rem 1rem; white-space: nowrap;">
            <div style="display: flex; gap: 0.4rem; flex-wrap: nowrap;">
              ${botoesStatus}
            </div>
          </td>
          <td style="padding: 0.65rem 1rem;">
            <input type="text"
              class="input-justificativa-freq"
              data-matricula="${escapeHTML(mat)}"
              value="${escapeHTML(atual.justificativa)}"
              placeholder="Atestado, atraso, motivo..."
              style="width: 100%; padding: 0.38rem 0.6rem; border-radius: 6px; border: 1px solid var(--border-color, #cbd5e1); font-size: 0.84rem;">
          </td>
        </tr>`;
    }).join('');

    tbody.querySelectorAll('.btn-status-freq').forEach(btn => {
      btn.addEventListener('click', () => {
        const mat = btn.dataset.matricula;
        const novoStatus = btn.dataset.status;
        const reg = state.lancamentos.get(mat) || { status: 'PRESENTE', justificativa: '' };
        reg.status = novoStatus;
        state.lancamentos.set(mat, reg);
        renderizarTabelaChamada();
        atualizarContadores();
      });
    });

    tbody.querySelectorAll('.input-justificativa-freq').forEach(inp => {
      inp.addEventListener('input', () => {
        const mat = inp.dataset.matricula;
        const reg = state.lancamentos.get(mat) || { status: 'PRESENTE', justificativa: '' };
        reg.justificativa = inp.value;
        state.lancamentos.set(mat, reg);
      });
    });
  }
  function marcarTodosPresentes() {
    state.filtrados.forEach(aluno => {
      const mat = String(aluno.matricula || '').trim();
      if (mat) {
        const atual = state.lancamentos.get(mat) || { justificativa: '' };
        state.lancamentos.set(mat, { status: 'PRESENTE', justificativa: atual.justificativa });
      }
    });
    renderizarTabelaChamada();
    atualizarContadores();
    notificar('sucesso', 'Todos os alunos exibidos foram marcados como Presentes.');
  }

  function atualizarContadores() {
    let p = 0, f = 0, fj = 0, a = 0;

    state.filtrados.forEach(aluno => {
      const mat = String(aluno.matricula || '').trim();
      const st = state.lancamentos.get(mat)?.status || 'PRESENTE';
      if (st === 'PRESENTE') p++;
      else if (st === 'FALTA') f++;
      else if (st === 'FALTA_JUSTIFICADA') fj++;
      else if (st === 'ATRASO') a++;
    });

    document.getElementById('cnt-presente').textContent = p;
    document.getElementById('cnt-falta').textContent = f;
    document.getElementById('cnt-justificada').textContent = fj;
    document.getElementById('cnt-atraso').textContent = a;
  }

  async function salvarChamada() {
    if (state.salvando) return;

    const data = document.getElementById('freq-data')?.value;
    const disciplina = (document.getElementById('freq-disciplina')?.value || 'Geral').trim();

    if (!data) {
      notificar('aviso', 'Informe a data da aula antes de salvar.');
      return;
    }

    if (!state.filtrados.length) {
      notificar('aviso', 'Não há alunos listados para registrar frequência.');
      return;
    }

    const registros = state.filtrados.map(aluno => {
      const mat = String(aluno.matricula || '').trim();
      const lanc = state.lancamentos.get(mat) || { status: 'PRESENTE', justificativa: '' };
      return {
        matricula: mat,
        aluno_nome: aluno.nome,
        serie: aluno.serie || '',
        turma: aluno.turma || '',
        turno: aluno.turno || '',
        disciplina,
        status: lanc.status,
        justificativa: lanc.justificativa
      };
    });

    state.salvando = true;
    window.LoadingManager?.mostrar('Salvando chamada...', 'Gravando registros de frequência');

    try {
      const res = await erpApiPost({
        acao: 'registrar_frequencia',
        data,
        disciplina,
        registros
      });

      notificar('sucesso', res.message || 'Chamada salva com sucesso!');
      const badgeExistente = document.getElementById('freq-status-existente');
      if (badgeExistente) badgeExistente.style.display = 'inline';
      await carregarBuscaAtiva(true);
    } catch (err) {
      notificar('erro', err.message || 'Erro ao salvar a frequência.');
    } finally {
      state.salvando = false;
      window.LoadingManager?.ocultar();
    }
  }

  async function carregarHistorico() {
    const tbody = document.getElementById('tbody-freq-historico');
    if (window.TableSkeleton && tbody) {
      TableSkeleton.render(tbody, 7, 6);
    }

    try {
      const res = await erpApiGet({
        recurso: 'frequencia',
        data: document.getElementById('hist-freq-data')?.value || '',
        status: document.getElementById('hist-freq-status')?.value || '',
        busca: document.getElementById('hist-freq-busca')?.value || '',
        itensPorPagina: 100
      });

      const itens = Array.isArray(res.data) ? res.data : (res.itens || []);
      if (!itens.length) {
        tbody.innerHTML = `<tr><td colspan="7" style="padding: 2rem; text-align: center; opacity: 0.65;">Nenhum registro encontrado.</td></tr>`;
        return;
      }

      tbody.innerHTML = itens.map(r => {
        const badgeCor = {
          PRESENTE: '#16a34a',
          FALTA: '#dc2626',
          FALTA_JUSTIFICADA: '#2563eb',
          ATRASO: '#d97706'
        }[r.status] || '#64748b';

        return `
          <tr style="border-bottom: 1px solid var(--border-color, #e2e8f0);">
            <td style="padding: 0.65rem 1rem; white-space: nowrap;">${formatarDataBR(r.data)}</td>
            <td style="padding: 0.65rem 1rem;"><strong>${escapeHTML(r.aluno_nome)}</strong><br><small style="opacity:0.7;">Mat: ${escapeHTML(r.matricula)}</small></td>
            <td style="padding: 0.65rem 1rem;">${escapeHTML(r.serie || '-')} · ${escapeHTML(r.turma || '-')}</td>
            <td style="padding: 0.65rem 1rem;">${escapeHTML(r.disciplina || 'Geral')}</td>
            <td style="padding: 0.65rem 1rem;">
              <span style="background: ${badgeCor}1a; color: ${badgeCor}; border: 1px solid ${badgeCor}40; padding: 0.2rem 0.55rem; border-radius: 999px; font-size: 0.75rem; font-weight: 700;">
                ${escapeHTML(r.status)}
              </span>
            </td>
            <td style="padding: 0.65rem 1rem; font-size: 0.85rem;">${escapeHTML(r.justificativa || '-')}</td>
            <td style="padding: 0.65rem 1rem; font-size: 0.82rem; opacity: 0.75;">${escapeHTML(r.registrado_por || '-')}</td>
          </tr>`;
      }).join('');
    } catch (err) {
      notificar('erro', err.message || 'Erro ao carregar histórico.');
    }
  }

  async function carregarBuscaAtiva(silencioso = false) {
    const tbody = document.getElementById('tbody-freq-busca-ativa');
    const min = Number(document.getElementById('busca-ativa-min')?.value || 3);

    if (!silencioso && window.TableSkeleton && tbody) {
      TableSkeleton.render(tbody, 6, 5);
    }

    try {
      const res = await erpApiGet({
        recurso: 'busca_ativa',
        min
      }, { silencioso });

      const alertas = Array.isArray(res.data) ? res.data : (res.itens || []);
      const badge = document.getElementById('badge-busca-ativa');
      if (badge) badge.textContent = alertas.length;

      if (!tbody) return;

      if (!alertas.length) {
        tbody.innerHTML = `<tr><td colspan="6" style="padding: 2rem; text-align: center; opacity: 0.65;">Nenhum estudante atingiu o limite de ${min} falta(s) não justificada(s).</td></tr>`;
        return;
      }

      tbody.innerHTML = alertas.map(a => `
        <tr style="border-bottom: 1px solid var(--border-color, #e2e8f0);">
          <td style="padding: 0.65rem 1rem; font-family: monospace;">${escapeHTML(a.matricula)}</td>
          <td style="padding: 0.65rem 1rem; font-weight: 600;">${escapeHTML(a.aluno_nome)}</td>
          <td style="padding: 0.65rem 1rem;">${escapeHTML(a.serie)} · ${escapeHTML(a.turma)} (${escapeHTML(a.turno)})</td>
          <td style="padding: 0.65rem 1rem;">
            <span style="background: #fee2e2; color: #b91c1c; padding: 0.25rem 0.65rem; border-radius: 999px; font-weight: 700; font-size: 0.8rem;">
              ${a.total_faltas} falta(s)
            </span>
          </td>
          <td style="padding: 0.65rem 1rem;">${formatarDataBR(a.ultima_falta)}</td>
          <td style="padding: 0.65rem 1rem;">
            <a href="#ficha-aluno?mat=${encodeURIComponent(a.matricula)}" class="btn btn-sm btn-secondary" style="text-decoration: none; font-size: 0.8rem;">
              📄 Abrir Ficha
            </a>
          </td>
        </tr>`).join('');
    } catch (err) {
      if (!silencioso) notificar('erro', err.message || 'Erro ao carregar alertas de Busca Ativa.');
    }
  }

    let streamCameraQR = null;
  let intervalScannerQR = null;
  let ultimaMatriculaLida = '';
  let timestampUltimaLeitura = 0;
  const leiturasSessao = [];

  function tocarBipeConfirmacao(sucesso = true) {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = sucesso ? 880 : 240;
      gain.gain.value = 0.08;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + (sucesso ? 0.12 : 0.28));
    } catch (_) {}
  }

  function extrairMatriculaDoCodigo(textoLido) {
    const limpo = String(textoLido || '').trim();
    if (!limpo) return '';
    // Suporta QR Code puro ("20260015"), JSON ({"matricula":"20260015"}) ou URL (?mat=20260015)
    try {
      if (limpo.startsWith('{')) {
        const obj = JSON.parse(limpo);
        return String(obj.matricula || obj.mat || '').trim();
      }
      if (limpo.includes('mat=')) {
        const url = new URL(limpo, window.location.origin);
        return String(url.searchParams.get('mat') || '').trim();
      }
    } catch (_) {}
    return limpo;
  }

  function vincularEventosLeitor() {
    const inputDataLeitor = document.getElementById('leitor-freq-data');
    if (inputDataLeitor && !inputDataLeitor.value) {
      inputDataLeitor.value = dataHojeISO();
    }

    document.getElementById('form-leitor-matricula')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = document.getElementById('input-leitor-matricula');
      const valor = input?.value || '';
      if (input) input.value = '';
      await processarLeituraFrequencia(valor);
      input?.focus();
    });

    document.getElementById('btn-toggle-camera-qr')?.addEventListener('click', alternarCameraQR);
  }

  async function alternarCameraQR() {
    const container = document.getElementById('container-camera-qr');
    const video = document.getElementById('video-qr-frequencia');
    const btn = document.getElementById('btn-toggle-camera-qr');

    if (streamCameraQR) {
      pararCameraQR();
      return;
    }

    if (!('BarcodeDetector' in window)) {
      notificar('aviso', 'Este navegador não suporta leitura nativa de QR Code. Use o campo de matrícula ou um leitor óptico USB.');
      return;
    }

    try {
      streamCameraQR = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' }
      });
      video.srcObject = streamCameraQR;
      await video.play();

      container.style.display = 'block';
      btn.textContent = 'Desativar Câmera';

      const detector = new window.BarcodeDetector({ formats: ['qr_code', 'code_128', 'ean_13'] });

      intervalScannerQR = setInterval(async () => {
        if (!video || video.readyState < 2) return;
        try {
          const codigos = await detector.detect(video);
          if (codigos.length > 0 && codigos[0].rawValue) {
            await processarLeituraFrequencia(codigos[0].rawValue);
          }
        } catch (_) {}
      }, 450);
    } catch (err) {
      notificar('erro', 'Não foi possível acessar a câmera: ' + err.message);
    }
  }

  function pararCameraQR() {
    if (intervalScannerQR) {
      clearInterval(intervalScannerQR);
      intervalScannerQR = null;
    }
    if (streamCameraQR) {
      streamCameraQR.getTracks().forEach(t => t.stop());
      streamCameraQR = null;
    }
    const container = document.getElementById('container-camera-qr');
    const btn = document.getElementById('btn-toggle-camera-qr');
    if (container) container.style.display = 'none';
    if (btn) btn.textContent = 'Ativar Câmera';
  }

  async function processarLeituraFrequencia(codigoBruto) {
    const matricula = extrairMatriculaDoCodigo(codigoBruto);
    if (!matricula) return;

    // Trava anti-duplicidade de 3 segundos para a mesma leitura na câmera
    const agoraMs = Date.now();
    if (matricula === ultimaMatriculaLida && (agoraMs - timestampUltimaLeitura) < 3000) {
      return;
    }
    ultimaMatriculaLida = matricula;
    timestampUltimaLeitura = agoraMs;

    const aluno = state.alunos.find(
      a => String(a.matricula || '').trim().toLowerCase() === matricula.toLowerCase()
    );

    const feedbackBox = document.getElementById('feedback-ultima-leitura');

    if (!aluno) {
      tocarBipeConfirmacao(false);
      if (feedbackBox) {
        feedbackBox.style.opacity = '1';
        feedbackBox.style.borderColor = '#dc2626';
        feedbackBox.innerHTML = `<strong style="color:#dc2626;">❌ Matrícula "${escapeHTML(matricula)}" não encontrada nos alunos ativos.</strong>`;
      }
      return;
    }

    const data = document.getElementById('leitor-freq-data')?.value || dataHojeISO();
    const status = document.getElementById('leitor-freq-status')?.value || 'PRESENTE';
    const horaAtual = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

    tocarBipeConfirmacao(true);

    if (feedbackBox) {
      feedbackBox.style.opacity = '1';
      feedbackBox.style.borderColor = '#16a34a';
      feedbackBox.innerHTML = `
        <div style="color:#16a34a; font-weight:700; font-size:0.95rem;">✅ ${escapeHTML(aluno.nome)}</div>
        <div style="font-size:0.82rem; margin-top:0.2rem;">
          Matrícula <strong>${escapeHTML(aluno.matricula)}</strong> · ${escapeHTML(aluno.serie || '-')} ${escapeHTML(aluno.turma || '-')} · <strong>${status}</strong> às ${horaAtual}
        </div>
      `;
    }

    try {
      await erpApiPost({
        acao: 'registrar_frequencia',
        data,
        registros: [{
          matricula: String(aluno.matricula).trim(),
          aluno_nome: aluno.nome,
          serie: aluno.serie || '',
          turma: aluno.turma || '',
          turno: aluno.turno || '',
          status,
          justificativa: status === 'ATRASO' ? `Entrada registrada às ${horaAtual}` : ''
        }]
      });

      leiturasSessao.unshift({
        nome: aluno.nome,
        matricula: aluno.matricula,
        turma: `${aluno.serie || '-'} · ${aluno.turma || '-'}`,
        status,
        hora: horaAtual
      });

      renderizarLeiturasRecentes();
    } catch (err) {
      tocarBipeConfirmacao(false);
      notificar('erro', `Falha ao gravar presença de ${aluno.nome}: ${err.message}`);
    }
  }

  function renderizarLeiturasRecentes() {
    const listaEl = document.getElementById('lista-leituras-recentes');
    const cntEl = document.getElementById('contador-leituras-sessao');
    if (cntEl) cntEl.textContent = `${leiturasSessao.length} registrado(s)`;
    if (!listaEl) return;

    listaEl.innerHTML = leiturasSessao.map(item => `
      <div style="display:flex; justify-content:space-between; align-items:center; padding:0.5rem 0.75rem; border-radius:6px; border:1px solid var(--border-color, #e2e8f0); font-size:0.82rem;">
        <div>
          <strong>${escapeHTML(item.nome)}</strong><br>
          <small style="opacity:0.7;">Mat: ${escapeHTML(item.matricula)} · ${escapeHTML(item.turma)}</small>
        </div>
        <div style="text-align:right;">
          <span style="font-weight:700; color:${item.status === 'ATRASO' ? '#d97706' : '#16a34a'};">${item.status}</span><br>
          <small style="opacity:0.7;">${item.hora}</small>
        </div>
      </div>
    `).join('');
  }


  return { init };
})();
