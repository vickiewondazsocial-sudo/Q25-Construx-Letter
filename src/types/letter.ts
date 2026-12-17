export type LetterStatus = 'draft' | 'final' | 'sent';
export type UserRole = 'admin' | 'staff';
export type AppView = 'editor' | 'archive' | 'templates' | 'trash';

export interface MarginBox {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface PageMargins {
  p1: MarginBox;
  p2: MarginBox;
}

export interface Letter {
  id: string;
  userId: string;
  referenceNo: string;
  status: LetterStatus;
  recipientName: string;
  recipientTitle: string;
  recipientAddress: string;
  subject: string;
  salutation: string;
  body: string;
  letterDate: string;
  closingLine: string;
  signatureApplied: boolean;
  isDeleted: boolean;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TemplateItem {
  id: string;
  userId: string;
  title: string;
  category: string;
  subject: string;
  salutation: string;
  body: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  createdAt: string;
  updatedAt: string;
}

export interface LetterBlock {
  id: string;
  type: 'refdate' | 'recipient' | 'subject' | 'salutation' | 'heading' | 'table' | 'list' | 'para' | 'signoff' | 'error';
  html: string;
  text: string;
  keepTogether: boolean;
  isTable?: boolean;
  /** Blank paragraph authored in the composer — renders as a blank line so spacing carries into preview/export. */
  isSpacer?: boolean;
  heightEstimate: number;
}

export const COMPANY_INFO = {
  name: 'Q25 LUXURY CONSTRUX',
  rc: 'RC 8786514',
  address: 'La 17, Asgard Drive, DME Estate, Lokogoma, FCT-Abuja',
  phone: '+2348103706865',
  email: 'q25luxuryconstrux@gmail.com',
} as const;

export const CEO_INFO = {
  name: 'Olalekan Sanusi',
  position: 'Chief Executive Officer',
  shortTitle: 'CEO',
} as const;

export const DEFAULT_MARGINS: PageMargins = {
  p1: { top: 176, right: 62, bottom: 118, left: 62 },
  p2: { top: 72, right: 62, bottom: 118, left: 62 },
};

// Synchronized verbatim with firebase-blueprint.json maxLength constraints
export const BLUEPRINT_LIMITS = {
  referenceNoMax: 40,
  recipientNameMax: 200,
  recipientTitleMax: 200,
  recipientAddressMax: 500,
  subjectMax: 300,
  salutationMax: 150,
  bodyMax: 150000,
  letterDateMax: 20,
  closingLineMax: 150,
  templateTitleMax: 150,
  templateCategoryMax: 60,
  displayNameMax: 120,
} as const;

export const PRESET_TEMPLATES: Omit<TemplateItem, 'id' | 'userId' | 'createdAt' | 'updatedAt'>[] = [
  {
    title: 'Project Commencement & Mobilization Notice',
    category: 'Construction Operations',
    subject: 'NOTICE OF SITE MOBILIZATION AND PROJECT COMMENCEMENT',
    salutation: 'Dear Sir/Madam,',
    body: `<p>Following the execution of the Construction Agreement and receipt of the initial mobilization tranche, we formally notify your office that <strong>Q25 Luxury Construx</strong> will commence full site mobilization on the scheduled start date.</p><p><strong>Mobilization Scope & Milestones:</strong></p><ul><li>Site hoarding, perimeter security setup, and surveyor setting-out verification.</li><li>Substructure excavation inspection and reinforcement steel testing.</li><li>Submission of the approved construction programme and weekly progress schedule.</li></ul><p>Our Project Director will coordinate directly with your appointed site representative to ensure seamless execution to luxury architectural specifications.</p>`,
  },
  {
    title: 'Milestone Valuation & Payment Certificate',
    category: 'Commercial & BOQ',
    subject: 'SUBMISSION OF INTERIM VALUATION CERTIFICATE',
    salutation: 'Dear Sir,',
    body: `<p>We respectfully submit herewith our Interim Valuation for completed structural and architectural finishing works executed in accordance with the approved Bill of Quantities and contract drawings.</p><table class="letter-table"><thead><tr><th>Item</th><th>Work Package Description</th><th>Completion</th><th>Amount (₦)</th></tr></thead><tbody><tr><td>1</td><td>Substructure & Reinforced Concrete Frame</td><td>100%</td><td class="num">₦18,500,000</td></tr><tr><td>2</td><td>Masonry Partitioning & MEP First Fix</td><td>85%</td><td class="num">₦9,250,000</td></tr><tr><td colspan="3" style="text-align:right; font-weight:700">Total Certified Due</td><td class="num" style="font-weight:700">₦27,750,000</td></tr></tbody></table><p>Kindly process remittance within fourteen (14) working days to maintain uninterrupted site material procurement.</p>`,
  },
  {
    title: 'Executive Proposal & Design-Build Mandate',
    category: 'Client Relations',
    subject: 'EXECUTIVE PROPOSAL FOR LUXURY RESIDENTIAL DEVELOPMENT',
    salutation: 'Dear Sir/Madam,',
    body: `<p>Thank you for entrusting <strong>Q25 Luxury Construx</strong> with the opportunity to present our turnkey design-build proposal for your signature residential development.</p><p>Our mandate combines bespoke structural engineering, curated architectural finishes, and disciplined cost governance to deliver enduring residential value across every square meter.</p><p>We remain at your disposal for an executive briefing at our Abuja studio or on-site walkthrough at your earliest convenience.</p>`,
  },
];
