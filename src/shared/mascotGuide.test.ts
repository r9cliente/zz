import test from 'node:test';
import assert from 'node:assert/strict';
import {
  collectRelevantObstacles,
  computeArrivalRestPosition,
  computeDragBezierPoint,
  computeDragDurationMs,
  pickMascotStartPoint,
  planObstacleAwarePath,
  samplePlannedTrajectory,
  selectBestCtaTarget,
  shouldIgnoreMascotTrigger,
} from './mascotGuide';

test('pickMascotStartPoint chooses nearest viewport edge outside bounds', () => {
  const rightEntry = pickMascotStartPoint(1320, 420, 1440, 900);
  assert.ok(rightEntry.x > 1440);

  const leftEntry = pickMascotStartPoint(80, 420, 1440, 900);
  assert.ok(leftEntry.x < 0);

  const topEntry = pickMascotStartPoint(700, 40, 1440, 900);
  assert.ok(topEntry.y < 0);

  const bottomEntry = pickMascotStartPoint(700, 860, 1440, 900);
  assert.ok(bottomEntry.y > 900);
});

test('computeDragBezierPoint starts at cursor, arcs mid-flight, and lands on CTA center', () => {
  const start = { x: 400, y: 500 };
  const target = { x: 1280, y: 32 };

  const p0 = computeDragBezierPoint(0, start, target);
  assert.equal(p0.x, start.x);
  assert.equal(p0.y, start.y);

  const pMid = computeDragBezierPoint(0.5, start, target);
  assert.ok(pMid.x > start.x && pMid.x < target.x);
  // Arc should deviate from the straight line midpoint (y = 266)
  assert.ok(pMid.y < 266);

  const p1 = computeDragBezierPoint(1, start, target);
  assert.equal(Math.round(p1.x), target.x);
  assert.equal(Math.round(p1.y), target.y);
});

test('selectBestCtaTarget prefers fully visible high-priority Começar Agora button', () => {
  const candidates = [
    // Sticky header button (top right, fully visible, priority 2)
    { left: 1200, top: 12, width: 168, height: 40, priority: 2 },
    // Off-screen lower CTA
    { left: 600, top: 1400, width: 180, height: 48, priority: 1 },
    // Visible hero button (priority 1)
    { left: 520, top: 380, width: 180, height: 44, priority: 1 },
  ];

  const picked = selectBestCtaTarget(candidates, 1440, 900, { x: 700, y: 500 });
  assert.ok(picked);
  assert.equal(picked.index, 0);
  assert.equal(picked.center.x, 1284);
  assert.equal(picked.center.y, 32);
});

test('selectBestCtaTarget returns null when no candidate is visible', () => {
  const picked = selectBestCtaTarget(
    [{ left: 200, top: -200, width: 140, height: 40 }],
    1440,
    900,
    { x: 500, y: 500 },
  );
  assert.equal(picked, null);
});

test('shouldIgnoreMascotTrigger allows right-click & long-press on video shield, ignores editable fields', () => {
  // Editable fields always ignored
  assert.equal(
    shouldIgnoreMascotTrigger({
      triggerType: 'contextmenu',
      tagName: 'INPUT',
      isContentEditable: false,
      insideInteractiveControl: true,
      insideVideoShield: false,
    }),
    true,
  );
  assert.equal(
    shouldIgnoreMascotTrigger({
      triggerType: 'longpress',
      tagName: 'TEXTAREA',
      isContentEditable: false,
      insideInteractiveControl: true,
      insideVideoShield: false,
    }),
    true,
  );

  // Video shields ALWAYS trigger for both contextmenu and longpress
  assert.equal(
    shouldIgnoreMascotTrigger({
      triggerType: 'contextmenu',
      tagName: 'DIV',
      isContentEditable: false,
      insideInteractiveControl: false,
      insideVideoShield: true,
    }),
    false,
  );
  assert.equal(
    shouldIgnoreMascotTrigger({
      triggerType: 'longpress',
      tagName: 'DIV',
      isContentEditable: false,
      insideInteractiveControl: true,
      insideVideoShield: true,
    }),
    false,
  );

  // Right-click on regular button/page triggers mascot; long-press on normal link is ignored
  assert.equal(
    shouldIgnoreMascotTrigger({
      triggerType: 'contextmenu',
      tagName: 'BUTTON',
      isContentEditable: false,
      insideInteractiveControl: true,
      insideVideoShield: false,
    }),
    false,
  );
  assert.equal(
    shouldIgnoreMascotTrigger({
      triggerType: 'longpress',
      tagName: 'A',
      isContentEditable: false,
      insideInteractiveControl: true,
      insideVideoShield: false,
    }),
    true,
  );
});

