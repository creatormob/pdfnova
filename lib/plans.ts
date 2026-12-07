export type PlanTierId = 'free' | 'pro' | 'business';

export interface PlanDefinition {
  id: PlanTierId;
  name: string;
  audience: string;
  monthlyPriceUsd: number;
  annualPriceUsd: number;
  maxFileSizeMb: number;
  batchLimit: string;
  aiQuota: string;
  highlights: string[];
  ctaLabel: string;
  availableNow: boolean;
}

export const SUBSCRIPTION_PLANS: PlanDefinition[] = [
  {
    id: 'free',
    name: 'Free',
    audience: 'For students, freelancers, and everyday tasks',
    monthlyPriceUsd: 0,
    annualPriceUsd: 0,
    maxFileSizeMb: 50,
    batchLimit: 'Single workflow at a time',
    aiQuota: 'Standard fair-use AI analysis',
    highlights: [
      'All 23 core browser-based PDF tools',
      'Up to 50 MB per file',
      'Zero watermarks on exported files',
      '100% local processing for core PDF tools',
      'Optional AI document workspace access',
    ],
    ctaLabel: 'Use Free Workspace',
    availableNow: true,
  },
  {
    id: 'pro',
    name: 'Pro',
    audience: 'For power users and document-heavy professionals',
    monthlyPriceUsd: 9,
    annualPriceUsd: 7,
    maxFileSizeMb: 250,
    batchLimit: 'Up to 25 files per batch',
    aiQuota: 'Higher daily AI analysis limits',
    highlights: [
      'Everything in Free',
      'Expanded 250 MB per-file processing',
      'Multi-file batch compression & conversion',
      'Extended AI document context window',
      'Priority support via email',
    ],
    ctaLabel: 'Join Pro Early Access',
    availableNow: false,
  },
  {
    id: 'business',
    name: 'Business',
    audience: 'For scaling operations and engineering teams',
    monthlyPriceUsd: 24,
    annualPriceUsd: 19,
    maxFileSizeMb: 1000,
    batchLimit: 'Unlimited bulk queues + REST API',
    aiQuota: 'Dedicated team AI quota',
    highlights: [
      'Everything in Pro',
      'Up to 1 GB document support',
      'Programmatic PDF REST API keys',
      'Shared team seats and centralized billing',
      'Custom retention & security documentation',
    ],
    ctaLabel: 'Contact Sales for Team Access',
    availableNow: false,
  },
];

export const PLAN_COMPARISON_ROWS: {
  feature: string;
  free: string;
  pro: string;
  business: string;
}[] = [
  {
    feature: 'All 23 Core PDF Tools',
    free: 'Included',
    pro: 'Included',
    business: 'Included',
  },
  {
    feature: 'Maximum File Size',
    free: '50 MB',
    pro: '250 MB',
    business: '1 GB',
  },
  {
    feature: 'Local Browser Privacy Mode',
    free: 'Included',
    pro: 'Included',
    business: 'Included',
  },
  {
    feature: 'Watermarks on Outputs',
    free: 'None',
    pro: 'None',
    business: 'None',
  },
  {
    feature: 'Batch Multi-File Operations',
    free: 'Merge, Organize, Images to PDF',
    pro: 'Up to 25 files across all tools',
    business: 'Unlimited bulk workflows',
  },
  {
    feature: 'AI Document Tools (Optional)',
    free: 'Standard fair-use',
    pro: 'Extended context & higher limits',
    business: 'Dedicated team allocation',
  },
  {
    feature: 'Developer REST API Access',
    free: 'Not included',
    pro: 'Not included',
    business: 'Included',
  },
  {
    feature: 'Team Workspace & Seat Management',
    free: '1 user',
    pro: '1 user',
    business: 'Multi-seat admin controls',
  },
];
