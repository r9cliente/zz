import { useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Eye,
  Landmark,
  Lock,
  Scale,
  Scissors,
  ShieldCheck,
  Smile,
  Sparkles,
  Stethoscope,
  Zap,
} from 'lucide-react';
import type { NicheCatalogItem } from '../api';
import { formatBRL } from '../../shared/consortium';
import type { NicheId } from '../../shared/niches';
import type { ProfessionKey } from '../../shared/professionPlaybooks';
import { PLAN_LIST, PLAN_SPECS, type PlanId } from '../../shared/tenants';
import type { TenantKnowledgeInput } from '../../shared/tenantKnowledge';
import { trackDedicatedCtaEvent, useSiteAnalyticsTracker } from '../siteTracker';
import {
  buildOnboardingTrackEvent,
  type OnboardingTriggerContext,
} from '../../shared/onboardingTrigger';
import {
  CompanyIntelligenceFields,
  createEmptyCompanyIntelligenceDraft,
  draftToCompanyProfileInput,
} from './CompanyIntelligenceFields';
import { LandingHowToConnectExact } from './LandingHowToConnectExact';
import { DedicatedProfessionSpotlight } from './LandingProfessionsSpotlight';
import { CookieConsentBanner } from './CookieConsentBanner';
import { MascotCursorGuide, type MascotArrivalInfo } from './MascotCursorGuide';
import { OnboardingModalPopover } from './OnboardingModalPopover';
import { ThemeToggleButton } from './ThemeProvider';
import type { WhatsAppBotModeUpdateInput } from '../../shared/whatsappBotMode';

export type NicheSalesProfession = ProfessionKey;

interface NicheSalesPageProps {
  profession: NicheSalesProfession;
  niches: NicheCatalogItem[];
  activeTenantName?: string;
  onProvisionTenant: (payload: {
    companyName: string;
    ownerName: string;
    ownerEmail: string;
    ownerPhone: string;
    nicheId: string;
    planId: PlanId;
    companyProfile?: TenantKnowledgeInput;
    runInitialScan?: boolean;
    whatsappBotMode?: WhatsAppBotModeUpdateInput;
  }) => Promise<void>;
  onOpenSignup?: () => void;
  onOpenWorkspace: () => void;
  onNavigateHome: () => void;
}

interface VerticalCopy {
  pagePath:
    | '/advogados'
    | '/dentistas'
    | '/medicos'
    | '/contadores'
    | '/imobiliarias'
    | '/estetica'
    | '/consorcio'
    | '/nail-design'
    | '/barbeiro'
    | '/lash';
  heroSectionId:
    | 'advogados-hero'
    | 'dentistas-hero'
    | 'medicos-hero'
    | 'contadores-hero'
    | 'imobiliarias-hero'
    | 'estetica-hero'
    | 'consorcio-hero'
    | 'nail-design-hero'
    | 'barbeiro-hero'
    | 'lash-hero';
  nicheId: NicheId;
  badgeLabel: string;
  heroTitleStart: string;
  heroHighlight: string;
  heroTitleEnd: string;
  heroSubtitle: string;
  heroPrimaryCta: string;
  heroPrimaryTrackId: string;
  heroSecondaryNote: string;
  signupEyebrow: string;
  signupTitle: string;
  signupSubtitle: string;
  companyFieldLabel: string;
  companyPlaceholder: string;
  ownerPlaceholder: string;
  emailPlaceholder: string;
  submitLabel: string;
  pricingTitle: string;
  pricingSubtitle: string;
  faqs: Array<{ question: string; answer: string }>;
  footerTagline: string;
}

const PROFESSION_HERO_ICONS: Record<NicheSalesProfession, typeof Scale> = {
  advogados: Scale,
  dentistas: Smile,
  medicos: Stethoscope,
  contadores: Calculator,
  imobiliarias: Building2,
  estetica: Sparkles,
  consorcio: Landmark,
  nail_design: Sparkles,
  barbeiro: Scissors,
  lash: Eye,
};

