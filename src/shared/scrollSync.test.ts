import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeConnectAnchorY,
  computeScrollStepSync,
  computeScrollToStepTop,
  hasScrollSyncChanged,
} from './scrollSync';

test('computeConnectAnchorY sempre posiciona a linha de leitura abaixo do preview fixo no mobile', () => {
  const mobileSmall = computeConnectAnchorY({
    viewportHeight: 667,
    isMobileLayout: true,
    stickyBottom: 320,
  });
  assert.ok(mobileSmall > 320, `anchorY (${mobileSmall}) precisa ficar abaixo de stickyBottom (320)`);
  assert.ok(mobileSmall <= 667 - 72);

  const mobileStandard = computeConnectAnchorY({
    viewportHeight: 844,
    isMobileLayout: true,
    stickyBottom: 360,
  });
  assert.ok(mobileStandard > 360);
  assert.ok(mobileStandard < 500);

  const desktop = computeConnectAnchorY({
    viewportHeight: 900,
    isMobileLayout: false,
    stickyBottom: 0,
  });
  assert.equal(desktop, Math.round(900 * 0.42));
});

test('computeScrollStepSync sincroniza passo ativo e barras de progresso sem desalinhamento', () => {
  const anchorY = 420;
  // Passos espaçados a cada 200px
  const metrics = [
    { top: 100, height: 120 }, // trigger 124
    { top: 300, height: 120 }, // trigger 324
    { top: 500, height: 120 }, // trigger 524
    { top: 700, height: 120 }, // trigger 724
    { top: 900, height: 120 }, // trigger 924
  ];

  const state = computeScrollStepSync(metrics, anchorY, 812);
  assert.equal(state.activeStep, 2);
  assert.equal(state.lineProgress[0], 1); // linha 1->2 completa porque passo 2 já está ativo
  assert.ok(state.lineProgress[1] > 0.45 && state.lineProgress[1] < 0.52); // ~96/200 = 0.48
  assert.equal(state.lineProgress[2], 0);
  assert.equal(state.lineProgress[3], 0);

  // Antes de entrar na seção, mantém passo 1 e linhas zeradas
  const before = computeScrollStepSync(
    metrics.map((m) => ({ ...m, top: m.top + 600 })),
    anchorY,
    812,
  );
  assert.equal(before.activeStep, 1);
  assert.deepEqual(before.lineProgress, [0, 0, 0, 0]);
});

test('computeScrollStepSync ativa passo final com segurança quando card está totalmente visível', () => {
  const anchorY = 430;
  const metrics = [
    { top: -400, height: 120 },
    { top: -200, height: 120 },
    { top: 20, height: 120 },
    { top: 260, height: 120 }, // trigger 284 <= 430
    { top: 510, height: 120 }, // bottom 630 <= 800, dentro da janela visível
  ];
  const state = computeScrollStepSync(metrics, anchorY, 812);
  assert.equal(state.activeStep, 5);
  assert.deepEqual(state.lineProgress, [1, 1, 1, 1]);
});

test('computeScrollToStepTop e hasScrollSyncChanged garantem navegação limpa sem re-render desnecessário', () => {
  const targetY = computeScrollToStepTop({
    currentScrollY: 500,
    cardTop: 720,
    anchorY: 420,
    offsetPx: 16,
  });
  assert.equal(targetY, 816);

  assert.equal(hasScrollSyncChanged(2, [1, 0.5, 0, 0], 2, [1, 0.501, 0, 0]), false);
  assert.equal(hasScrollSyncChanged(2, [1, 0.5, 0, 0], 2, [1, 0.52, 0, 0]), true);
  assert.equal(hasScrollSyncChanged(2, [1, 0.5, 0, 0], 3, [1, 0.5, 0, 0]), true);
});
