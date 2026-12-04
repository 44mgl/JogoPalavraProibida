# 🚫 Palavra Proibida

Jogo de festa no estilo "palavra proibida": um jogador descreve a palavra do topo da carta **sem falar nenhuma das palavras proibidas**, enquanto o time tenta adivinhar dentro do tempo.

Feito só com **HTML, CSS e JavaScript puro** — sem instalação, sem servidor e sem internet.

## Como rodar

1. Abra a pasta do projeto.
2. Dê dois cliques em `index.html`.

Pronto. Se quiser recarregamento automático enquanto mexe no código, abra a pasta no VS Code e use a extensão **Live Server**.

## Como jogar

1. Escolha tempo, número de times, rodadas e dificuldade.
2. Toque em **Começar o jogo**.
3. Espere a contagem 3, 2, 1.
4. O jogador da vez descreve a palavra grande sem falar, soletrar ou escrever as palavras em vermelho.
5. **Acertou** soma 1 ponto e vira a próxima carta.
6. **Pular** manda a carta para o fim do baralho.
7. Quando o tempo acaba, a vez passa para o próximo time.
8. Para pausar ou encerrar o jogo antes do fim, toque em **☰** no topo e escolha a opção.
9. No fim, aparece o ranking com o vencedor (ou o empate).

### Celular deitado

O jogo funciona em paisagem: a carta fica grande à esquerda e os botões **Pular** e **Acertou** viram uma coluna à direita, fáceis de tocar com o polegar. Na tela inicial, o painel de configuração e o botão de começar se organizam em duas colunas para caber na altura.

### Encerrar o jogo

- **☰** durante a rodada → pausa, encerra só a rodada ou encerra o jogo e mostra o placar.
- Na tela de fim de rodada também existe o link **Encerrar o jogo e ver o placar**.
- O placar final sempre aparece antes de reiniciar.

### Atalhos de teclado

| Tecla | Ação |
| --- | --- |
| `Espaço` / `Enter` | Acertou |
| `→` / `P` | Pular |
| `Esc` | Pausar / menu de encerrar |
| `Enter` | Começar / avançar telas |

## Estrutura

```
index.html    → telas e estrutura
style.css     → visual e responsividade
script.js     → sorteio, cronômetro, times e placar
palavras.js   → o baralho de cartas
```

O baralho é embaralhado com o algoritmo Fisher-Yates, então as cartas não se repetem até o baralho acabar. As cartas já usadas são recicladas automaticamente quando a fila esvazia.

As preferências (tempo, times, dificuldade, som) ficam salvas no `localStorage` do navegador.

## Como adicionar palavras

Abra `palavras.js` e adicione uma carta no formato:

```js
{ palavra: 'TRAVESSEIRO', categoria: 'objetos', dificuldade: 'facil', proibidas: ['CAMA', 'DORMIR', 'ALMOFADA', 'SONO', 'PENA'] },
```

- `dificuldade`: `facil`, `medio` ou `dificil`
- `categoria`: aparece no topo da carta (texto livre)
- `proibidas`: 4 a 6 palavras funciona bem

## Publicar online

Como são apenas arquivos estáticos, dá para publicar de graça em:

- **GitHub Pages** (suba a pasta no GitHub e ative o Pages)
- **Netlify** (arraste a pasta no painel)
- **Vercel** (importe o repositório)

## Personalização rápida

- **Cores**: variáveis no topo de `style.css` (`--verde`, `--vermelho`, `--amarelo` etc.)
- **Tempo padrão**: `CONFIG_PADRAO` em `script.js`
- **Quantidade de rodadas/time**: opções no `index.html` (bloco `data-config="rodadas"`)
