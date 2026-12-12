export interface SimpleCadastroInput {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
}

export interface SimpleCadastroValidationOk {
  valid: true;
  data: {
    ownerName: string;
    ownerEmail: string;
    companyName: string;
    ownerPhone: string;
  };
}

export interface SimpleCadastroValidationErr {
  valid: false;
  error: string;
}

export type SimpleCadastroValidation =
  | SimpleCadastroValidationOk
  | SimpleCadastroValidationErr;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const FREE_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'hotmail.com',
  'outlook.com',
  'live.com',
  'yahoo.com',
  'yahoo.com.br',
  'icloud.com',
  'uol.com.br',
  'bol.com.br',
  'terra.com.br',
  'proton.me',
  'protonmail.com',
]);

/**
 * Derives a clean default workspace/company name for ultra-simple signup
 * (matching the zero-friction /cadastro flow where the tenant only enters
 * Name + Email + Password or clicks Google).
 */
export function deriveCompanyNameFromSignup(ownerName: string, ownerEmail: string): string {
  const cleanEmail = ownerEmail.trim().toLowerCase();
  const domainPart = cleanEmail.split('@')[1] ?? '';

  if (domainPart && !FREE_EMAIL_DOMAINS.has(domainPart)) {
    const root = domainPart.split('.')[0] ?? '';
    if (root.length >= 2) {
      return root
        .split(/[-_]+/)
        .filter(Boolean)
        .map((segment) => segment.charAt(0).toUpperCase() + segment.slice(1))
        .join(' ');
    }
  }

  const firstName = ownerName.trim().split(/\s+/)[0] ?? '';
  if (firstName.length >= 2) {
    return `Espaço ${firstName}`;
  }
  return 'Meu Negócio';
}

export function validateSimpleCadastroInput(
  input: SimpleCadastroInput,
): SimpleCadastroValidation {
  const ownerName = input.name.trim();
  const ownerEmail = input.email.trim().toLowerCase();
  const password = input.password;
  const confirmPassword = input.confirmPassword;

  if (ownerName.length < 2) {
    return { valid: false, error: 'Informe como podemos te chamar (mínimo 2 caracteres).' };
  }
  if (!EMAIL_RE.test(ownerEmail)) {
    return { valid: false, error: 'Informe um endereço de e-mail válido.' };
  }
  if (password.length < 8) {
    return { valid: false, error: 'A senha precisa ter no mínimo 8 caracteres.' };
  }
  if (password !== confirmPassword) {
    return { valid: false, error: 'As senhas não conferem. Verifique e tente novamente.' };
  }

  return {
    valid: true,
    data: {
      ownerName,
      ownerEmail,
      companyName: deriveCompanyNameFromSignup(ownerName, ownerEmail),
      // Tenant connects real WhatsApp number right inside the panel via QR Code or Official API
      ownerPhone: '11999990000',
    },
  };
}
