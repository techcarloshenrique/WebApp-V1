
    function escapeHTML(str) {
      return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function normalizarTexto(txt) {
      return String(txt || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim();
    }

    function aplicarOrientacaoDoPayload(dados) {
      const cfg = dados?.configPagina || {};
      const papelRaw = String(cfg.tipo_papel || 'A4').trim().toUpperCase();
      const orientRaw = String(cfg.orientacao || 'retrato').trim().toLowerCase();

      const isPaisagem = orientRaw === 'paisagem' || orientRaw === 'landscape';
      const cssSize = papelRaw === 'A5' ? 'A5' : (papelRaw === 'CARTA' ? 'letter' : 'A4');
      const cssOrient = isPaisagem ? 'landscape' : 'portrait';

      const dimensoes = {
        A4:     isPaisagem ? { w: '297mm', h: '210mm' } : { w: '210mm', h: '297mm' },
        A5:     isPaisagem ? { w: '210mm', h: '148mm' } : { w: '148mm', h: '210mm' },
        letter: isPaisagem ? { w: '279mm', h: '216mm' } : { w: '216mm', h: '279mm' }
      };
      const dim = dimensoes[cssSize] || dimensoes.A4;

      let style = document.getElementById('nexus-dynamic-page-setup');
      if (!style) {
        style = document.createElement('style');
        style.id = 'nexus-dynamic-page-setup';
        document.head.appendChild(style);
      }

      style.textContent = `
        @page {
          size: ${cssSize} ${cssOrient} !important;
          margin: ${cssSize === 'A5' ? '8mm' : '12mm'};
        }
        @media screen {
          body > div, .folha-a4, .print-container, .sheet, main {
            max-width: ${dim.w} !important;
            min-height: ${dim.h} !important;
          }
        }
      `;
    }

    function gerarCodigoControle(total) {
      const agora = new Date();
      const dataStr = agora.toISOString().slice(0, 10).replace(/-/g, '');
      const hash = Math.random().toString(36).substring(2, 7).toUpperCase();
      return `NXR-${dataStr}-${String(total).padStart(3, '0')}-${hash}`;
    }

    function preencherDadosEscola() {
      try {
        const raw = sessionStorage.getItem('erp_sistema_config_filtros_alunos') || localStorage.getItem('erp_sistema_config');
        if (!raw) return;
        const cfg = JSON.parse(raw);

        if (cfg.escola_nome) document.getElementById('esc-nome').textContent = cfg.escola_nome;
        if (cfg.escola_modalidades) document.getElementById('esc-sub').textContent = cfg.escola_modalidades;
        if (cfg.escola_endereco) document.getElementById('esc-end').textContent = cfg.escola_endereco;

        if (cfg.escola_cnpj || cfg.escola_inep || cfg.escola_telefone) {
          document.getElementById('esc-contato').innerHTML =
            `<strong>CNPJ:</strong> ${escapeHTML(cfg.escola_cnpj || '00.000.000/0001-00')} • ` +
            `<strong>INEP:</strong> ${escapeHTML(cfg.escola_inep || '23070013')} • ` +
            `Tel: ${escapeHTML(cfg.escola_telefone || '(85) 3000-0000')}`;
        }
      } catch (e) {
        // Mantém os dados institucionais padrão
      }
    }

    function atualizarContadores(qtd) {
      const textoQtd = qtd === 1 ? '1 aluno' : `${qtd} alunos`;
      document.getElementById('alunos-qtd-badge').textContent = textoQtd;
      document.getElementById('alunos-total-rodape').textContent = textoQtd;
      document.getElementById('footer-codigo').textContent = gerarCodigoControle(qtd);
    }

    const DEFINICOES_COLUNAS = {
      matricula: {
        label: 'Matrícula',
        thStyle: 'width: 85px;',
        render: (a) => `<strong>${escapeHTML(a.matricula || '-')}</strong>`
      },
      nome: {
        label: 'Nome Completo',
        thStyle: '',
        render: (a) => escapeHTML(a.nome || '-')
      },
      cpf: {
        label: 'CPF',
        thStyle: 'width: 105px;',
        render: (a) => escapeHTML(a.cpf || '-')
      },
      serie_turma: {
        label: 'Série / Turma',
        thStyle: '',
        render: (a) => escapeHTML([a.serie, a.turma].filter(Boolean).join(' - ') || '-')
      },
      turno: {
        label: 'Turno',
        thStyle: 'width: 75px;',
        render: (a) => escapeHTML(a.turno || '-')
      },
      filiacao: {
        label: 'Filiação',
        thStyle: '',
        render: (a) => {
          const pais = [a.filiacao1 || a.filicaco1, a.filiacao2].filter(Boolean).join(' / ');
          return escapeHTML(pais || '-');
        }
      },
      nee: {
        label: 'NEE / Atenção',
        thStyle: '',
        render: (a) => {
          const val = String(a.nee || '').trim();
          const temNee = val && !['não', 'nao', 'nenhuma', '-'].includes(val.toLowerCase());
          return temNee ? `<strong>${escapeHTML(val)}</strong>` : '-';
        }
      },
      contato: {
        label: 'Telefone / WhatsApp',
        thStyle: '',
        render: (a) => escapeHTML(a.whatsapp || a.telefone || a.email || '-')
      },
      status: {
        label: 'Status',
        thStyle: 'width: 70px; text-align: center;',
        tdStyle: 'text-align: center;',
        render: (a) => {
          const isAtivo = normalizarTexto(a.status) === 'ativo';
          return `<span class="tag ${isAtivo ? 'tag-ativo' : 'tag-inativo'}">${escapeHTML(a.status || '-')}</span>`;
        }
      }
    };
    function obterColunasParaImpressao(payload) {
      if (Array.isArray(payload?.colunas) && payload.colunas.length > 0) {
        return payload.colunas.filter((id) => DEFINICOES_COLUNAS[id]);
      }

      try {
        const salvoRaw = localStorage.getItem('erp_table_cols_alunos');
        if (salvoRaw) {
          const mapa = JSON.parse(salvoRaw);
          const ativas = Object.keys(DEFINICOES_COLUNAS).filter((id) => mapa[id] !== false);
          if (ativas.length > 0) return ativas;
        }
      } catch (e) {
        // Segue para padrão
      }

      return ['matricula', 'nome', 'serie_turma', 'turno', 'contato', 'status'];
    }

    function initImpressao() {
      preencherDadosEscola();

      const agora = new Date();
      const dataHora = agora.toLocaleDateString('pt-BR') + ' às ' + agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      document.getElementById('doc-emissao').textContent = dataHora;
      document.getElementById('footer-emissao').textContent = dataHora;

      const payloadRaw =
        sessionStorage.getItem('erp_impressao_lista_alunos_payload') ||
        localStorage.getItem('erp_impressao_lista_alunos_payload') ||
        sessionStorage.getItem('erp_impressao_alunos_payload') ||
        localStorage.getItem('erp_impressao_alunos_payload');

      const thead = document.getElementById('alunos-thead');
      const tbody = document.getElementById('alunos-tbody');
      const tfootTd = document.getElementById('alunos-tfoot-td');

      let payload = {};
      try {
        if (payloadRaw) payload = JSON.parse(payloadRaw);
      } catch (e) {
        payload = {};
      }

      aplicarOrientacaoDoPayload(payload);

      const colsIds = obterColunasParaImpressao(payload);
      const totalColunasTabela = colsIds.length + 1;

      if (thead) {
        thead.innerHTML = `
          <tr>
            <th style="width: 34px; text-align: center;">#</th>
            ${colsIds.map((id) => {
              const def = DEFINICOES_COLUNAS[id];
              return `<th style="${def.thStyle || ''}">${escapeHTML(def.label)}</th>`;
            }).join('')}
          </tr>
        `;
      }
      if (tfootTd) tfootTd.colSpan = totalColunasTabela;

      if (!payloadRaw) {
        atualizarContadores(0);
        tbody.innerHTML = `<tr><td colspan="${totalColunasTabela}" class="empty">Nenhum dado encontrado em cache. Retorne à tela de alunos e acione a impressão novamente.</td></tr>`;
        return;
      }

      const listaBruta = Array.isArray(payload.alunos) ? payload.alunos : [];
      const filtros = payload.filtros || {};
      const termoBusca = normalizarTexto(payload.busca || '');

      const filtrados = listaBruta.filter((aluno) => {
        if (termoBusca) {
          const alvo = normalizarTexto(`${aluno.nome} ${aluno.matricula} ${aluno.cpf}`);
          if (!alvo.includes(termoBusca)) return false;
        }
        if (filtros.serie && normalizarTexto(aluno.serie) !== normalizarTexto(filtros.serie)) return false;
        if (filtros.turma && normalizarTexto(aluno.turma) !== normalizarTexto(filtros.turma)) return false;
        if (filtros.turno && normalizarTexto(aluno.turno) !== normalizarTexto(filtros.turno)) return false;
        if (filtros.apenasAtivos === true && normalizarTexto(aluno.status) !== 'ativo') return false;
        return true;
      });

      document.getElementById('flt-busca').textContent = payload.busca || 'Todos';
      document.getElementById('flt-serie-turma').textContent = [filtros.serie, filtros.turma].filter(Boolean).join(' - ') || 'Todas';
      document.getElementById('flt-turno').textContent = filtros.turno || 'Todos';
      document.getElementById('flt-status').textContent = filtros.apenasAtivos ? 'Somente Ativos' : 'Todos';

      atualizarContadores(filtrados.length);

      if (!filtrados.length) {
        tbody.innerHTML = `<tr><td colspan="${totalColunasTabela}" class="empty">Nenhum estudante encontrado para os filtros selecionados.</td></tr>`;
        return;
      }

      tbody.innerHTML = filtrados.map((a, idx) => {
        const celulasHtml = colsIds.map((id) => {
          const def = DEFINICOES_COLUNAS[id];
          return `<td style="${def.tdStyle || ''}">${def.render(a)}</td>`;
        }).join('');

        return `
          <tr>
            <td style="text-align: center;">${idx + 1}</td>
            ${celulasHtml}
          </tr>
        `;
      }).join('');

      setTimeout(() => {
        window.print();
      }, 300);
    }

    document.addEventListener('DOMContentLoaded', initImpressao);
