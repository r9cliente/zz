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

test('computeScrollStepSync preserva o passo 4 e só antecipa passo 5 no mobile após >=72% de avanço', () => {
  const anchorY = 430;
  // Passos espaçados a cada 250px: trigger4 = 284, trigger5 = 534 -> avanço = (430-284)/250 = 0.584
  const midStep4 = [
    { top: -490, height: 120 },
    { top: -240, height: 120 },
    { top: 10, height: 120 },
    { top: 260, height: 120 }, // trigger 284 <= 430
    { top: 510, height: 120 }, // trigger 534 > 430, bottom 630 <= 800
  ];
  assert.equal(computeScrollStepSync(midStep4, anchorY, 812, { allowEarlyLastStep: false }).activeStep, 4);
  assert.equal(computeScrollStepSync(midStep4, anchorY, 812, { allowEarlyLastStep: true }).activeStep, 4);

  // Avanço de 78% do passo 4 -> trigger4 = 235, trigger5 = 485 -> (430-235)/250 = 0.78
  const lateStep4 = midStep4.map((m) => ({ ...m, top: m.top - 49 }));
  assert.equal(computeScrollStepSync(lateStep4, anchorY, 812, { allowEarlyLastStep: false }).activeStep, 4);
  const mobileEnd = computeScrollStepSync(lateStep4, anchorY, 812, { allowEarlyLastStep: true });
  assert.equal(mobileEnd.activeStep, 5);
  assert.deepEqual(mobileEnd.lineProgress, [1, 1, 1, 1]);
});

test('computeScrollStepSync mantém janela igual e visível para todos os 5 passos no desktop', () => {
  const vh = 900;
  const anchorY = computeConnectAnchorY({ viewportHeight: vh, isMobileLayout: false, stickyBottom: 0 });
  const pitch = 270;
  const hits: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

  for (let scrollOffset = 0; scrollOffset <= 1800; scrollOffset += 10) {
    const metrics = [0, 1, 2, 3, 4].map((idx) => ({
      top: 500 + idx * pitch - scrollOffset,
      height: 150,
    }));
    const state = computeScrollStepSync(metrics, anchorY, vh, { allowEarlyLastStep: false });
    hits[state.activeStep] += 10;
  }

  assert.ok(hits[1] >= 250, `Passo 1 muito curto: ${hits[1]}px`);
  assert.ok(hits[2] >= 250, `Passo 2 muito curto: ${hits[2]}px`);
  assert.ok(hits[3] >= 250, `Passo 3 muito curto: ${hits[3]}px`);
  assert.ok(hits[4] >= 250, `Passo 4 muito curto (pulado!): ${hits[4]}px`);
  assert.ok(hits[5] >= 250, `Passo 5 muito curto: ${hits[5]}px`);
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
