# Design system — Ingressos Invictus

Guia do visual das **páginas públicas** (evento, compra e confirmação). Gerado com a skill
`ui-ux-pro-max` (padrão "Event landing" + estilo "Vibrant & Block-based" + par de fontes
"Sports/Fitness") e adaptado à identidade da Atlética: preto, verde neon, roxo e o Puma.

O código que aplica tudo isto está em [`src/app/site.css`](../../src/app/site.css). O painel
`/admin` e a portaria **não** usam este guia (eles ficam no `globals.css`).

## 1. Cores

| Papel | Token | Valor | Onde usar |
| --- | --- | --- | --- |
| Fundo | `--bg` | `#050805` | Fundo de todas as páginas |
| Painel | `--panel` | `#0d120d` | Cartões e blocos |
| Verde neon (marca) | `--neon` | `#8de03b` | Botão principal, preços, "ok" |
| Texto sobre o verde | `--neon-ink` | `#061005` | Texto de botões verdes |
| Destaque da festa | `--hl` | cor do painel (roxo `#a63cff` na Chopada) | Etiquetas, sombras duras, brilhos |
| Creme | `--cream` | `#f6f1da` | Títulos |
| Texto | `--text` / `--muted` | `#eef0e6` / `#a7b29c` | Parágrafos / textos de apoio |
| Linhas | `--hairline` | branco 9% | Bordas discretas de cartões |
| Aviso / erro | `--warn` / `--danger` | `#ffc94a` / `#ff6b5b` | Só para estados, nunca decoração |

Regras:
- O **verde é da ação**: só um botão verde principal por tela.
- O **roxo vem do painel** (cor de destaque da festa). Sem cor definida, `--hl` vira o verde.
- Texto normal precisa de contraste de pelo menos 4,5:1. Texto cinza (`--muted`) só em apoio.

## 2. Tipografia

| Uso | Fonte | Token |
| --- | --- | --- |
| Títulos grandes | Bowlby One | `--font-display` |
| Palavra em destaque (pincel) | Knewave | `--font-brush` |
| Rótulos, botões, números | Barlow Condensed (600–800) | `--font-label` |
| Texto corrido | Barlow (400–700) | `--font-body` |
| Frase manuscrita | Kalam | `--font-hand` |

- Texto corrido: 16px, altura de linha 1,55. Nunca abaixo de 12px.
- Rótulos em MAIÚSCULAS com espaçamento entre letras (0,06em a 0,28em).
- Preços e contagens usam `font-variant-numeric: tabular-nums` (os números não "dançam").

## 3. Espaços, cantos e movimento

- Espaçamento em múltiplos de 4px: `--s-1` (4) · `--s-2` (8) · `--s-3` (12) · `--s-4` (16) ·
  `--s-5` (24) · `--s-6` (32) · `--s-7` (48) · `--s-8` (64).
- Cantos: `--r-sm` 10 · `--r-md` 14 (campos) · `--r-lg` 20 (cartões) · `--r-pill` (pílulas).
- Movimento: `--t-fast` 140ms (toque) · `--t-base` 220ms (mudança de estado) · `--t-slow` 480ms
  (entrada). Sempre com `--ease-out`; só anima `transform` e `opacity`.
- Quem ativa "reduzir movimento" no aparelho vê tudo parado (faixa animada inclusive).

## 4. Componentes

- **Botão principal** (`.btn`): verde com "degrau" embaixo; sobe 2px no hover e afunda ao tocar.
  Altura mínima de 48px (alvo de toque confortável no celular).
- **Botão secundário** (`.btn-ghost`): só borda; a borda fica verde no hover.
- **Etiqueta torta** (`.hero-tags li`): borda + sombra dura de 3px, alternando roxo e verde.
- **Folhinha de data** (`.date-block`): dia em creme, mês em verde, levemente girada.
- **Ingresso** (`.ticket`): duas partes com furinhos recortados e linha picotada; preço e botão
  ficam juntos no canhoto, com a taxa e o total sempre visíveis (sem taxa escondida).
- **Etapas** (`.stepper`): 3 pílulas; a atual é verde, as concluídas ganham ✓.
- **Cartão de status** (`.status-card`): fita colorida no topo; verde aceso quando aprovado.
- **Faixa animada** (`.marquee`): decorativa (`aria-hidden`), só repete dados reais da festa.

## 5. Página do evento (ordem das seções)

1. Topo: quem apresenta → nome da festa → atrações → data e local → botão de compra → contagem
   regressiva. No computador, o cartaz oficial fica à direita.
2. Faixa animada.
3. Informações rápidas (data, horário, local, classificação).
4. Ingressos.
5. Como funciona.
6. Regras de entrada (+ camarote, quando existir).
7. Sobre a festa + cartaz.
8. Celular: barra fixa de compra no rodapé.

## 6. Artes por festa

Os arquivos ficam em `public/images` e são encontrados pelo nome do cartaz:

| Arquivo | Tamanho | Uso |
| --- | --- | --- |
| `cartaz-<festa>.webp` | retrato | Cartaz oficial (escolhido no painel) |
| `banner-<festa>.webp` | largo, ~2400×1000, **sem texto** | Fundo do topo da página do evento |
| `og-<festa>.jpg` | 1200×630 | Prévia do link no WhatsApp/Instagram |

Se o banner ou a imagem de compartilhamento não existirem, o site funciona igual: o topo usa o
fundo de cetim e a prévia do link usa o cartaz.

## 7. Checklist antes de publicar uma mudança visual

- [ ] Conferido em 390px (celular) e 1440px (computador), sem rolagem para os lados.
- [ ] Foco do teclado visível em links, botões e campos.
- [ ] Nenhum texto importante só dentro de imagem.
- [ ] Preço, taxa e total aparecem antes de pagar.
- [ ] `npm run typecheck` e `npm test` passando.