const VERTICAL_COPY: Record<NicheSalesProfession, VerticalCopy> = {
  advogados: {
    pagePath: '/advogados',
    heroSectionId: 'advogados-hero',
    nicheId: 'advocacia',
    badgeLabel: 'ZapSaaSPro Jurídico · Conformidade OAB (Provimento 205/2021)',
    heroTitleStart: 'Atendimento jurídico no',
    heroHighlight: 'WhatsApp',
    heroTitleEnd: 'enquanto você advoga',
    heroSubtitle:
      'Triagem inicial ética, transcrição automática de áudios longos, coleta organizada de documentos (CNIS, CTPS, TRCT e contratos) e agendamento de consultas sem interromper suas audiências ou petições.',
    heroPrimaryCta: 'Criar assistente jurídico grátis',
    heroPrimaryTrackId: 'cta-advogados-criar-conta',
    heroSecondaryNote:
      '14 dias grátis · Sobriedade OAB garantida · 3 agentes jurídicos pré-configurados',
    signupEyebrow: 'Exclusivo para Escritórios de Advocacia',
    signupTitle: 'Ative o WhatsApp IA do seu escritório em menos de 2 minutos',
    signupSubtitle:
      'Seu ambiente já nasce configurado com triagem trabalhista, previdenciária, cível e família, modelos éticos de protocolo e agenda integrada.',
    companyFieldLabel: 'Nome do escritório',
    companyPlaceholder: 'Ex: Silva & Mendonça Advocacia',
    ownerPlaceholder: 'Ex: Dra. Carolina Mendes',
    emailPlaceholder: 'contato@seuescritorio.adv.br',
    submitLabel: 'Criar ambiente jurídico agora',
    pricingTitle: 'Planos para Escritórios de Advocacia',
    pricingSubtitle:
      'Comece grátis por 14 dias e escale conforme o volume de atendimentos e sócios do seu escritório.',
    faqs: [
      {
        question: 'O atendimento respeita o Provimento 205/2021 da OAB?',
        answer:
          'Sim. Os roteiros são sóbrios, informativos e sem mercantilização ou promessas de resultado. A IA apenas realiza triagem inicial, recebe documentos e agenda a consulta com o advogado responsável.',
      },
      {
        question: 'A IA consegue ouvir áudios longos de clientes e resumir o caso?',
        answer:
          'Sim. Áudios PTT de vários minutos são transcritos e sintetizados no CRM em pontos objetivos (fatos, datas, documentos enviados e área do Direito) antes da sua consulta.',
      },
      {
        question: 'Posso assumir a conversa pessoalmente quando o caso exigir?',
        answer:
          'A qualquer instante. Com um clique você alterna do Modo IA para o Modo Manual e conversa diretamente com o cliente no mesmo número de WhatsApp do escritório.',
      },
      {
        question: 'Os dados e documentos dos clientes ficam isolados?',
        answer:
          'Totalmente. Cada escritório opera em um ambiente multi-tenant isolado, com histórico, agenda e credenciais independentes.',
      },
    ],
    footerTagline: 'Automação ética de WhatsApp com IA para Escritórios de Advocacia',
  },
  dentistas: {
    pagePath: '/dentistas',
    heroSectionId: 'dentistas-hero',
    nicheId: 'clinica',
    badgeLabel: 'ZapSaaSPro Odontologia · Ética CRO e Recepção Humanizada',
    heroTitleStart: 'Preencha sua agenda no',
    heroHighlight: 'WhatsApp',
    heroTitleEnd: 'enquanto você atende na cadeira',
    heroSubtitle:
      'Responda pacientes do Instagram e Google em segundos, valorize sua avaliação presencial, receba radiografias panorâmicas e confirme consultas automaticamente para reduzir faltas e horários vagos.',
    heroPrimaryCta: 'Ativar ambiente para minha clínica',
    heroPrimaryTrackId: 'cta-dentistas-ativar',
    heroSecondaryNote:
      '14 dias grátis · Comunicação ética CRO · 3 agentes odontológicos prontos',
    signupEyebrow: 'Exclusivo para Clínicas e Consultórios Odontológicos',
    signupTitle: 'Ative a secretária de IA do seu consultório em menos de 2 minutos',
    signupSubtitle:
      'Seu ambiente já nasce configurado com acolhimento para implantes, ortodontia, estética e profilaxia, confirmação anti-falta e retorno semestral.',
    companyFieldLabel: 'Nome da clínica',
    companyPlaceholder: 'Ex: Clínica Odonto Vita',
    ownerPlaceholder: 'Ex: Dra. Juliana Rocha',
    emailPlaceholder: 'contato@suaclinicaodonto.com.br',
    submitLabel: 'Criar ambiente odontológico agora',
    pricingTitle: 'Planos para Clínicas e Consultórios Odontológicos',
    pricingSubtitle:
      'Comece grátis por 14 dias e escale conforme o número de cadeiras, especialistas e recepções.',
    faqs: [
      {
        question: 'A IA passa preço de tratamento pelo WhatsApp ou respeita as regras do CRO?',
        answer:
          'Ela segue as diretrizes éticas do CRO: acolhe o paciente com empatia, explica a importância do diagnóstico clínico personalizado e direciona para o agendamento da avaliação presencial.',
      },
      {
        question: 'Como ela reduz as faltas e buracos na agenda do consultório?',
        answer:
          'A plataforma integra com o Google Calendar e dispara lembretes automáticos 24h e 2h antes da consulta. Se o paciente precisar remarcar, a IA oferece o próximo horário livre na hora.',
      },
      {
        question: 'Ela consegue chamar pacientes antigos para retorno de limpeza (profilaxia)?',
        answer:
          'Sim. Você pode programar campanhas de retorno semestral e acompanhamentos pós-procedimento para manter sua cadeira sempre ocupada.',
      },
      {
        question: 'Minha recepcionista pode continuar usando o mesmo WhatsApp?',
        answer:
          'Sim! A recepção pode assumir qualquer conversa com 1 clique no Modo Manual enquanto a IA cuida dos primeiros contatos, horários fora do expediente e confirmações.',
      },
    ],
    footerTagline: 'Automação humanizada de WhatsApp com IA para Clínicas Odontológicas',
  },
  medicos: {
    pagePath: '/medicos',
    heroSectionId: 'medicos-hero',
    nicheId: 'clinica',
    badgeLabel: 'ZapSaaSPro Medicina · Conformidade CFM (Res. 2.336/2023) & LGPD',
    heroTitleStart: 'Recepção médica no',
    heroHighlight: 'WhatsApp',
    heroTitleEnd: 'enquanto você cuida dos pacientes',
    heroSubtitle:
      'Atendimento sigiloso em segundos para consultas particulares e reembolso assistido, coleta organizada de guias e exames, preparo pré-exame e confirmação automática sem jamais emitir diagnóstico ou prescrição.',
    heroPrimaryCta: 'Criar secretária médica grátis',
    heroPrimaryTrackId: 'cta-medicos-criar-conta',
    heroSecondaryNote:
      '14 dias grátis · Diretrizes CFM 2.336/2023 · 3 agentes médicos prontos',
    signupEyebrow: 'Exclusivo para Clínicas e Consultórios Médicos',
    signupTitle: 'Ative o WhatsApp IA do seu consultório médico em menos de 2 minutos',
    signupSubtitle:
      'Seu ambiente já nasce configurado com triagem administrativa de especialidades, orientação de reembolso/convênios, preparo de exames e confirmação 48h/24h.',
    companyFieldLabel: 'Nome da clínica / consultório',
    companyPlaceholder: 'Ex: Instituto Médico Horizonte',
    ownerPlaceholder: 'Ex: Dr. Henrique Vasconcelos',
    emailPlaceholder: 'contato@suaclinicamedica.com.br',
    submitLabel: 'Criar ambiente médico agora',
    pricingTitle: 'Planos para Clínicas e Consultórios Médicos',
    pricingSubtitle:
      'Comece grátis por 14 dias e escale conforme o volume de especialidades, médicos e unidades.',
    faqs: [
      {
        question: 'A IA realiza diagnóstico ou indica medicamentos pelo WhatsApp?',
        answer:
          'Nunca. O fluxo segue estritamente a Resolução CFM 2.336/2023: a IA atua exclusivamente na recepção administrativa, orientações logísticas de consulta/reembolso, recebimento de guias e agendamento.',
      },
      {
        question: 'Como ela lida com pacientes que perguntam sobre convênio e reembolso?',
        answer:
          'Ela informa com clareza se o atendimento é particular com emissão de recibo/nota fiscal para reembolso assistido ou quais convênios são aceitos, evitando fricção na recepção.',
      },
      {
        question: 'Sinais de urgência clínica são identificados e direcionados corretamente?',
        answer:
          'Sim. Caso o paciente relate sintomas agudos de emergência, a IA orienta imediatamente a procura por pronto-socorro ou SAMU 192 e notifica a equipe médica no painel.',
      },
      {
        question: 'Os dados de saúde e exames ficam isolados pela LGPD?',
        answer:
          'Sim. Cada consultório opera em tenant isolado com controle de retenção, registro de consentimento e acesso restrito à sua equipe.',
      },
    ],
    footerTagline: 'Automação sigilosa de WhatsApp com IA para Clínicas Médicas',
  },
  contadores: {
    pagePath: '/contadores',
    heroSectionId: 'contadores-hero',
    nicheId: 'advocacia',
    badgeLabel: 'ZapSaaSPro Contábil · Ética CFC / CRC (CEPC)',
    heroTitleStart: 'Atendimento contábil no',
    heroHighlight: 'WhatsApp',
    heroTitleEnd: 'enquanto sua equipe fecha o mês',
    heroSubtitle:
      'Qualifique empresários para abertura de CNPJ e troca de contador 24h, automatize a cobrança mensal de notas e extratos bancários e roteie chamados entre Fiscal, DP e Contábil sem interromper entregas.',
    heroPrimaryCta: 'Criar assistente contábil grátis',
    heroPrimaryTrackId: 'cta-contadores-criar-conta',
    heroSecondaryNote:
      '14 dias grátis · Sobriedade CFC/CRC · 3 agentes contábeis prontos',
    signupEyebrow: 'Exclusivo para Escritórios de Contabilidade',
    signupTitle: 'Ative o WhatsApp IA da sua contabilidade em menos de 2 minutos',
    signupSubtitle:
      'Seu ambiente já nasce configurado com triagem de abertura de CNPJ, migração de MEI para ME, coleta mensal de extratos/XML e roteamento para Fiscal, DP e Contábil.',
    companyFieldLabel: 'Nome da contabilidade',
    companyPlaceholder: 'Ex: Vértice Contabilidade Consultiva',
    ownerPlaceholder: 'Ex: Contador Marcelo Nogueira',
    emailPlaceholder: 'contato@suacontabilidade.com.br',
    submitLabel: 'Criar ambiente contábil agora',
    pricingTitle: 'Planos para Escritórios de Contabilidade',
    pricingSubtitle:
      'Comece grátis por 14 dias e escale conforme sua carteira de empresas e departamentos.',
    faqs: [
      {
        question: 'A comunicação respeita o Código de Ética do Contador (CEPC / CFC)?',
        answer:
          'Sim. Os roteiros são técnicos, consultivos e sem concorrência desleal ou aviltamento de honorários, coletando faturamento, CNAE e regime tributário antes da proposta do contador responsável.',
      },
      {
        question: 'A IA ajuda a cobrar documentos e extratos dos clientes todo início de mês?',
        answer:
          'Sim! Você pode acionar lembretes organizados por carteira de clientes para receber extratos bancários, notas fiscais e movimentações de folha sem ocupar analistas no telefone.',
      },
      {
        question: 'Ela consegue separar o que é dúvida do Fiscal, DP ou Contábil?',
        answer:
          'Perfeitamente. A IA identifica o CNPJ e o assunto (ex: admissão, férias, DAS, NF-e) e já registra a etiqueta correta no Kanban para o analista responsável.',
      },
      {
        question: 'Posso integrar com o meu calendário para agendar reuniões de diagnóstico tributário?',
        answer:
          'Sim, via integração nativa com Google Calendar, garantindo que novos empresários só cheguem na sua reunião já qualificados.',
      },
    ],
    footerTagline: 'Automação consultiva de WhatsApp com IA para Escritórios Contábeis',
  },
  imobiliarias: {
    pagePath: '/imobiliarias',
    heroSectionId: 'imobiliarias-hero',
    nicheId: 'imobiliaria',
    badgeLabel: 'ZapSaaSPro Imobiliário · Diretrizes CRECI / COFECI',
    heroTitleStart: 'Qualifique leads de portais no',
    heroHighlight: 'WhatsApp',
    heroTitleEnd: 'em segundos, 24 horas por dia',
    heroSubtitle:
      'Responda contatos do ZAP, VivaReal, OLX e Instagram na hora, levante renda, entrada/FGTS e bairros de interesse, apresente imóveis do seu catálogo e confirme visitas presenciais com localização.',
    heroPrimaryCta: 'Criar SDR imobiliário grátis',
    heroPrimaryTrackId: 'cta-imobiliarias-criar-conta',
    heroSecondaryNote:
      '14 dias grátis · Transparência CRECI/COFECI · 3 agentes imobiliários prontos',
    signupEyebrow: 'Exclusivo para Imobiliárias e Corretores',
    signupTitle: 'Ative o SDR de WhatsApp IA da sua imobiliária em menos de 2 minutos',
    signupSubtitle:
      'Seu ambiente já nasce configurado com qualificação de venda e locação, simulação de entrada/FGTS, confirmação anti-bolo de visitas e captação de proprietários.',
    companyFieldLabel: 'Nome da imobiliária',
    companyPlaceholder: 'Ex: Prime Habitat Imóveis',
    ownerPlaceholder: 'Ex: Renata Albuquerque',
    emailPlaceholder: 'contato@suaimobiliaria.com.br',
    submitLabel: 'Criar ambiente imobiliário agora',
    pricingTitle: 'Planos para Imobiliárias e Corretores',
    pricingSubtitle:
      'Comece grátis por 14 dias e escale conforme o número de corretores, números de WhatsApp e lançamentos.',
    faqs: [
      {
        question: 'A IA atende leads que chegam de noite e fim de semana dos portais?',
        answer:
          'Sim. Ela responde em menos de 5 segundos 24/7, mantendo o interesse quente quando o comprador está pesquisando imóveis fora do horário comercial.',
      },
      {
        question: 'Ela respeita a transparência de valores e regras do CRECI/COFECI?',
        answer:
          'Sim. Os roteiros apresentam exclusivamente informações oficiais de metragem, condomínio, IPTU e financiamento fornecidas pela imobiliária, encaminhando proposta e contrato ao corretor credenciado.',
      },
      {
        question: 'Como ela reduz visitas perdidas ("bolos")?',
        answer:
          'Antes de deslocar o corretor, a IA envia confirmação automática no dia anterior e 2 horas antes com endereço e ponto de encontro, oferecendo reagendamento instantâneo se houver imprevisto.',
      },
      {
        question: 'Funciona tanto para venda quanto para locação e captação?',
        answer:
          'Sim! A equipe de 3 agentes separa automaticamente compradores, inquilinos e proprietários interessados em anunciar imóveis.',
      },
    ],
    footerTagline: 'Automação de WhatsApp com IA para Imobiliárias e Corretores',
  },
  estetica: {
    pagePath: '/estetica',
    heroSectionId: 'estetica-hero',
    nicheId: 'estetica',
    badgeLabel: 'ZapSaaSPro Estética · Responsabilidade ANVISA · CFBM / CFF',
    heroTitleStart: 'Converta leads do Instagram no',
    heroHighlight: 'WhatsApp',
    heroTitleEnd: 'enquanto você atende em cabine',
    heroSubtitle:
      'Acolha pacientes de harmonização, laser e estética avançada com elegância e responsabilidade sanitária, valorize a avaliação presencial personalizada, colete pré-anamnese e reative manutenções periódicas.',
    heroPrimaryCta: 'Ativar consultora de IA grátis',
    heroPrimaryTrackId: 'cta-estetica-criar-conta',
    heroSecondaryNote:
      '14 dias grátis · Comunicação ética ANVISA/CFBM · 3 agentes estéticos prontos',
    signupEyebrow: 'Exclusivo para Clínicas de Estética & Harmonização',
    signupTitle: 'Ative a consultora de WhatsApp IA da sua clínica em menos de 2 minutos',
    signupSubtitle:
      'Seu ambiente já nasce configurado com acolhimento para toxina, bioestimuladores, laser e corporais, envio de pré-anamnese e campanhas de retorno.',
    companyFieldLabel: 'Nome da clínica de estética',
    companyPlaceholder: 'Ex: Clínica Lumière Estética Avançada',
    ownerPlaceholder: 'Ex: Dra. Beatriz Tavares',
    emailPlaceholder: 'contato@suaclinicaestetica.com.br',
    submitLabel: 'Criar ambiente de estética agora',
    pricingTitle: 'Planos para Clínicas de Estética & Harmonização',
    pricingSubtitle:
      'Comece grátis por 14 dias e escale conforme suas cabines, especialistas e volume de campanhas.',
    faqs: [
      {
        question: 'A IA promete resultados ou faz orçamento de protocolo sem avaliação?',
        answer:
          'Não. Seguindo diretrizes da ANVISA, CFBM e CFF, a consultora de IA nunca promete resultados padronizados nem prescreve dosagens: ela explica a importância da avaliação presencial personalizada e agenda o horário.',
      },
      {
        question: 'Ela envia orientações pré e pós-procedimento automaticamente?',
        answer:
          'Sim. Antes da sessão ela envia checklist de preparo (ex: evitar sol/ácidos ou preparo para laser) e após o procedimento acompanha o conforto do paciente com check-ins gentis.',
      },
      {
        question: 'Como ela ajuda a aumentar a recorrência de pacientes antigos?',
        answer:
          'Você pode programar lembretes respeitosos de manutenção a cada 4 a 6 meses (ex: revisão de toxina ou sessões de bioestimulador), preenchendo horários ociosos sem depender só de anúncios.',
      },
      {
        question: 'Minha equipe comercial pode assumir o atendimento para fechar pacotes?',
        answer:
          'Com 1 clique no painel a equipe assume no Modo Manual com todo o histórico de interesses e pré-anamnese já resumido pela IA.',
      },
    ],
    footerTagline: 'Automação elegante de WhatsApp com IA para Clínicas de Estética',
  },
  consorcio: {
    pagePath: '/consorcio',
    heroSectionId: 'consorcio-hero',
    nicheId: 'consorcio',
    badgeLabel: 'ZapSaaSPro Consórcio · Conformidade BACEN & Lei 11.795/08',
    heroTitleStart: 'Mais cotas fechadas no',
    heroHighlight: 'WhatsApp',
    heroTitleEnd: 'enquanto você conduz assembleias',
    heroSubtitle:
      'Qualifique leads de imóvel, automóvel e pesados em segundos, explique lance livre, embutido e uso do FGTS com transparência e agende reuniões com compradores prontos no CRM.',
    heroPrimaryCta: 'Ativar consultor de IA grátis',
    heroPrimaryTrackId: 'cta-consorcio-criar-conta',
    heroSecondaryNote:
      '14 dias grátis · Comunicação aderente à Lei 11.795/08 · 3 agentes prontos',
    signupEyebrow: 'Exclusivo para Corretoras e Consultores de Consórcio',
    signupTitle: 'Ative seu vendedor de consórcio com IA no WhatsApp em 2 minutos',
    signupSubtitle:
      'Seu ambiente já nasce com roteiro de qualificação para imóvel, auto e pesados, explicação transparente de lances e follow-up pós-assembleia.',
    companyFieldLabel: 'Nome da corretora ou assessoria',
    companyPlaceholder: 'Ex: Horizonte Consórcios & Patrimônio',
    ownerPlaceholder: 'Ex: Marcelo Vasconcelos',
    emailPlaceholder: 'contato@suacorretoradeconsorcio.com.br',
    submitLabel: 'Criar ambiente de consórcio agora',
    pricingTitle: 'Planos para Operações e Corretoras de Consórcio',
    pricingSubtitle:
      'Comece grátis por 14 dias e escale conforme seu volume de anúncios, grupos e equipe comercial.',
    faqs: [
      {
        question: 'A IA promete data de contemplação ou retorno garantido?',
        answer:
          'Não. Seguindo a Lei do Consórcio (11.795/2008) e as diretrizes do Banco Central e ABAC, a IA deixa claro que a contemplação ocorre por sorteio ou lance em assembleia, sem promessas indevidas.',
      },
      {
        question: 'Ela consegue qualificar imóvel, carro e pesados separados?',
        answer:
          'Sim. A IA identifica a categoria, valor da carta, parcela confortável, disponibilidade de lance próprio/embutido ou FGTS e organiza tudo automaticamente no funil CRM.',
      },
      {
        question: 'Como funciona o follow-up para quem não fechou na hora?',
        answer:
          'Você pode reativar automaticamente leads parados na abertura de novos grupos ou logo após cada assembleia, aumentando a conversão da carteira antiga.',
      },
      {
        question: 'Meu time comercial pode assumir a negociação a qualquer momento?',
        answer:
          'Sim. Com 1 clique o consultor assume a conversa no Modo Manual com o resumo completo da simulação e do perfil financeiro do lead.',
      },
    ],
    footerTagline: 'Automação de WhatsApp com IA e CRM para Vendas de Consórcio',
  },
  nail_design: {
    pagePath: '/nail-design',
    heroSectionId: 'nail-design-hero',
    nicheId: 'estetica',
    badgeLabel: 'ZapSaaSPro Nail Design · Agenda Cheia & Biossegurança',
    heroTitleStart: 'Sua agenda de unhas lotada no',
    heroHighlight: 'WhatsApp',
    heroTitleEnd: 'sem largar a mesa',
    heroSubtitle:
      'Responda orçamentos de fibra, gel e blindagem em segundos, pergunte se há remoção, reserve horários com sinal via PIX e dispare lembretes de manutenção de 21 dias.',
    heroPrimaryCta: 'Ativar agenda com IA grátis',
    heroPrimaryTrackId: 'cta-nail-design-criar-conta',
    heroSecondaryNote:
      '14 dias grátis · Lembrete de manutenção 21d · Menos faltas e atrasos',
    signupEyebrow: 'Exclusivo para Nail Designers & Studios de Alongamento',
    signupTitle: 'Ative a secretária de WhatsApp IA do seu studio em 2 minutos',
    signupSubtitle:
      'Seu espaço já vem configurado com tabela de fibra, gel e blindagem, política de sinal via PIX, lista de espera e retorno automático de manutenção.',
    companyFieldLabel: 'Nome do studio ou espaço',
    companyPlaceholder: 'Ex: Studio Bellas Unhas & Fibra',
    ownerPlaceholder: 'Ex: Amanda Ribeiro',
    emailPlaceholder: 'contato@seustudionail.com.br',
    submitLabel: 'Criar ambiente de nail design agora',
    pricingTitle: 'Planos para Nail Designers & Studios',
    pricingSubtitle:
      'Comece grátis por 14 dias e mantenha sua agenda ocupada sem perder tempo no celular à noite.',
    faqs: [
      {
        question: 'A IA pergunta se a cliente precisa remover outro alongamento?',
        answer:
          'Sim. Antes de fechar o horário, ela pergunta sobre alongamento antigo, unhas quebradas e formato desejado para evitar estouros na sua agenda.',
      },
      {
        question: 'Posso cobrar sinal via PIX para segurar horários de sexta e sábado?',
        answer:
          'Com certeza. Você define o valor do sinal e a política de tolerância, e a IA envia as instruções automaticamente ao confirmar o horário.',
      },
      {
        question: 'Ela lembra a cliente de voltar para a manutenção?',
        answer:
          'Sim. Ao completar 20 ou 21 dias da última sessão, a IA envia uma mensagem amigável oferecendo horários disponíveis na semana.',
      },
      {
        question: 'Preciso parar de atender para responder dúvidas de nail art?',
        answer:
          'Não. A IA responde dúvidas frequentes e agenda o básico sozinha; se houver pedido personalizado, você assume no Modo Manual com 1 clique.',
      },
    ],
    footerTagline: 'Agenda automática no WhatsApp com IA para Nail Designers',
  },
  barbeiro: {
    pagePath: '/barbeiro',
    heroSectionId: 'barbeiro-hero',
    nicheId: 'estetica',
    badgeLabel: 'ZapSaaSPro Barbearia · Agenda Rápida & Clube VIP',
    heroTitleStart: 'Cadeiras sempre cheias pelo',
    heroHighlight: 'WhatsApp',
    heroTitleEnd: 'enquanto você atende',
    heroSubtitle:
      'Agende corte, barba e sobrancelha em segundos com o barbeiro preferido, ofereça combos automaticamente, venda assinaturas mensais e traga clientes de volta a cada 15 dias.',
    heroPrimaryCta: 'Ativar IA da barbearia grátis',
    heroPrimaryTrackId: 'cta-barbeiro-criar-conta',
    heroSecondaryNote:
      '14 dias grátis · Oferta de combos e Clube VIP · Confirmação anti-falta',
    signupEyebrow: 'Exclusivo para Barbeiros & Barbearias Modernas',
    signupTitle: 'Ative o agendamento por WhatsApp IA da sua barbearia em 2 minutos',
    signupSubtitle:
      'Seu ambiente já nasce pronto para agenda por barbeiro, combos corte + barba, Clube VIP mensal e confirmação automática de horários.',
    companyFieldLabel: 'Nome da barbearia',
    companyPlaceholder: 'Ex: Barbearia Navalha Nobre',
    ownerPlaceholder: 'Ex: Bruno Carvalho',
    emailPlaceholder: 'contato@suabarbearia.com.br',
    submitLabel: 'Criar ambiente de barbearia agora',
    pricingTitle: 'Planos para Barbeiros & Equipes de Barbearia',
    pricingSubtitle:
      'Comece grátis por 14 dias e escale conforme o número de cadeiras e assinantes do seu Clube VIP.',
    faqs: [
      {
        question: 'O cliente consegue escolher o barbeiro de preferência?',
        answer:
          'Sim. A IA identifica o serviço desejado (corte, barba, degradê ou combo) e orienta o agendamento com o profissional escolhido.',
      },
      {
        question: 'A IA ajuda a vender combo corte + barba e plano mensal?',
        answer:
          'Sim. Durante o agendamento ela sugere upgrades naturais e apresenta as vantagens do seu Clube VIP para aumentar seu faturamento recorrente.',
      },
      {
        question: 'Como ela diminui os furos de sábado?',
        answer:
          'Lembretes automáticos confirmam a presença com antecedência; se alguém desmarcar, o horário é rapidamente oferecido para a fila de espera.',
      },
      {
        question: 'Ela chama de volta quem não corta há mais de 15 dias?',
        answer:
          'Sim. Você define o ciclo ideal (15, 21 ou 30 dias) e a IA envia convites amigáveis preenchendo inclusive terça e quarta-feira.',
      },
    ],
    footerTagline: 'Agenda rápida e Clube VIP no WhatsApp com IA para Barbearias',
  },
  lash: {
    pagePath: '/lash',
    heroSectionId: 'lash-hero',
    nicheId: 'estetica',
    badgeLabel: 'ZapSaaSPro Lash Design · Pré-Anamnese & Retoque',
    heroTitleStart: 'Agenda e retoques no',
    heroHighlight: 'WhatsApp',
    heroTitleEnd: 'enquanto você isola os fios',
    heroSubtitle:
      'Explique técnicas como Fio a Fio, Volume Brasileiro e Egípcio, faça pré-anamnese de alergia e lentes antes da maca, envie pós-cuidados e garanta o retoque de 15 a 21 dias.',
    heroPrimaryCta: 'Ativar assistente lash grátis',
    heroPrimaryTrackId: 'cta-lash-criar-conta',
    heroSecondaryNote:
      '14 dias grátis · Pré-anamnese ocular automática · Retoque 15–21 dias',
    signupEyebrow: 'Exclusivo para Lash Designers & Studios de Extensão',
    signupTitle: 'Ative a assistente de WhatsApp IA do seu studio lash em 2 minutos',
    signupSubtitle:
      'Seu ambiente já vem configurado com consultoria de estilos, pré-anamnese de sensibilidade ocular, política de sinal e lembretes de retoque.',
    companyFieldLabel: 'Nome do studio ou espaço lash',
    companyPlaceholder: 'Ex: Atelier Olhar Sublime Lash',
    ownerPlaceholder: 'Ex: Carolina Mendes',
    emailPlaceholder: 'contato@seustudiolash.com.br',
    submitLabel: 'Criar ambiente de lash design agora',
    pricingTitle: 'Planos para Lash Designers & Studios',
    pricingSubtitle:
      'Comece grátis por 14 dias e mantenha alta retenção de clientes sem passar a noite respondendo mensagens.',
    faqs: [
      {
        question: 'A IA faz pré-anamnese antes da cliente deitar na maca?',
        answer:
          'Sim. Ela pergunta sobre histórico de alergia a cola, uso de lentes de contato e envia o lembrete para comparecer com os cílios limpos e sem maquiagem.',
      },
      {
        question: 'Ela explica a diferença entre Fio a Fio, Brasileiro e Egípcio?',
        answer:
          'Sim. Você informa sua tabela e estilos trabalhados e a IA ajuda cada nova cliente a escolher entre um efeito natural ou mais marcante.',
      },
      {
        question: 'Como funcionam os lembretes de retoque de 15 a 21 dias?',
        answer:
          'Após o atendimento, a IA acompanha o prazo ideal e convida a cliente a agendar a manutenção antes que o trabalho vire uma nova aplicação.',
      },
      {
        question: 'Ela também envia orientações de cuidados pós-procedimento?',
        answer:
          'Sim. Envia automaticamente recomendações de higienização, evitar vapor nas primeiras 24h e produtos livres de óleo para aumentar a durabilidade.',
      },
    ],
    footerTagline: 'Pré-anamnese, agenda e retoque no WhatsApp com IA para Lash Designers',
  },
};