test('computeArrivalRestPosition keeps mascot inside viewport near top-right header CTA', () => {
  const rest = computeArrivalRestPosition({ x: 1320, y: 32 }, 1440, 900);
  assert.ok(rest.mascotX >= 56 && rest.mascotX <= 1440 - 56);
  assert.ok(rest.mascotY >= 56 && rest.mascotY <= 900 - 56);
  assert.equal(rest.bubbleAlign, 'left');
});

test('collectRelevantObstacles filters tiny icons, full-section wrappers, off-screen boxes, and target CTA', () => {
  const ctaRect = { left: 1200, top: 12, width: 170, height: 42 };
  const raw = [
    { left: 10, top: 10, width: 14, height: 14 }, // too tiny
    { left: 0, top: 0, width: 1380, height: 760 }, // full section wrapper
    { left: 1205, top: 14, width: 160, height: 40 }, // overlaps target CTA
    { left: 500, top: 1200, width: 220, height: 120 }, // offscreen below
    { left: 420, top: 280, width: 240, height: 96 }, // valid foreground card
    { left: 424, top: 284, width: 232, height: 88 }, // near-duplicate overlapping card
    { left: 780, top: 180, width: 160, height: 64 }, // valid second element
  ];

  const kept = collectRelevantObstacles(raw, 1440, 900, ctaRect);
  assert.equal(kept.length, 2);
  assert.equal(kept[0].left, 420);
  assert.equal(kept[1].left, 780);
});

test('planObstacleAwarePath steers laterally around a compact blocking card and converges on endpoints', () => {
  const start = { x: 260, y: 460 };
  const target = { x: 1180, y: 460 };
  const card = { left: 660, top: 430, width: 110, height: 60 };

  const plan = planObstacleAwarePath(start, target, [card], 1440, 900);
  assert.ok(plan.obstaclesDodgedCount >= 1);
  assert.ok(plan.totalLength > target.x - start.x);

  const p0 = samplePlannedTrajectory(plan, 0, 900);
  assert.equal(p0.x, start.x);
  assert.equal(p0.y, start.y);
  assert.equal(p0.locomotion, 'idle');

  // Mid-path should visibly deviate vertically away from straight line y=460
  let maxVerticalDeviation = 0;
  for (let i = 1; i <= 20; i += 1) {
    const s = samplePlannedTrajectory(plan, i / 21, 900);
    maxVerticalDeviation = Math.max(maxVerticalDeviation, Math.abs(s.y - 460));
    assert.ok(s.x >= 0 && s.x <= 1440);
    assert.ok(s.y >= 0 && s.y <= 900);
  }
  assert.ok(maxVerticalDeviation >= 20, `Expected lateral dodge deviation >= 20px, got ${maxVerticalDeviation}`);

  const p1 = samplePlannedTrajectory(plan, 1, 900);
  assert.equal(Math.round(p1.x), target.x);
  assert.equal(Math.round(p1.y), target.y);
  assert.equal(p1.locomotion, 'idle');
});

test('planObstacleAwarePath plans parabolic jump arcs when crossing wide blocking elements', () => {
  const start = { x: 320, y: 660 };
  const target = { x: 1260, y: 56 };
  // Wide hero video/dashboard card sitting squarely along the diagonal path
  const wideObstacle = { left: 480, top: 240, width: 520, height: 220 };

  const plan = planObstacleAwarePath(start, target, [wideObstacle], 1440, 900);
  assert.ok(plan.jumpsCount >= 1, 'Expected at least 1 planned jump arc over wide obstacle');
  assert.ok(plan.obstaclesDodgedCount >= 1);

  let maxJumpHeight = 0;
  let sawJumping = false;
  let sawLanding = false;
  let prevStride = -1;

  for (let i = 1; i < 40; i += 1) {
    const s = samplePlannedTrajectory(plan, i / 40, 900);
    if (s.jumpHeightPx > maxJumpHeight) maxJumpHeight = s.jumpHeightPx;
    if (s.locomotion === 'jumping') sawJumping = true;
    if (s.locomotion === 'landing') sawLanding = true;
    assert.ok(s.stridePhase >= prevStride, 'stridePhase must increase monotonically');
    prevStride = s.stridePhase;
  }

  assert.ok(sawJumping, 'Expected jumping locomotion state while vaulting obstacle');
  assert.ok(sawLanding, 'Expected landing locomotion state on touchdown');
  assert.ok(maxJumpHeight >= 28, `Expected visible jump height >= 28px, got ${maxJumpHeight}`);
});

test('computeDragDurationMs scales smoothly with path length and respects reduced motion', () => {
  assert.equal(computeDragDurationMs(950, true), 320);
  assert.equal(computeDragDurationMs(200, false), 760);
  assert.ok(computeDragDurationMs(900, false) > 950 && computeDragDurationMs(900, false) < 1200);
  assert.equal(computeDragDurationMs(2000, false), 1400);
});

