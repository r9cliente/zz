import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deriveCompanyNameFromSignup,
  validateSimpleCadastroInput,
} from './simpleSignup';

test('deriveCompanyNameFromSignup extracts corporate domain name when non-free email is used', () => {
  assert.equal(deriveCompanyNameFromSignup('Ana Costa', 'ana@clinica-sorriso.com.br'), 'Clinica Sorriso');
  assert.equal(deriveCompanyNameFromSignup('Pedro Silva', 'pedro@gmail.com'), 'Espaço Pedro');
});

test('validateSimpleCadastroInput rejects missing name, bad email, short password, or mismatch', () => {
  const noName = validateSimpleCadastroInput({
    name: 'A',
    email: 'a@b.com',
    password: 'password123',
    confirmPassword: 'password123',
  });
  assert.equal(noName.valid, false);

  const badEmail = validateSimpleCadastroInput({
    name: 'Carlos',
    email: 'invalid-email',
    password: 'password123',
    confirmPassword: 'password123',
  });
  assert.equal(badEmail.valid, false);

  const shortPwd = validateSimpleCadastroInput({
    name: 'Carlos',
    email: 'carlos@empresa.com.br',
    password: '1234567',
    confirmPassword: '1234567',
  });
  assert.equal(shortPwd.valid, false);

  const mismatch = validateSimpleCadastroInput({
    name: 'Carlos',
    email: 'carlos@empresa.com.br',
    password: 'password123',
    confirmPassword: 'password999',
  });
  assert.equal(mismatch.valid, false);
});

test('validateSimpleCadastroInput returns clean tenant payload for valid inputs', () => {
  const ok = validateSimpleCadastroInput({
    name: 'Marina Oliveira',
    email: 'marina@horizontecasa.com.br',
    password: 'minhasenha123',
    confirmPassword: 'minhasenha123',
  });
  assert.equal(ok.valid, true);
  if (ok.valid) {
    assert.equal(ok.data.ownerName, 'Marina Oliveira');
    assert.equal(ok.data.ownerEmail, 'marina@horizontecasa.com.br');
    assert.equal(ok.data.companyName, 'Horizontecasa');
    assert.ok(ok.data.ownerPhone.length >= 10);
  }
});