export function NicheSalesPage({
  profession,
  niches,
  activeTenantName,
  onProvisionTenant,
  onOpenSignup,
  onOpenWorkspace,
  onNavigateHome,
}: NicheSalesPageProps) {
  const copy = VERTICAL_COPY[profession];
  const { consent, updateConsent } = useSiteAnalyticsTracker(copy.pagePath, true);
  const Icon = PROFESSION_HERO_ICONS[profession];
  const matchedNiche = niches.find((n) => n.id === copy.nicheId) ?? niches[0] ?? null;

  const [planId, setPlanId] = useState<PlanId>('trial');
  const [billingCycle, setBillingCycle] = useState<'annual' | 'monthly'>('annual');
  const [companyName, setCompanyName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [companyDraft, setCompanyDraft] = useState(() => createEmptyCompanyIntelligenceDraft());
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [onboardingTrigger, setOnboardingTrigger] = useState<OnboardingTriggerContext | null>(null);

  const openOnboardingWithTracking = (ctx: OnboardingTriggerContext) => {
    const tracked = buildOnboardingTrackEvent(ctx);
    void trackDedicatedCtaEvent(tracked);
    setOnboardingTrigger(ctx);
    setOnboardingOpen(true);
  };

  const handleNicheComecarClick = (buttonId: string, buttonLabel: string, sectionId: string) => {
    openOnboardingWithTracking({
      source: 'direct_click',
      buttonId,
      buttonLabel,
      sectionId,
      pagePath: copy.pagePath,
      gesture: 'click',
      triggeredAt: new Date().toISOString(),
    });
  };

  const handleNicheMascotArrived = (info: MascotArrivalInfo) => {
    openOnboardingWithTracking({
      source: 'mascot_drag',
      buttonId: info.targetButtonId,
      buttonLabel: info.targetLabel,
      sectionId: info.targetSectionId,
      pagePath: copy.pagePath,
      mascotKind: info.mascotKind,
      gesture: info.gesture,
      triggeredAt: new Date().toISOString(),
    });
  };

  const scrollToSection = (sectionId: string, presetPlan?: PlanId) => {
    if (presetPlan) setPlanId(presetPlan);
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (companyName.trim().length < 2) {
      setFormError('Informe o nome da sua empresa para criar o ambiente.');
      return;
    }
    if (ownerName.trim().length < 2) {
      setFormError('Informe o nome do responsável.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail.trim())) {
      setFormError('Informe um e-mail válido.');
      return;
    }
    if (ownerPhone.replace(/\D/g, '').length < 10) {
      setFormError('Informe um WhatsApp com DDD válido (ex: 11 99999-8888).');
      return;
    }

    setSubmitting(true);
    try {
      await onProvisionTenant({
        companyName: companyName.trim(),
        ownerName: ownerName.trim(),
        ownerEmail: ownerEmail.trim(),
        ownerPhone: ownerPhone.trim(),
        nicheId: copy.nicheId,
        planId,
        companyProfile: draftToCompanyProfileInput(companyDraft),
        runInitialScan: companyDraft.runInitialScan,
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Não foi possível criar o ambiente.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="antialiased min-h-screen bg-white dark:bg-[#090e1a] text-slate-900 dark:text-slate-100 transition-colors duration-200">
      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#0b1120]/90 backdrop-blur border-b border-slate-200/80 dark:border-slate-800">
        <div className="max-w-6xl mx-auto h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sm:gap-6">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigateHome();
            }}
            className="text-xl font-extrabold tracking-tight whitespace-nowrap shrink-0"
          >
            <span className="text-emerald-600 dark:text-emerald-400">Zap</span>
            <span className="text-slate-900 dark:text-white">SaaSPro</span>
          </a>

          <nav
            aria-label="Navegação da página exclusiva"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigateHome();
              }}
              className="inline-flex items-center gap-1.5 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Site Geral
            </a>
            <a
              href={`#${profession}`}
              className="hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0"
            >
              Solução
            </a>
            <a
              href="#how-to-connect"
              className="hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0"
            >
              Como Usar
            </a>
            <a
              href="#niche-pricing"
              className="hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0"
            >
              Planos
            </a>
            <a
              href="#faq"
              className="hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0"
            >
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggleButton variant="header" />
            <button
              type="button"
              data-track-id={`header-cta-${profession}`}
              data-dedicated-track="true"
              data-mascot-cta="comecar-agora"
              data-mascot-cta-priority="3"
              onClick={() =>
                handleNicheComecarClick(`header-cta-${profession}`, 'Começar Agora', 'header')
              }
              className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Começar Agora</span>
              <ChevronRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <main>
        {/* 1. Dedicated Vertical Hero */}
        <section
          id={copy.heroSectionId}
          className="scroll-mt-16 bg-white dark:bg-[#090e1a] pt-12 pb-14 lg:pt-16 lg:pb-20 border-b border-slate-200/80 dark:border-slate-800"
        >
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-6">
            <p className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-emerald-700 dark:text-emerald-400">
              <Icon className="w-4 h-4 shrink-0" />
              <span>{copy.badgeLabel}</span>
            </p>

            <h1 className="text-[clamp(2.1rem,4.3vw,3.5rem)] font-extrabold tracking-tight text-slate-950 dark:text-white leading-[1.14] [text-wrap:balance]">
              {copy.heroTitleStart}{' '}
              <span className="inline-flex items-center px-3.5 py-0.5 rounded-xl bg-emerald-100/90 dark:bg-emerald-500/20 text-emerald-950 dark:text-emerald-200 align-baseline">
                <span>{copy.heroHighlight}</span>
              </span>{' '}
              {copy.heroTitleEnd}
            </h1>

            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl mx-auto">
              {copy.heroSubtitle}
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                data-track-id={copy.heroPrimaryTrackId}
                data-mascot-cta="comecar-agora"
                data-mascot-cta-priority="1"
                onClick={() => scrollToSection('niche-signup', 'trial')}
                className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-sm transition-all whitespace-nowrap cursor-pointer"
              >
                {copy.heroPrimaryCta}
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                data-track-id={`hero-open-workspace-${profession}`}
                onClick={onOpenWorkspace}
                title={activeTenantName ? `Abrir painel de ${activeTenantName}` : 'Abrir Painel'}
                className="px-6 py-3.5 text-sm font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
              >
                Abrir Painel
              </button>
            </div>

            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">{copy.heroSecondaryNote}</p>
          </div>
        </section>

        {/* 2. Deep Exclusive Vertical Section (100% isolated to this profession) */}
        <DedicatedProfessionSpotlight
          professionKey={profession}
          onSelectProfessionNiche={(_nicheId, sampleCompany) => {
            if (!companyName.trim()) setCompanyName(sampleCompany);
            scrollToSection('niche-signup', 'trial');
          }}
        />

        {/* 3. Exact 5-Step Connection Experience */}
        <LandingHowToConnectExact
          onStartNow={() => scrollToSection('niche-signup', 'trial')}
          onGoToPricing={() => scrollToSection('niche-pricing')}
        />

        {/* 4. Dedicated Vertical Provisioning Form */}
        <section
          id="niche-signup"
          className="scroll-mt-16 bg-slate-50/70 dark:bg-slate-900/50 border-y border-slate-200/80 dark:border-slate-800 py-16 lg:py-24"
        >
          <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="text-center space-y-2.5">
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">{copy.signupEyebrow}</p>
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white [text-wrap:balance]">
                {copy.signupTitle}
              </h2>
              <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">{copy.signupSubtitle}</p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xs space-y-5">
              {matchedNiche && (
                <div className="pb-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">Ambiente pré-configurado</p>
                    <p className="text-base font-bold text-slate-900 dark:text-white">{matchedNiche.name}</p>
                  </div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">14 dias grátis</span>
                </div>
              )}

              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label
                      htmlFor="niche-signup-company"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      {copy.companyFieldLabel}
                    </label>
                    <input
                      id="niche-signup-company"
                      type="text"
                      required
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder={copy.companyPlaceholder}
                      className="w-full px-3 py-2.5 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="niche-signup-owner"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Responsável
                    </label>
                    <input
                      id="niche-signup-owner"
                      type="text"
                      required
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      placeholder={copy.ownerPlaceholder}
                      className="w-full px-3 py-2.5 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label
                      htmlFor="niche-signup-email"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      E-mail profissional
                    </label>
                    <input
                      id="niche-signup-email"
                      type="email"
                      required
                      value={ownerEmail}
                      onChange={(e) => setOwnerEmail(e.target.value)}
                      placeholder={copy.emailPlaceholder}
                      className="w-full px-3 py-2.5 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="niche-signup-phone"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      WhatsApp comercial
                    </label>
                    <input
                      id="niche-signup-phone"
                      type="tel"
                      required
                      value={ownerPhone}
                      onChange={(e) => setOwnerPhone(e.target.value)}
                      placeholder="(11) 99999-8888"
                      className="w-full px-3 py-2.5 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="niche-signup-plan"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Licença inicial
                  </label>
                  <select
                    id="niche-signup-plan"
                    value={planId}
                    onChange={(e) => setPlanId(e.target.value as PlanId)}
                    className="w-full px-3 py-2.5 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    <option value="trial">Trial 14 dias — R$ 0 (300 msgs, 1 WhatsApp)</option>
                    <option value="starter">Starter — R$ 197/mês (2.500 msgs, 1 WhatsApp)</option>
                    <option value="pro">Pro — R$ 497/mês (15.000 msgs, 5 WhatsApps)</option>
                    <option value="enterprise">
                      Enterprise — R$ 1.290/mês (80.000 msgs, 20 WhatsApps)
                    </option>
                  </select>
                </div>

                <CompanyIntelligenceFields
                  idPrefix={`niche-${profession}`}
                  value={companyDraft}
                  onChange={setCompanyDraft}
                  compact
                />

                {formError && (
                  <p
                    role="alert"
                    className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800/70 rounded-lg px-3 py-2"
                  >
                    {formError}
                  </p>
                )}

                <button
                  type="submit"
                  data-track-id={`submit-signup-${profession}`}
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {submitting ? 'Provisionando seu ambiente...' : copy.submitLabel}
                  <ArrowRight className="w-4 h-4" />
                </button>

                <p className="text-xs text-slate-500 dark:text-slate-400 text-center">
                  Licença imediata ({PLAN_SPECS[planId].maxSessions} sessão(ões) ·{' '}
                  {PLAN_SPECS[planId].monthlyMessagesLimit.toLocaleString('pt-BR')} msgs/mês).
                </p>
              </form>
            </div>
          </div>
        </section>

        {/* 5. Vertical Pricing */}
        <section id="niche-pricing" className="scroll-mt-16 bg-white dark:bg-[#090e1a] py-16 lg:py-24">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="text-center max-w-2xl mx-auto space-y-4">
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white">
                {copy.pricingTitle}
              </h2>
              <p className="text-base text-slate-600 dark:text-slate-300">{copy.pricingSubtitle}</p>

              <div className="pt-2 flex justify-center">
                <div
                  role="tablist"
                  aria-label="Ciclo de cobrança"
                  className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={billingCycle === 'annual'}
                    onClick={() => setBillingCycle('annual')}
                    className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                      billingCycle === 'annual'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Anual (20% de desconto)
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={billingCycle === 'monthly'}
                    onClick={() => setBillingCycle('monthly')}
                    className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                      billingCycle === 'monthly'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Mensal
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {PLAN_LIST.map((plan) => {
                const effectivePrice =
                  billingCycle === 'annual'
                    ? Math.round(plan.monthlyPriceBRL * 0.8)
                    : plan.monthlyPriceBRL;

                return (
                  <article
                    key={plan.id}
                    className={`bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-6 border transition-all ${
                      plan.recommended
                        ? 'border-emerald-600 dark:border-emerald-500 ring-1 ring-emerald-600 dark:ring-emerald-500 shadow-lg shadow-emerald-900/5'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-lg font-bold text-slate-900 dark:text-white">{plan.name}</h3>
                        {plan.recommended && (
                          <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                            Mais escolhido
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-slate-600 dark:text-slate-300">{plan.audience}</p>
                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                        {billingCycle === 'annual' && (
                          <p className="text-xs text-slate-400 dark:text-slate-500 line-through font-mono">
                            {formatBRL(plan.monthlyPriceBRL)}/mês
                          </p>
                        )}
                        <span className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white font-mono tabular-nums">
                          {formatBRL(effectivePrice)}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400"> / mês</span>
                      </div>

                      <ul className="space-y-2.5 pt-2 text-sm text-slate-700 dark:text-slate-300">
                        {plan.highlights.map((item) => (
                          <li key={item} className="flex items-start gap-2">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      data-track-id={`niche-pricing-${profession}-${plan.id}`}
                      onClick={() => scrollToSection('niche-signup', plan.id)}
                      className={`w-full py-3 px-4 text-sm font-semibold rounded-xl transition-colors whitespace-nowrap cursor-pointer ${
                        plan.recommended
                          ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                          : 'bg-slate-900 dark:bg-slate-800 text-white hover:bg-slate-800 dark:hover:bg-slate-700'
                      }`}
                    >
                      Começar com {plan.name}
                    </button>
                  </article>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-8 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-start gap-3">
                <Lock className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Pagamento Seguro</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    Checkout protegido com Stripe, MercadoPago e PIX instantâneo.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Zap className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Acesso Imediato</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    Seu ambiente e licença são ativados automaticamente na hora.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Satisfação Garantida</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    Teste 14 dias sem compromisso e cancele quando quiser.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 6. Tailored Vertical FAQ */}
        <section
          id="faq"
          className="scroll-mt-16 bg-slate-50/70 dark:bg-slate-900/50 border-t border-slate-200/80 dark:border-slate-800 py-16 lg:py-20"
        >
          <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="text-center space-y-2">
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
                Perguntas frequentes
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300">
                Dúvidas mais comuns antes de ativar o ZapSaaSPro.
              </p>
            </div>

            <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 overflow-hidden">
              {copy.faqs.map((item, idx) => {
                const isOpen = openFaqIdx === idx;
                return (
                  <div key={item.question}>
                    <button
                      type="button"
                      onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="w-full px-6 py-4 text-left flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                    >
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">{item.question}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 transition-transform ${
                          isOpen ? 'rotate-180 text-emerald-600 dark:text-emerald-400' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-6 pb-5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {item.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Clean Footer linking back to general site (never to the other profession) */}
      <footer className="bg-white dark:bg-[#090e1a] border-t border-slate-200 dark:border-slate-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col md:flex-row items-center justify-between gap-6 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-3">
            <span className="text-base font-extrabold tracking-tight">
              <span className="text-emerald-600 dark:text-emerald-400">Zap</span>
              <span className="text-slate-900 dark:text-white">SaaSPro</span>
            </span>
            <span aria-hidden="true">·</span>
            <span>{copy.footerTagline}</span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-6 font-medium">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigateHome();
              }}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Página Geral (Todos os Negócios)
            </a>
            <a href={`#${profession}`} className="hover:text-slate-900 dark:hover:text-white transition-colors">
              Solução
            </a>
            <a href="#niche-pricing" className="hover:text-slate-900 dark:hover:text-white transition-colors">
              Planos
            </a>
            <button
              type="button"
              onClick={onOpenWorkspace}
              className="text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 transition-colors cursor-pointer"
            >
              Acessar meu Painel
            </button>
          </div>
        </div>
      </footer>

      <CookieConsentBanner consent={consent} onDecide={updateConsent} />
      <MascotCursorGuide
        disabled={onboardingOpen}
        onMascotArrived={handleNicheMascotArrived}
        onActivateCta={(info) =>
          openOnboardingWithTracking({
            source: 'mascot_bubble',
            buttonId: info?.targetButtonId ?? `header-cta-${profession}`,
            buttonLabel: info?.targetLabel ?? 'Começar Agora',
            sectionId: info?.targetSectionId ?? 'header',
            pagePath: copy.pagePath,
            mascotKind: info?.mascotKind ?? 'green',
            gesture: 'click',
            triggeredAt: new Date().toISOString(),
          })
        }
      />
      <OnboardingModalPopover
        open={onboardingOpen}
        triggerContext={onboardingTrigger}
        niches={niches}
        defaultNicheId={copy.nicheId}
        pagePath={copy.pagePath}
        onClose={() => setOnboardingOpen(false)}
        onProvisionTenant={onProvisionTenant}
        onOpenFullSignup={() =>
          onOpenSignup ? onOpenSignup() : scrollToSection('niche-signup', 'trial')
        }
        onOpenWorkspace={onOpenWorkspace}
      />
    </div>
  );
}
