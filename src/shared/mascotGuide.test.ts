import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeArrivalRestPosition,
  computeDragBezierPoint,
  pickMascotStartPoint,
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
