'use strict';

/* =========================================================
   PALAVRA PROIBIDA — lógica do jogo
   ========================================================= */

(() => {
  const $ = (seletor, contexto = document) => contexto.querySelector(seletor);
  const $$ = (seletor, contexto = document) => Array.from(contexto.querySelectorAll(seletor));

  const CHAVE_CONFIG = 'palavra-proibida:v1:config';
  const CONFIG_PADRAO = {
    tempo: 60,
    times: 2,
    rodadas: 2,
    dificuldade: 'todas',
    som: true,
  };

  // ---------------------------------------------------------
  // Configuração (salva no navegador)
  // ---------------------------------------------------------
  function carregarConfig() {
    try {
      const bruto = localStorage.getItem(CHAVE_CONFIG);
      if (!bruto) return { ...CONFIG_PADRAO };

      const salvo = { ...CONFIG_PADRAO, ...JSON.parse(bruto) };

      // valida para uma configuração corrompida não quebrar o jogo
      const tempo = Number(salvo.tempo);
      const times = Number(salvo.times);
      const rodadas = Number(salvo.rodadas);

      return {
        tempo: [30, 60, 90, 120].includes(tempo) ? tempo : CONFIG_PADRAO.tempo,
        times: [2, 3, 4].includes(times) ? times : CONFIG_PADRAO.times,
        rodadas: [1, 2, 3].includes(rodadas) ? rodadas : CONFIG_PADRAO.rodadas,
        dificuldade: ['todas', 'facil', 'medio', 'dificil'].includes(salvo.dificuldade)
          ? salvo.dificuldade
          : CONFIG_PADRAO.dificuldade,
        som: salvo.som !== false,
      };
    } catch {
      return { ...CONFIG_PADRAO };
    }
  }

  function salvarConfig() {
    try {
      localStorage.setItem(CHAVE_CONFIG, JSON.stringify(estado.config));
    } catch {
      /* modo privado / armazenamento bloqueado: ignora */
    }
  }

  // ---------------------------------------------------------
  // Estado do jogo
  // ---------------------------------------------------------
  const estado = {
    config: carregarConfig(),
    tela: 'setup',

    agenda: [],        // combinações de time x rodada
    posAgenda: 0,      // onde estamos na agenda

    times: [],         // { nome, pontos }

    fila: [],          // cartas que ainda vão sair
    usadas: [],        // cartas que já saíram (recicladas quando a fila acaba)

    carta: null,
    acertosRodada: [],
    pulosRodada: [],

    timerId: null,
    duracaoTotal: 0,
    fimEm: 0,
    ultimoSegundo: 0,
    encerrando: false,
    rodando: false,
    pausado: false,
    restanteAoPausar: 0,
    pausouNaContagem: false,
  };

  const telas = {
    setup: $('#tela-setup'),
    jogo: $('#tela-jogo'),
    rodada: $('#tela-rodada'),
    final: $('#tela-final'),
  };

  function mostrarTela(nome) {
    estado.tela = nome;
    Object.entries(telas).forEach(([chave, node]) => {
      node.classList.toggle('ativa', chave === nome);
    });
    if (nome !== 'jogo') telas.jogo.classList.remove('urgente');
  }

  // ---------------------------------------------------------
  // Utilidades
  // ---------------------------------------------------------
  function embaralhar(lista) {
    const copia = lista.slice();
    for (let i = copia.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copia[i], copia[j]] = [copia[j], copia[i]];
    }
    return copia;
  }

  function vibrar(padrao) {
    if (navigator.vibrate) navigator.vibrate(padrao);
  }

  // ---------------------------------------------------------
  // Sons (gerados no próprio navegador, sem arquivos)
  // ---------------------------------------------------------
  let ctxAudio = null;

  function contextoAudio() {
    if (!ctxAudio) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ctxAudio = new AC();
      } catch {
        return null;
      }
    }
    if (ctxAudio.state === 'suspended') ctxAudio.resume();
    return ctxAudio;
  }

  function nota(freq, atraso, duracao, tipo = 'triangle', volume = 0.12) {
    const ctx = contextoAudio();
    if (!ctx) return;

    const inicio = ctx.currentTime + atraso;
    const osc = ctx.createOscillator();
    const ganho = ctx.createGain();

    osc.type = tipo;
    osc.frequency.setValueAtTime(freq, inicio);

    ganho.gain.setValueAtTime(0.0001, inicio);
    ganho.gain.exponentialRampToValueAtTime(volume, inicio + 0.012);
    ganho.gain.exponentialRampToValueAtTime(0.0001, inicio + duracao);

    osc.connect(ganho);
    ganho.connect(ctx.destination);

    osc.start(inicio);
    osc.stop(inicio + duracao + 0.03);
  }

  function somAcerto() {
    if (!estado.config.som) return;
    nota(659.25, 0, 0.12, 'triangle', 0.12);
    nota(987.77, 0.07, 0.18, 'triangle', 0.12);
  }

  function somPulo() {
    if (!estado.config.som) return;
    nota(220, 0, 0.08, 'sawtooth', 0.05);
    nota(165, 0.06, 0.1, 'sawtooth', 0.04);
  }

  function somFim() {
    if (!estado.config.som) return;
    [523.25, 392, 261.63].forEach((freq, i) => nota(freq, i * 0.13, 0.28, 'triangle', 0.1));
  }

  function somVitoria() {
    if (!estado.config.som) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => nota(freq, i * 0.11, 0.3, 'triangle', 0.1));
  }

  function somTick() {
    if (!estado.config.som) return;
    nota(1046.5, 0, 0.05, 'square', 0.035);
  }

  // ---------------------------------------------------------
  // Configuração na interface
  // ---------------------------------------------------------
  function valorDoBotao(chave, bruto) {
    if (chave === 'som') return bruto === 'true';
    if (chave === 'dificuldade') return bruto;
    return Number(bruto);
  }

  function atualizarIconeSom() {
    const btn = $('#btn-som');
    if (!btn) return;
    btn.textContent = estado.config.som ? '🔊' : '🔇';
    btn.setAttribute('aria-pressed', String(estado.config.som));
  }

  function aplicarConfigNaUI() {
    $$('.segmentos').forEach((grupo) => {
      const chave = grupo.dataset.config;
      $$('button', grupo).forEach((btn) => {
        const ativo = valorDoBotao(chave, btn.dataset.valor) === estado.config[chave];
        btn.classList.toggle('sel', ativo);
        btn.setAttribute('aria-pressed', String(ativo));
      });
    });
    atualizarIconeSom();
  }

  telas.setup.addEventListener('click', (evento) => {
    const btn = evento.target.closest('.segmentos button');
    if (!btn) return;

    const grupo = btn.closest('.segmentos');
    const chave = grupo.dataset.config;
    if (!(chave in estado.config)) return;

    estado.config[chave] = valorDoBotao(chave, btn.dataset.valor);
    salvarConfig();
    aplicarConfigNaUI();
  });

  // ---------------------------------------------------------
  // Fluxo do jogo
  // ---------------------------------------------------------
  function iniciarJogo() {
    contextoAudio(); // desbloqueia o áudio dentro do clique do usuário
    salvarConfig();

    const todas = Array.isArray(window.CARTAS) ? window.CARTAS : [];
    if (todas.length === 0) {
      alert('Não foi possível carregar as cartas. Verifique se o arquivo palavras.js está na mesma pasta.');
      return;
    }

    estado.times = Array.from({ length: estado.config.times }, (_, i) => ({
      nome: `Time ${i + 1}`,
      pontos: 0,
    }));

    // agenda: rodada 1 de todos os times, depois rodada 2, etc.
    estado.agenda = [];
    for (let rodada = 1; rodada <= estado.config.rodadas; rodada++) {
      for (let time = 0; time < estado.config.times; time++) {
        estado.agenda.push({ time, rodada });
      }
    }
    estado.posAgenda = 0;

    let cartas = todas;
    if (estado.config.dificuldade !== 'todas') {
      cartas = todas.filter((c) => c.dificuldade === estado.config.dificuldade);
    }
    if (cartas.length === 0) cartas = todas;

    estado.fila = embaralhar(cartas);
    estado.usadas = [];
    estado.carta = null;
    estado.rodando = false;
    estado.pausado = false;
    estado.encerrando = false;
    esconderMenu();
    limparContagem();

    iniciarRodada();
  }

  function iniciarRodada() {
    const slot = estado.agenda[estado.posAgenda];
    if (!slot) {
      finalizarJogo();
      return;
    }

    estado.acertosRodada = [];
    estado.pulosRodada = [];
    estado.encerrando = false;
    estado.rodando = false;
    estado.pausado = false;
    esconderMenu();

    $('#hud-time').textContent = estado.times[slot.time].nome;
    $('#hud-rodada').textContent = `Rodada ${slot.rodada} de ${estado.config.rodadas}`;
    $('#hud-pontos').textContent = '0';
    $('#hud-timer').textContent = estado.config.tempo;
    $('#barra-fill').style.width = '100%';

    mostrarTela('jogo');
    proximaCarta();
    iniciarContagem(estado.times[slot.time].nome, () => {
      iniciarCronometro(estado.config.tempo);
    });
  }

  function proximaCarta() {
    // baralho acabou: recicla as cartas já acertadas
    if (estado.fila.length === 0) {
      estado.fila = embaralhar(estado.usadas);
      estado.usadas = [];
    }

    if (estado.fila.length === 0) {
      estado.carta = null;
      renderCarta();
      return;
    }

    estado.carta = estado.fila.shift();
    renderCarta();
  }

  function renderCarta() {
    const carta = estado.carta;
    const elemento = $('#carta');

    if (!carta) {
      $('#carta-categoria').textContent = '—';
      const palavraEl = $('#carta-palavra');
      palavraEl.textContent = 'SEM CARTAS';
      palavraEl.classList.remove('longa', 'muito-longa');
      $('#carta-proibidas').replaceChildren();
      return;
    }

    $('#carta-categoria').textContent = carta.categoria || 'geral';
    const palavraEl = $('#carta-palavra');
    palavraEl.textContent = carta.palavra;
    palavraEl.classList.toggle('longa', carta.palavra.length > 12 && carta.palavra.length <= 18);
    palavraEl.classList.toggle('muito-longa', carta.palavra.length > 18);

    const lista = $('#carta-proibidas');
    const proibidas = Array.isArray(carta.proibidas) ? carta.proibidas : [];
    lista.replaceChildren(
      ...proibidas.map((proibida) => {
        const item = document.createElement('li');
        item.textContent = proibida;
        return item;
      })
    );

    elemento.classList.remove('entrando');
    void elemento.offsetWidth; // força o navegador a reiniciar a animação
    elemento.classList.add('entrando');
  }

  // ---------------------------------------------------------
  // Contagem regressiva antes da rodada
  // ---------------------------------------------------------
  let contagemTimers = [];

  function limparContagem() {
    contagemTimers.forEach((id) => clearTimeout(id));
    contagemTimers = [];
    const overlay = $('#contagem');
    if (overlay) overlay.hidden = true;
  }

  function iniciarContagem(nomeTime, aoComecar) {
    limparContagem();
    estado.rodando = false;

    const overlay = $('#contagem');
    const numero = $('#contagem-numero');

    $('#contagem-time').textContent = nomeTime;
    overlay.hidden = false;

    const animarNumero = (valor) => {
      numero.textContent = valor;
      numero.classList.remove('pulsar');
      void numero.offsetWidth;
      numero.classList.add('pulsar');
    };

    let atual = 3;
    animarNumero(String(atual));
    somTick();

    const proximo = () => {
      atual -= 1;

      if (atual > 0) {
        animarNumero(String(atual));
        somTick();
        contagemTimers.push(setTimeout(proximo, 700));
        return;
      }

      animarNumero('JÁ!');
      if (estado.config.som) nota(880, 0, 0.18, 'triangle', 0.1);

      contagemTimers.push(
        setTimeout(() => {
          overlay.hidden = true;
          estado.rodando = true;
          aoComecar();
        }, 500)
      );
    };

    contagemTimers.push(setTimeout(proximo, 700));
  }

  // ---------------------------------------------------------
  // Menu de pausa / encerrar jogo
  // ---------------------------------------------------------
  function esconderMenu() {
    const menu = $('#menu');
    if (menu) menu.hidden = true;
    estado.pausado = false;
  }

  function abrirMenu() {
    if (estado.tela !== 'jogo' || estado.pausado) return;

    estado.pausado = true;
    estado.pausouNaContagem = !estado.rodando;
    estado.restanteAoPausar = estado.rodando
      ? Math.max(0, estado.fimEm - performance.now())
      : estado.duracaoTotal;

    pararCronometro();
    limparContagem();
    $('#menu').hidden = false;
  }

  function continuarJogo() {
    if (!estado.pausado) return;

    $('#menu').hidden = true;
    estado.pausado = false;

    const slot = estado.agenda[estado.posAgenda];
    if (!slot) return;

    // a pausa aconteceu durante a contagem 3, 2, 1: recomeça a contagem
    if (estado.pausouNaContagem) {
      iniciarContagem(estado.times[slot.time].nome, () => {
        iniciarCronometro(estado.config.tempo);
      });
      return;
    }

    if (estado.restanteAoPausar <= 0) {
      encerrarRodada();
      return;
    }

    estado.fimEm = performance.now() + estado.restanteAoPausar;
    estado.ultimoSegundo = Math.ceil(estado.restanteAoPausar / 1000);
    estado.timerId = setInterval(atualizarCronometro, 100);
    atualizarCronometro();
  }

  function encerrarRodadaPeloMenu() {
    $('#menu').hidden = true;
    estado.pausado = false;
    encerrarRodada();
  }

  function encerrarJogoAgora() {
    $('#menu').hidden = true;
    estado.pausado = false;

    // contabiliza o que o time já acertou nesta rodada antes de fechar
    const slot = estado.agenda[estado.posAgenda];
    if (slot) {
      estado.times[slot.time].pontos += estado.acertosRodada.length;
    }

    estado.rodando = false;
    estado.encerrando = true;
    pararCronometro();
    limparContagem();
    finalizarJogo();
  }

  function sairParaInicio() {
    $('#menu').hidden = true;
    estado.pausado = false;
    estado.rodando = false;
    estado.encerrando = false;
    pararCronometro();
    limparContagem();
    mostrarTela('setup');
  }

  // ---------------------------------------------------------
  // Cronômetro
  // ---------------------------------------------------------
  function iniciarCronometro(segundos) {
    pararCronometro();

    estado.duracaoTotal = segundos * 1000;
    estado.fimEm = performance.now() + estado.duracaoTotal;
    estado.ultimoSegundo = segundos;

    $('#barra-fill').style.width = '100%';
    atualizarCronometro();

    estado.timerId = setInterval(atualizarCronometro, 100);
  }

  function pararCronometro() {
    if (estado.timerId !== null) {
      clearInterval(estado.timerId);
      estado.timerId = null;
    }
  }

  function atualizarCronometro() {
    const restante = Math.max(0, estado.fimEm - performance.now());
    const segundos = Math.ceil(restante / 1000);

    $('#hud-timer').textContent = segundos;
    $('#barra-fill').style.width = `${(restante / estado.duracaoTotal) * 100}%`;
    telas.jogo.classList.toggle('urgente', restante > 0 && restante <= 10000);

    if (segundos !== estado.ultimoSegundo) {
      if (restante > 0 && restante <= 5000) somTick();
      estado.ultimoSegundo = segundos;
    }

    if (restante <= 0) encerrarRodada();
  }

  // Se a pessoa trocar de aba, o tempo não é perdido
  let escondidoEm = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      escondidoEm = performance.now();
    } else if (escondidoEm) {
      if (estado.timerId !== null) estado.fimEm += performance.now() - escondidoEm;
      escondidoEm = 0;
    }
  });

  // ---------------------------------------------------------
  // Ações da rodada
  // ---------------------------------------------------------
  function acertou() {
    if (estado.tela !== 'jogo' || !estado.rodando || estado.pausado || estado.encerrando || !estado.carta) return;

    estado.acertosRodada.push(estado.carta);
    estado.usadas.push(estado.carta);
    estado.carta = null;

    somAcerto();
    vibrar(25);
    mostrarFeedback('+1', 'verde');

    $('#hud-pontos').textContent = String(estado.acertosRodada.length);
    proximaCarta();
  }

  function pular() {
    if (estado.tela !== 'jogo' || !estado.rodando || estado.pausado || estado.encerrando || !estado.carta) return;

    const carta = estado.carta;
    estado.pulosRodada.push(carta);

    // se a fila esvaziou, recarrega antes de devolver a carta pulada ao fim
    if (estado.fila.length === 0) {
      estado.fila = embaralhar(estado.usadas);
      estado.usadas = [];
    }
    estado.fila.push(carta);
    estado.carta = null;

    somPulo();
    vibrar([8, 24, 8]);
    mostrarFeedback('pulou', 'amarelo');

    proximaCarta();
  }

  function encerrarRodada() {
    if (estado.encerrando || estado.tela !== 'jogo') return;

    estado.encerrando = true;
    estado.rodando = false;
    estado.pausado = false;
    limparContagem();
    pararCronometro();
    telas.jogo.classList.remove('urgente');

    const slot = estado.agenda[estado.posAgenda];
    const time = estado.times[slot.time];
    time.pontos += estado.acertosRodada.length;

    somFim();
    renderResumoRodada(slot);
    mostrarTela('rodada');
  }

  function renderResumoRodada(slot) {
    const time = estado.times[slot.time];
    const acertos = estado.acertosRodada.length;

    $('#resumo-time').textContent = time.nome;
    $('#resumo-pontos').textContent = String(acertos);
    $('#resumo-pontos-label').textContent = acertos === 1 ? 'ponto' : 'pontos';
    $('#resumo-total').textContent = `Total do time: ${time.pontos} ${time.pontos === 1 ? 'ponto' : 'pontos'}`;
    $('#resumo-emoji').textContent = acertos >= 5 ? '🔥' : '⏰';

    const itens = [
      ...estado.acertosRodada.map((carta) => ({ carta, acerto: true })),
      ...estado.pulosRodada.map((carta) => ({ carta, acerto: false })),
    ];

    const lista = $('#resumo-cartas');
    if (itens.length === 0) {
      const vazio = document.createElement('p');
      vazio.textContent = 'Nenhuma carta jogada nesta rodada.';
      lista.replaceChildren(vazio);
    } else {
      lista.replaceChildren(
        ...itens.map(({ carta, acerto }) => {
          const linha = document.createElement('div');
          linha.className = `item ${acerto ? 'acerto' : 'pulo'}`;

          const icone = document.createElement('span');
          icone.className = 'icone';
          icone.textContent = acerto ? '✓' : '↷';

          const nome = document.createElement('span');
          nome.className = 'nome';
          nome.textContent = carta.palavra;

          linha.append(icone, nome);
          return linha;
        })
      );
    }

    const ehUltima = estado.posAgenda >= estado.agenda.length - 1;
    const proximo = estado.agenda[estado.posAgenda + 1];
    $('#btn-proximo').textContent = ehUltima
      ? 'Ver resultado final'
      : `Próximo: ${estado.times[proximo.time].nome}`;
  }

  function avancarRodada() {
    if (estado.tela !== 'rodada') return;

    estado.posAgenda += 1;
    if (estado.posAgenda >= estado.agenda.length) {
      finalizarJogo();
    } else {
      iniciarRodada();
    }
  }

  // ---------------------------------------------------------
  // Resultado final
  // ---------------------------------------------------------
  let finalizadoEm = 0;

  function finalizarJogo() {
    pararCronometro();
    esconderMenu();
    estado.rodando = false;
    finalizadoEm = performance.now();

    const ranking = estado.times
      .map((time) => ({ ...time }))
      .sort((a, b) => b.pontos - a.pontos);

    const lista = $('#ranking');
    lista.replaceChildren();

    let posicao = 0;
    let pontosAnterior = null;

    ranking.forEach((time, indice) => {
      if (time.pontos !== pontosAnterior) {
        posicao = indice + 1;
        pontosAnterior = time.pontos;
      }

      const item = document.createElement('li');
      if (posicao === 1) item.classList.add('primeiro');

      const pos = document.createElement('span');
      pos.className = 'pos';
      pos.textContent = posicao === 1 ? '🥇' : posicao === 2 ? '🥈' : posicao === 3 ? '🥉' : `${posicao}º`;

      const nome = document.createElement('span');
      nome.className = 'nome';
      nome.textContent = time.nome;

      const pontos = document.createElement('span');
      pontos.className = 'pts';
      pontos.textContent = `${time.pontos} ${time.pontos === 1 ? 'ponto' : 'pontos'}`;

      item.append(pos, nome, pontos);
      lista.appendChild(item);
    });

    const vencedores = ranking.filter((time) => time.pontos === ranking[0].pontos);
    let titulo;
    if (vencedores.length === 1) {
      titulo = `${ranking[0].nome} venceu!`;
    } else if (vencedores.length === 2) {
      titulo = `${vencedores[0].nome} e ${vencedores[1].nome} empataram!`;
    } else {
      titulo = 'Empate no topo!';
    }

    $('#final-titulo').textContent = titulo;
    $('#final-emoji').textContent = vencedores.length > 1 ? '🤝' : '🏆';

    somVitoria();
    mostrarTela('final');
  }

  // ---------------------------------------------------------
  // Feedback visual
  // ---------------------------------------------------------
  const camadaFeedback = $('#feedback-layer');

  function mostrarFeedback(texto, tipo) {
    const aviso = document.createElement('span');
    aviso.className = `feedback ${tipo}`;
    aviso.textContent = texto;
    aviso.style.setProperty('--dx', `${Math.round(Math.random() * 80 - 40)}px`);

    camadaFeedback.appendChild(aviso);
    setTimeout(() => aviso.remove(), 950);
  }

  // ---------------------------------------------------------
  // Eventos
  // ---------------------------------------------------------
  $('#btn-comecar').addEventListener('click', iniciarJogo);
  $('#btn-acertou').addEventListener('click', acertou);
  $('#btn-pular').addEventListener('click', pular);
  $('#btn-encerrar').addEventListener('click', abrirMenu);
  $('#btn-proximo').addEventListener('click', avancarRodada);
  $('#btn-encerrar-jogo-resumo').addEventListener('click', finalizarJogo);

  $('#btn-reiniciar').addEventListener('click', () => {
    // evita que um toque duplo em "Ver resultado final" reinicie sem querer
    if (performance.now() - finalizadoEm < 600) return;
    iniciarJogo();
  });
  $('#btn-inicio').addEventListener('click', () => mostrarTela('setup'));

  $('#menu-continuar').addEventListener('click', continuarJogo);
  $('#menu-encerrar-rodada').addEventListener('click', encerrarRodadaPeloMenu);
  $('#menu-encerrar-jogo').addEventListener('click', encerrarJogoAgora);
  $('#menu-sair').addEventListener('click', sairParaInicio);

  $('#menu').addEventListener('click', (evento) => {
    if (evento.target === $('#menu')) continuarJogo();
  });

  $('#btn-som').addEventListener('click', () => {
    estado.config.som = !estado.config.som;
    salvarConfig();
    aplicarConfigNaUI();
    if (estado.config.som) somAcerto(); // confirmação sonora ao ligar
  });

  document.addEventListener('keydown', (evento) => {
    const alvo = evento.target;
    const digitando =
      alvo &&
      (alvo.tagName === 'INPUT' || alvo.tagName === 'TEXTAREA' || alvo.isContentEditable);
    if (digitando) return;

    const tecla = evento.key;
    const ehEspaco = tecla === ' ' || tecla === 'Spacebar' || evento.code === 'Space';
    const ehEnter = tecla === 'Enter' || evento.code === 'Enter';
    const ehDireita = tecla === 'ArrowRight' || evento.code === 'ArrowRight';
    const ehPular = ehDireita || tecla === 'p' || tecla === 'P' || evento.code === 'KeyP';
    const ehEsc = tecla === 'Escape' || tecla === 'Esc' || evento.code === 'Escape';

    if (estado.tela === 'jogo') {
      if (evento.repeat) return;

      if (estado.pausado) {
        if (ehEsc) {
          evento.preventDefault();
          continuarJogo();
        }
        return;
      }

      if (ehEsc) {
        evento.preventDefault();
        abrirMenu();
        return;
      }

      if (ehEspaco || ehEnter) {
        evento.preventDefault();
        acertou();
      } else if (ehPular) {
        evento.preventDefault();
        pular();
      }
      return;
    }

    if (estado.tela === 'setup' && ehEnter) {
      evento.preventDefault();
      iniciarJogo();
      return;
    }

    if (estado.tela === 'rodada' && (ehEnter || ehEspaco || ehDireita)) {
      evento.preventDefault();
      avancarRodada();
    }
  });

  // ---------------------------------------------------------
  // Início
  // ---------------------------------------------------------
  aplicarConfigNaUI();
  mostrarTela('setup');
})();
