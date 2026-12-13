import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOnboardingTrackEvent,
  getOnboardingPopoverCopy,
  validateQuickOnboardingInput,
} from './onboardingTrigger';

test('buildOnboardingTrackEvent records direct click cleanly with original buttonId', () => {
  const ev = buildOnboardingTrackEvent({
    source: 'direct_click',
    buttonId: 'cta-header-comecar-agora',
    buttonLabel: 'Começar Agora',
    sectionId: 'header',
    pagePath: '/',
    gesture: 'click',
    triggeredAt: '2026-12-12T04:00:00.000Z',
  });

  assert.equal(ev.eventName, 'cta_direct_click');
  assert.equal(ev.buttonId, 'cta-header-comecar-agora');
  assert.equal(ev.label, 'Começar Agora');
  assert.equal(ev.sectionId, 'header');
  assert.equal(ev.pagePath, '/');
  assert.equal(ev.gesture, 'click');
});

test('buildOnboardingTrackEvent distinguishes Verdinho right-click and Laranjinha long-press drags', () => {
  const greenDrag = buildOnboardingTrackEvent({
    source: 'mascot_drag',
    buttonId: 'cta-header-comecar-agora',
    buttonLabel: 'Começar Agora',
    sectionId: 'header',
    pagePath: '/',
    mascotKind: 'green',
    gesture: 'contextmenu',
    triggeredAt: '2026-12-12T04:01:00.000Z',
  });

  assert.equal(greenDrag.eventName, 'cta_mascot_drag');
  assert.equal(greenDrag.buttonId, 'cta-header-comecar-agora-mascot-drag');
  assert.match(greenDrag.label, /Verdinho/);
  assert.match(greenDrag.label, /botao-direito/);

  const orangeHold = buildOnboardingTrackEvent({
    source: 'mascot_drag',
    buttonId: 'cta-header-comecar-agora',
    buttonLabel: 'Começar Agora',
    sectionId: 'advogados-hero',
    pagePath: '/advogados',
    mascotKind: 'orange',
    gesture: 'longpress',
    triggeredAt: '2026-12-12T04:02:00.000Z',
  });

  assert.equal(orangeHold.eventName, 'cta_mascot_drag');
  assert.equal(orangeHold.mascotKind, 'orange');
  assert.match(orangeHold.label, /Laranjinha/);
  assert.match(orangeHold.label, /segurar/);
});

test('getOnboardingPopoverCopy returns tailored copy for direct click vs Verdinho vs Laranjinha', () => {
  const direct = getOnboardingPopoverCopy({ source: 'direct_click' });
  assert.match(direct.headline, /Ative seu WhatsApp IA/);

  const green = getOnboardingPopoverCopy({ source: 'mascot_drag', mascotKind: 'green' });
  assert.match(green.headline, /Verdinho trouxe você até aqui/);

  const orange = getOnboardingPopoverCopy({ source: 'mascot_drag', mascotKind: 'orange' });
  assert.match(orange.headline, /Laranjinha trouxe você até aqui/);
});

test('validateQuickOnboardingInput rejects missing name, invalid email, or short password', () => {
  assert.equal(
    validateQuickOnboardingInput({
      ownerName: 'A',
      companyName: '',
      ownerEmail: 'ana@empresa.com',
      password: 'password123',
      nicheId: 'clinica',
    }).valid,
    false,
  );

  assert.equal(
    validateQuickOnboardingInput({
      ownerName: 'Ana Paula',
      companyName: '',
      ownerEmail: 'invalido',
      password: 'password123',
      nicheId: 'clinica',
    }).valid,
    false,
  );

  assert.equal(
    validateQuickOnboardingInput({
      ownerName: 'Ana Paula',
      companyName: '',
      ownerEmail: 'ana@empresa.com',
      password: '123',
      nicheId: 'clinica',
    }).valid,
    false,
  );
});

test('validateQuickOnboardingInput derives company name when blank and preserves explicit company name', () => {
  const derived = validateQuickOnboardingInput({
    ownerName: 'Rafael Silva',
    companyName: '',
    ownerEmail: 'rafael@solarisenergia.com.br',
    password: 'securePassword1',
    nicheId: 'solar',
  });
  assert.equal(derived.valid, true);
  assert.equal(derived.data?.companyName, 'Solarisenergia');
  assert.equal(derived.data?.nicheId, 'solar');

  const explicit = validateQuickOnboardingInput({
    ownerName: 'Rafael Silva',
    companyName: 'Solaris Engenharia',
    ownerEmail: 'rafael@gmail.com',
    password: 'securePassword1',
    nicheId: 'solar',
  });
  assert.equal(explicit.valid, true);
  assert.equal(explicit.data?.companyName, 'Solaris Engenharia');

  const blankNiche = validateQuickOnboardingInput({
    ownerName: 'Beatriz Lima',
    companyName: 'Loja Bela',
    ownerEmail: 'bia@lojabela.com.br',
    password: 'securePassword1',
    nicheId: '',
  });
  assert.equal(blankNiche.valid, true);
  assert.equal(blankNiche.data?.nicheId, 'ecommerce');
});
