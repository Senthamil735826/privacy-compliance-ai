export const PRIMARY_CATEGORIES = [
  {
    id: 'A1',
    name: 'Data Collection & Identity',
    shortName: 'Basic Information',
    description: 'Core metadata regarding the privacy policy document, legal identity of the data controller, and official contact channels.',
    piplArticle: 'PIPL Article 17',
    secondaryIds: ['B1', 'B2', 'B3', 'B4', 'B5', 'B6'],
  },
  {
    id: 'A2',
    name: 'Purpose Specification & Transparency',
    shortName: 'Purpose Specification',
    description: 'Transparency, legal basis, notice-and-consent mechanisms, cookie tracking disclosure, and opt-out modalities.',
    piplArticle: 'PIPL Articles 5, 6, 14, 17',
    secondaryIds: ['B7', 'B8', 'B9', 'B10', 'B11', 'B12'],
  },
  {
    id: 'A3',
    name: 'Legal Basis & Purpose Restriction',
    shortName: 'Legal Basis',
    description: 'Principles of minimum necessity, purpose limitation, and secondary or special purpose processing rules.',
    piplArticle: 'PIPL Articles 6, 13, 24',
    secondaryIds: ['B13', 'B14', 'B15'],
  },
  {
    id: 'A4',
    name: 'Data Retention & Security Safeguards',
    shortName: 'Data Retention',
    description: 'Physical and logical storage locations, data retention ceilings, technical security measures, self-inspection, and breach notification.',
    piplArticle: 'PIPL Articles 19, 51, 57',
    secondaryIds: ['B16', 'B17', 'B18', 'B19', 'B20', 'B21', 'B22'],
  },
  {
    id: 'A5',
    name: 'Data Subject Rights & Redress',
    shortName: 'Subject Rights',
    description: 'User rights of data access, rectification, erasure, portability, consent revocation, account cancellation, and complaint avenues.',
    piplArticle: 'PIPL Articles 44, 45, 46, 47, 49, 50',
    secondaryIds: ['B23', 'B24', 'B25', 'B26', 'B27', 'B28', 'B29'],
  },
  {
    id: 'A6',
    name: 'Third-Party Sharing & Transfers',
    shortName: 'Third-Party Sharing',
    description: 'Legal boundaries and safeguards governing third-party data processors, joint controllers, cross-border transfers, and disclosures.',
    piplArticle: 'PIPL Articles 21, 23, 38',
    secondaryIds: ['B30', 'B31', 'B32', 'B33', 'B34', 'B35'],
  },
  {
    id: 'A7',
    name: "Children's Privacy Protection",
    shortName: "Children's Privacy",
    description: 'Specific heightened protections, parental verification, consent triggers, anonymization, and risk assessments for minors under 14.',
    piplArticle: 'PIPL Articles 28, 31, 55',
    secondaryIds: ['B36', 'B37', 'B38', 'B39', 'B40'],
  },
]

export const CALIBRATED_INHERENT_DIFFICULTY = {
  B1: 0.15, B2: 0.35, B3: 0.15, B4: 0.20, B5: 0.25, B6: 0.20,
  B7: 0.40, B8: 0.45, B9: 0.35, B10: 0.45, B11: 0.55, B12: 0.45,
  B13: 0.75, B14: 0.65, B15: 0.80,
  B16: 0.60, B17: 0.55, B18: 0.50, B19: 0.60, B20: 0.45, B21: 0.50, B22: 0.70,
  B23: 0.60, B24: 0.65, B25: 0.70, B26: 0.75, B27: 0.70,
  B28: 0.50, B29: 0.50, B30: 0.55, B31: 0.60, B32: 0.65, B33: 0.65, B34: 0.55,
  B35: 0.70, B36: 0.75, B37: 0.80, B38: 0.75, B39: 0.70, B40: 0.60,
}

export const SECONDARY_INDICATORS = [
  {
    id: 'B1',
    name: 'Privacy Policy Title',
    primary: 'A1',
    description: 'Explicit formal title of the privacy policy document or statement.',
    piplArticle: 'PIPL Art. 17',
    piplTitle: 'Notification of Policy Existence',
    legalRequirement: 'Processors must conspicuously identify and present the official privacy policy in plain, accessible language prior to collection.',
    rectification: 'Provide a clear, prominent heading designating the document as the official Privacy Policy.'
  },
  {
    id: 'B2',
    name: 'Version Number',
    primary: 'A1',
    description: 'Document release version, revision code, or iteration identifier.',
    piplArticle: 'PIPL Art. 17 / GB/T 35273',
    piplTitle: 'Policy Versioning & Auditing',
    legalRequirement: 'Document version numbers ensure audit traceability and allow data subjects to track changes across iterations.',
    rectification: 'State the specific version number (e.g., Version 1.0) near the policy preamble.'
  },
  {
    id: 'B3',
    name: 'Effective Date',
    primary: 'A1',
    description: 'Calendar date upon which the current policy terms come into legal force.',
    piplArticle: 'PIPL Art. 17',
    piplTitle: 'Commencement of Legal Terms',
    legalRequirement: 'The precise calendar date when processing obligations take legal effect must be stated unambiguously.',
    rectification: 'Disclose an explicit Effective Date (YYYY-MM-DD) indicating when current terms became binding.'
  },
  {
    id: 'B4',
    name: 'Update Date',
    primary: 'A1',
    description: 'Calendar date documenting the most recent modification or revision.',
    piplArticle: 'PIPL Art. 17',
    piplTitle: 'Notice of Revisions',
    legalRequirement: 'Individuals must be informed of the exact date when policy modifications were last published.',
    rectification: 'Include a "Last Updated" timestamp reflecting recent policy amendments.'
  },
  {
    id: 'B5',
    name: 'Data Controller Identity',
    primary: 'A1',
    description: 'Legal corporate identity, registered organization, or entity responsible for processing.',
    piplArticle: 'PIPL Art. 17(1)',
    piplTitle: 'Identity of Personal Information Processor',
    legalRequirement: 'The full legal name of the corporate entity controlling data processing must be explicitly disclosed.',
    rectification: 'Specify the registered business or corporate entity name operating the IoT service.'
  },
  {
    id: 'B6',
    name: 'Contact Information & DPO',
    primary: 'A1',
    description: 'Designated email, phone number, physical address, or DPO point of contact.',
    piplArticle: 'PIPL Art. 17(1), Art. 50',
    piplTitle: 'Contact Channels & DPO Office',
    legalRequirement: 'Direct, operational contact channels (email, phone, address, or DPO) must be provided for inquiries and rights requests.',
    rectification: 'Provide a dedicated email (e.g., privacy@company.com) or physical address for privacy inquiries.'
  },

  {
    id: 'B7',
    name: 'Purpose and Scope of Collection',
    primary: 'A2',
    description: 'Itemized explanation of personal data categories gathered and specific business purposes.',
    piplArticle: 'PIPL Art. 6, Art. 17(2)',
    piplTitle: 'Specific Purpose & Data Categories',
    legalRequirement: 'Itemize all categories of personal information collected and state the corresponding, explicit business purposes.',
    rectification: 'Tabulate or itemize data categories (e.g., email, device ID, location) mapped to distinct business purposes.'
  },
  {
    id: 'B8',
    name: 'Transparency in Collection',
    primary: 'A2',
    description: 'Clear, plain-language disclosure detailing methods and avenues of information collection.',
    piplArticle: 'PIPL Art. 5, Art. 7',
    piplTitle: 'Openness & Transparency Principle',
    legalRequirement: 'Processing rules must be published openly, clearly explaining how data is gathered (direct input, automated sensors, third parties).',
    rectification: 'Describe the exact collection avenues: direct user submission, automated background telemetry, or SDKs.'
  },
  {
    id: 'B9',
    name: 'Use of Cookies or Similar Technology',
    primary: 'A2',
    description: 'Technical tracking disclosure covering HTTP cookies, web beacons, SDKs, or local storage.',
    piplArticle: 'PIPL Art. 14, Art. 17',
    piplTitle: 'Technical Tracking Disclosures',
    legalRequirement: 'Explain the deployment of cookies, embedded SDKs, device fingerprints, or local caching mechanisms.',
    rectification: 'Disclose specific tracking technologies deployed, their lifespan, and management options.'
  },
  {
    id: 'B10',
    name: 'Notice and Consent Mechanism',
    primary: 'A2',
    description: 'Affirmative opt-in or unambiguous notification mechanism prior to personal data collection.',
    piplArticle: 'PIPL Art. 13, Art. 14',
    piplTitle: 'Voluntary & Explicit Consent',
    legalRequirement: 'Consent must be informed, voluntary, explicit, and given prior to initial personal information processing.',
    rectification: 'Commit to obtaining affirmative consent (e.g., active checkbox or dialog agreement) before processing.'
  },
  {
    id: 'B11',
    name: 'Opt-out Options',
    primary: 'A2',
    description: 'Mechanisms allowing users to refuse, object to, or opt out of specific collection channels.',
    piplArticle: 'PIPL Art. 15, Art. 24',
    piplTitle: 'Right of Refusal & Opt-Out',
    legalRequirement: 'Users must have accessible options to opt out of non-essential collection, direct marketing, and profiling.',
    rectification: 'Provide in-app toggle settings or unsubscribe links enabling users to opt out of optional telemetry.'
  },
  {
    id: 'B12',
    name: "Protection of Minors' Information",
    primary: 'A2',
    description: 'Baseline collection safeguards addressing age verification and collection limits for minors.',
    piplArticle: 'PIPL Art. 28, Art. 31',
    piplTitle: 'Minor Safeguards Baseline',
    legalRequirement: 'Establish collection thresholds, age gates, and baseline restrictions regarding data from minors.',
    rectification: 'State clear age thresholds and clarify whether the service is intended for minors under 14.'
  },

  {
    id: 'B13',
    name: 'Minimum Necessity Principle',
    primary: 'A3',
    description: 'Data minimization covenant ensuring only strictly required data is processed for stated goals.',
    piplArticle: 'PIPL Art. 6',
    piplTitle: 'Data Minimization Principle',
    legalRequirement: 'Data collection must be limited to the minimum scope strictly necessary to realize the processing purpose.',
    rectification: 'Commit explicitly to data minimization principles, avoiding excessive or bundled data harvesting.'
  },
  {
    id: 'B14',
    name: 'Purpose Restriction',
    primary: 'A3',
    description: 'Prohibition against utilizing collected personal data beyond explicitly disclosed reasons.',
    piplArticle: 'PIPL Art. 6, Art. 14',
    piplTitle: 'Purpose Limitation Covenant',
    legalRequirement: 'Personal information cannot be processed beyond the scope of initial user authorization without fresh consent.',
    rectification: 'Affirm that data will not be repurposed or used for secondary incompatible objectives without separate consent.'
  },
  {
    id: 'B15',
    name: 'Special Purpose Usage Rules',
    primary: 'A3',
    description: 'Safeguards for algorithmic decision-making, marketing profiling, or secondary analytics.',
    piplArticle: 'PIPL Art. 24',
    piplTitle: 'Automated Decision-Making Transparency',
    legalRequirement: 'Where automated profiling or push notifications occur, ensure transparency, fairness, and options to reject push personalization.',
    rectification: 'Disclose automated profiling mechanisms and provide an option to switch off personalized recommendation feeds.'
  },

  {
    id: 'B16',
    name: 'Storage Location',
    primary: 'A4',
    description: 'Geographic jurisdiction or cloud infrastructure region where user data is hosted.',
    piplArticle: 'PIPL Art. 40',
    piplTitle: 'Domestic Storage & Infrastructure',
    legalRequirement: 'Disclose the geographical location (e.g., within China / specific servers) where personal records are retained.',
    rectification: 'Explicitly specify the sovereign jurisdiction and data centers where collected data is stored.'
  },
  {
    id: 'B17',
    name: 'Retention Time & Deletion Mechanism',
    primary: 'A4',
    description: 'Defined duration of retention and automatic/proactive deletion or destruction protocols.',
    piplArticle: 'PIPL Art. 19, Art. 47',
    piplTitle: 'Retention Ceilings & Erasure Protocol',
    legalRequirement: 'Retention periods shall be the minimum necessary; once purposes expire, data must be deleted or anonymized.',
    rectification: 'Define specific retention schedules (e.g., 6 months post account closure) and automatic deletion procedures.'
  },
  {
    id: 'B18',
    name: 'Safety Qualification Description',
    primary: 'A4',
    description: 'Compliance with formal security standards, ISO/IEC certifications, or SOC-2 reports.',
    piplArticle: 'PIPL Art. 51',
    piplTitle: 'Security Baseline & Certifications',
    legalRequirement: 'Reference industry security standards (MLPS Level 3, ISO/IEC 27001) demonstrating structural security posture.',
    rectification: 'Cite adherence to standardized cybersecurity benchmarks or formal compliance certifications.'
  },
  {
    id: 'B19',
    name: 'Security Measures',
    primary: 'A4',
    description: 'Technical controls including AES encryption at rest, TLS in transit, and role-based access.',
    piplArticle: 'PIPL Art. 51(1)-(5)',
    piplTitle: 'Technical & Organizational Safeguards',
    legalRequirement: 'Implement encryption, de-identification, access controls, network firewalls, and employee privacy training.',
    rectification: 'Detail technical safeguards: AES-256 storage encryption, TLS 1.3 transit encryption, and role-based access.'
  },
  {
    id: 'B20',
    name: 'Emergency Handling of Leaks',
    primary: 'A4',
    description: 'Documented disaster recovery and incident containment plan for data leak mitigation.',
    piplArticle: 'PIPL Art. 57',
    piplTitle: 'Breach Containment & Remediation',
    legalRequirement: 'Formulate an incident response emergency plan to mitigate harm immediately if personal data is exposed or breached.',
    rectification: 'Describe the emergency containment protocol activated in the event of an unauthorized security exposure.'
  },
  {
    id: 'B21',
    name: 'Security Self-Inspection',
    primary: 'A4',
    description: 'Internal audit cadence, vulnerability scans, and security risk assessment regimes.',
    piplArticle: 'PIPL Art. 51(5), Art. 54',
    piplTitle: 'Periodic Compliance Auditing',
    legalRequirement: 'Processors must conduct regular compliance self-audits and security risk assessments.',
    rectification: 'Document periodic internal vulnerability scanning and annual compliance auditing practices.'
  },
  {
    id: 'B22',
    name: 'Security Incident Notification',
    primary: 'A4',
    description: 'Commitment to notify impacted data subjects and statutory authorities upon a breach event.',
    piplArticle: 'PIPL Art. 57',
    piplTitle: 'Mandatory Breach Notification',
    legalRequirement: 'Upon data leakage or loss, immediately notify supervisory departments and affected individuals with remediation steps.',
    rectification: 'Include an explicit commitment to notify users and regulatory agencies within statutory breach windows.'
  },

  {
    id: 'B23',
    name: 'Data Access Rights',
    primary: 'A5',
    description: 'Procedures granting individuals right of access to review their stored personal records.',
    piplArticle: 'PIPL Art. 45',
    piplTitle: 'Right to Consult & Copy',
    legalRequirement: 'Individuals have the right to consult and duplicate their personal information from the processor.',
    rectification: 'Provide an in-app portal or operational workflow for users to request copies of their stored personal data.'
  },
  {
    id: 'B24',
    name: 'Right to Correction and Deletion',
    primary: 'A5',
    description: 'Mechanisms enabling subjects to rectify inaccurate entries or request permanent erasure.',
    piplArticle: 'PIPL Art. 46, Art. 47',
    piplTitle: 'Right of Rectification & Erasure',
    legalRequirement: 'Processors must correct verified errors upon user request and delete records when retention terms expire.',
    rectification: 'Document steps for users to modify incorrect records or trigger permanent deletion of their data.'
  },
  {
    id: 'B25',
    name: 'Withdrawal of Consent',
    primary: 'A5',
    description: 'Unconditional capability for users to retract previously granted processing consent.',
    piplArticle: 'PIPL Art. 15',
    piplTitle: 'Right to Withdraw Consent',
    legalRequirement: 'Withdrawal of consent must be as convenient as granting consent, without punitive service degradation.',
    rectification: 'Provide a clear, convenient mechanism to revoke consent for elective data processing features.'
  },
  {
    id: 'B26',
    name: 'Data Portability Services',
    primary: 'A5',
    description: 'Provision of user data in structured, commonly used, and machine-readable format.',
    piplArticle: 'PIPL Art. 45',
    piplTitle: 'Right to Data Portability',
    legalRequirement: 'Where requested and statutory conditions are met, provide pathways to transfer personal data to another processor.',
    rectification: 'Support machine-readable exports (JSON/CSV) enabling data subjects to port their records.'
  },
  {
    id: 'B27',
    name: 'Privacy Preferences Settings',
    primary: 'A5',
    description: 'User-facing account controls or preference centers to manage privacy permissions.',
    piplArticle: 'PIPL Art. 15, Art. 24',
    piplTitle: 'Autonomous Privacy Controls',
    legalRequirement: 'Equip users with self-service preference dashboards to manage permissions, tracking, and communication.',
    rectification: 'Offer a centralized Privacy Settings panel allowing fine-grained permission management.'
  },
  {
    id: 'B28',
    name: 'Right to Cancel Account',
    primary: 'A5',
    description: 'Autonomous right and workflow to deregister, terminate, and delete account profiles.',
    piplArticle: 'PIPL Art. 47(4)',
    piplTitle: 'Account Deregistration Right',
    legalRequirement: 'Processors must provide accessible, timely deregistration procedures, purging data upon account cancellation.',
    rectification: 'Detail the account cancellation pathway and guarantee data deletion within a defined post-termination window.'
  },
  {
    id: 'B29',
    name: 'Supervision and Complaint Channels',
    primary: 'A5',
    description: 'Designated regulatory authority contacts and internal grievance redressal procedures.',
    piplArticle: 'PIPL Art. 50',
    piplTitle: 'Complaint & Dispute Redressal Mechanism',
    legalRequirement: 'Establish a convenient grievance redressal mechanism and publish response timeframes for user complaints.',
    rectification: 'State the grievance submission channel and commit to resolving privacy complaints within 15 working days.'
  },

  {
    id: 'B30',
    name: 'Scope/Purpose of Entrusted Processing',
    primary: 'A6',
    description: 'Delineation of activities outsourced to third-party sub-processors and vendors.',
    piplArticle: 'PIPL Art. 21',
    piplTitle: 'Entrusted Sub-Processor Boundaries',
    legalRequirement: 'Agree on processing purpose, duration, types of data, and security measures in sub-processor agreements.',
    rectification: 'List categories of sub-processors (cloud hosts, SMS gateways, analytics) and their strictly bounded scopes.'
  },
  {
    id: 'B31',
    name: "User's Explicit Authorization for Sharing",
    primary: 'A6',
    description: 'Requirement of user consent before disclosing personal data to external commercial parties.',
    piplArticle: 'PIPL Art. 23',
    piplTitle: 'Separate Consent for Third-Party Disclosures',
    legalRequirement: 'Sharing personal data with another processor requires separate, explicit, and informed user consent.',
    rectification: 'Prohibit unauthorized third-party transfers and require separate consent before external data disclosures.'
  },
  {
    id: 'B32',
    name: 'Recipient Identity Disclosure',
    primary: 'A6',
    description: 'Specific names or categorized industries of third parties receiving transferred data.',
    piplArticle: 'PIPL Art. 23',
    piplTitle: 'Identity of Third-Party Recipients',
    legalRequirement: 'Inform individuals of the actual names or categories, contact methods, and processing goals of recipients.',
    rectification: 'Provide a list or directory identifying third-party SDK partners and sub-processor identities.'
  },
  {
    id: 'B33',
    name: 'Rights and Obligations of Recipient',
    primary: 'A6',
    description: 'Contractual clauses mandating equivalent data protection by third-party recipients.',
    piplArticle: 'PIPL Art. 21, Art. 23',
    piplTitle: 'Third-Party Contractual Safeguards',
    legalRequirement: 'Supervise recipients through contractual covenants ensuring protections equivalent to statutory standards.',
    rectification: 'Affirm that third parties are contractually bound to maintain strict confidentiality and security.'
  },
  {
    id: 'B34',
    name: 'Public Disclosure of Sharing Risks',
    primary: 'A6',
    description: 'Transparent disclosure of inherent security risks associated with sharing and disclosure.',
    piplArticle: 'PIPL Art. 55',
    piplTitle: 'Risk Disclosure & Impact Assessment',
    legalRequirement: 'Conduct personal information protection impact assessments and inform users of residual sharing risks.',
    rectification: 'Disclose potential transmission risks and outline organizational safeguards mitigating external exposure.'
  },
  {
    id: 'B35',
    name: 'Cross-border Data Transfer Conditions',
    primary: 'A6',
    description: 'Conditions, standard contractual clauses (SCCs), or adequacy decisions for international transfer.',
    piplArticle: 'PIPL Art. 38, Art. 39',
    piplTitle: 'Cross-Border Transmission Requirements',
    legalRequirement: 'Obtain separate consent, perform security assessment, and pass CAC standard contract filing for outbound data.',
    rectification: 'State if data leaves China, identify foreign recipients, and cite applicable legal mechanisms (CAC SCCs).'
  },

  {
    id: 'B36',
    name: "Collection of Children's Information",
    primary: 'A7',
    description: 'Strict conditions and prohibitions regarding the intentional collection of child personal data.',
    piplArticle: 'PIPL Art. 28, Art. 31',
    piplTitle: 'Minors Sensitive Data Threshold',
    legalRequirement: 'Personal information of minors under 14 constitutes sensitive personal data requiring heightened protection rules.',
    rectification: 'Disclose specific rules for children under 14 and whether child data collection is strictly prohibited or regulated.'
  },
  {
    id: 'B37',
    name: 'Child Identity Smart Trigger',
    primary: 'A7',
    description: 'Algorithmic or declarative detection triggering enhanced minor protections upon age realization.',
    piplArticle: 'PIPL Art. 31',
    piplTitle: 'Age Detection & Protection Trigger',
    legalRequirement: 'Systems must trigger dedicated minor protection workflows immediately upon discovering a user is a child.',
    rectification: 'Implement and disclose an automatic protection trigger activated when a child user profile is identified.'
  },
  {
    id: 'B38',
    name: "Anonymization of Children's Information",
    primary: 'A7',
    description: 'Requirement to de-identify or hash child records prior to any aggregation or analytics.',
    piplArticle: 'PIPL Art. 28, Art. 51',
    piplTitle: 'De-identification of Child Data',
    legalRequirement: 'Processors must de-identify or securely hash minors\' records prior to any storage or analytics.',
    rectification: 'State that child personal data is encrypted, de-identified, and segregated from standard analytics.'
  },
  {
    id: 'B39',
    name: 'Child Privacy Protection & Parental Consent',
    primary: 'A7',
    description: 'Verification of verifiable parental consent (VPC) before gathering or processing child data.',
    piplArticle: 'PIPL Art. 31',
    piplTitle: 'Verifiable Parental Consent (VPC)',
    legalRequirement: 'Processors must obtain verifiable affirmative consent from parents or legal guardians before processing child data.',
    rectification: 'Establish a verifiable parental consent mechanism (email/SMS confirmation) before processing child accounts.'
  },
  {
    id: 'B40',
    name: 'Security Risk Assessment for Children',
    primary: 'A7',
    description: 'Dedicated impact assessment on children’s safety, mental wellbeing, and commercial exploitation.',
    piplArticle: 'PIPL Art. 55(2)',
    piplTitle: 'Mandatory Child PIPIA',
    legalRequirement: 'A personal information protection impact assessment (PIPIA) must be conducted before processing minors\' data.',
    rectification: 'Conduct and document a dedicated impact assessment evaluating minors\' safety and privacy risks.'
  },
]

// Helper lookup tables
export const INDICATOR_MAP = Object.fromEntries(
  SECONDARY_INDICATORS.map((ind) => [ind.id, ind])
)

export const PRIMARY_MAP = Object.fromEntries(
  PRIMARY_CATEGORIES.map((cat) => [cat.id, cat])
)

/**
 * Deterministic TCAM Complexity Calculator
 * Implements: theta_i = w_h * H_i + w_s * S_i
 * Where S_i = 1 - [1/3 * R + 1/3 * (1-D) + 1/3 * (1-A)]
 */
export function calculateDeterministicTCAM(indicator, totalChunks = 10) {
  const id = indicator.id
  const primaryId = indicator.primary || 'A1'
  const inhDiff = CALIBRATED_INHERENT_DIFFICULTY[id] || 0.50

  const hasEvidence = indicator.matched && indicator.evidence && indicator.evidence.length > 0
  const evText = hasEvidence ? indicator.evidence[0].text : ''

  // Deterministic proxies based on real text and rule attributes
  let recall = 0.0
  let dispersion = 0.0
  let ambiguity = 1.0

  if (hasEvidence && evText) {
    const wordCount = evText.trim().split(/\s+/).length
    recall = Math.min(1.0, Math.max(0.15, wordCount / 45.0))

    // Dispersion proxy: multiple sentences or chunk span
    const sentenceCount = (evText.match(/[.!?]+/g) || []).length
    dispersion = Math.min(1.0, Math.max(0.05, (sentenceCount - 1) * 0.20))

    // Ambiguity proxy: hedge words check
    const hedges = ['may', 'might', 'could', 'from time to time', 'applicable', 'generally']
    const evLower = evText.toLowerCase()
    let hedgeHits = 0
    hedges.forEach(h => {
      if (evLower.includes(h)) hedgeHits++
    })
    ambiguity = Math.min(1.0, Math.max(0.10, hedgeHits * 0.25 + 0.15))
  }

  // Scarcity formula from IEEE paper Eq. 18: S_i = 1 - [beta1*R + beta2*(1-D) + beta3*(1-A)]
  // Paper weights: beta = [0.4, 0.3, 0.3]
  const scarcity = Math.min(1.0, Math.max(0.0, 1.0 - (
    0.4 * recall +
    0.3 * (1.0 - dispersion) +
    0.3 * (1.0 - ambiguity)
  )))

  // Complexity score theta = 0.5 * H + 0.5 * S (Eq. 17)
  const complexity = Math.min(1.0, Math.max(0.0, 0.5 * inhDiff + 0.5 * scarcity))

  // Thresholds from IEEE paper
  let evaluators = 1
  let level = 'low'
  if (complexity >= 0.70) {
    evaluators = 5
    level = 'high'
  } else if (complexity >= 0.40) {
    evaluators = 3
    level = 'medium'
  }

  return {
    inherent_difficulty: parseFloat(inhDiff.toFixed(3)),
    evidence_recall: parseFloat(recall.toFixed(3)),
    evidence_dispersion: parseFloat(dispersion.toFixed(3)),
    semantic_ambiguity: parseFloat(ambiguity.toFixed(3)),
    evidence_scarcity: parseFloat(scarcity.toFixed(3)),
    complexity_score: parseFloat(complexity.toFixed(4)),
    complexity_level: level,
    evaluator_count: evaluators,
    rationale: `Inherent difficulty H=${inhDiff.toFixed(2)}, Scarcity S=${scarcity.toFixed(2)} based on Recall R=${recall.toFixed(2)}, Ambiguity A=${ambiguity.toFixed(2)}. Routed to ${evaluators} agent(s).`
  }
}

/**
 * Classify Evidence Quality into the paper's 4 categories:
 * Strong, Medium, Weak, Missing
 */
export function classifyEvidenceQuality(indicator, tcamMetrics) {
  if (!indicator.matched || !indicator.evidence || indicator.evidence.length === 0) {
    return 'Missing'
  }
  const recall = tcamMetrics?.evidence_recall ?? 0.5
  const ambiguity = tcamMetrics?.semantic_ambiguity ?? 0.5
  const matchedBy = indicator.matched_by || ''

  if (recall >= 0.70 && ambiguity <= 0.35) {
    return 'Strong'
  }
  if (recall >= 0.40 || matchedBy.includes('ALL')) {
    return 'Medium'
  }
  return 'Weak'
}

/**
 * Consistency Verification Engine
 * Analyzes cross-indicator coherence according to legal logic
 */
export function performConsistencyVerification(indicators) {
  const map = {}
  indicators.forEach(i => { map[i.id] = i })

  const checks = [
    {
      id: 'CHK-01',
      name: 'Purpose Limitation Coherence (Purpose Coverage)',
      indicatorPair: ['B7', 'B14'],
      rule: 'The purposes disclosed for collection (B7) must be fully covered by the purpose-restriction usage set (B14). (Paper Section III-G)',
      verify: () => {
        const hasB7 = map['B7']?.matched
        const hasB14 = map['B14']?.matched
        if (hasB7 && !hasB14) {
          return {
            passed: false,
            status: 'CONFLICT_DETECTED',
            severity: 'HIGH',
            reason: 'Data categories and business purposes are defined in B7, but B14 (Purpose Restriction) lacks an explicit covenant restricting processing to disclosed purposes.',
            recommendation: 'Add an explicit declaration that personal data will never be utilized for secondary purposes without separate consent.'
          }
        }
        return { passed: true, status: 'VERIFIED', reason: 'Purpose definition and restriction covenants are coherent.' }
      }
    },
    {
      id: 'CHK-02',
      name: 'Recipient Identification Coherence',
      indicatorPair: ['B30', 'B32'],
      rule: 'If sharing/transfer scope is disclosed (B30), recipient identity (B32) must be identifiable, not left generic. (Paper Section III-G)',
      verify: () => {
        const hasB30 = map['B30']?.matched
        const hasB32 = map['B32']?.matched
        if (hasB30 && !hasB32) {
          return {
            passed: false,
            status: 'GAP_IDENTIFIED',
            severity: 'HIGH',
            reason: 'Entrusted processing / sharing scope is disclosed (B30), but third-party recipient identities (B32 / PIPL Art. 23) are omitted or generic.',
            recommendation: 'Itemize the corporate names and contact details of all third-party data recipients under B32.'
          }
        }
        return { passed: true, status: 'VERIFIED', reason: 'Third-party sharing scope specifies clear recipient identity criteria.' }
      }
    },
    {
      id: 'CHK-03',
      name: 'Recipient Accountability Coherence',
      indicatorPair: ['B30', 'B33'],
      rule: 'If sharing/transfer scope is disclosed (B30), the recipient rights & obligations (B33) should be specified. (Paper Section III-G)',
      verify: () => {
        const hasB30 = map['B30']?.matched
        const hasB33 = map['B33']?.matched
        if (hasB30 && !hasB33) {
          return {
            passed: false,
            status: 'STATUTORY_DEFICIENCY',
            severity: 'MEDIUM',
            reason: 'Third-party sharing is indicated (B30), but statutory obligations and supervisory covenants over recipients (B33 / PIPL Art. 21) are absent.',
            recommendation: 'Establish contractual oversight covenants and security obligations binding data recipients.'
          }
        }
        return { passed: true, status: 'VERIFIED', reason: 'Third-party recipient supervisory rights and obligations are clearly defined.' }
      }
    },
    {
      id: 'CHK-04',
      name: 'Retention Time vs. Right to Deletion Coherence',
      indicatorPair: ['B17', 'B24'],
      rule: 'Retention commitments (B17) must be consistent with the right-to-deletion mechanism (B24). (Paper Section III-G)',
      verify: () => {
        const hasB17 = map['B17']?.matched
        const hasB24 = map['B24']?.matched
        if (hasB17 && !hasB24) {
          return {
            passed: false,
            status: 'LOGICAL_INCONSISTENCY',
            severity: 'MEDIUM',
            reason: 'Retention schedules exist under B17, but corresponding user rights to request premature deletion (B24 / PIPL Art. 47) are not articulated.',
            recommendation: 'Affirm that users maintain the right to trigger deletion prior to expiration of retention periods.'
          }
        }
        return { passed: true, status: 'VERIFIED', reason: 'Retention duration commitments align with individual rights to deletion.' }
      }
    },
    {
      id: 'CHK-05',
      name: 'Retention Time vs. Account Cancellation Coherence',
      indicatorPair: ['B17', 'B28'],
      rule: 'Retention commitments (B17) must be consistent with post-cancellation data handling (B28). (Paper Section III-G)',
      verify: () => {
        const hasB17 = map['B17']?.matched
        const hasB28 = map['B28']?.matched
        if (hasB17 && !hasB28) {
          return {
            passed: false,
            status: 'GAP_IDENTIFIED',
            severity: 'MEDIUM',
            reason: 'Data retention schedules are outlined (B17), but immediate cessation of processing upon account deregistration (B28 / PIPL Art. 47(4)) is not disclosed.',
            recommendation: 'Commit to purging or anonymizing all account information upon user deregistration.'
          }
        }
        return { passed: true, status: 'VERIFIED', reason: 'Retention protocols guarantee cessation of storage upon account deregistration.' }
      }
    }
  ]

  const results = checks.map(c => {
    const outcome = c.verify()
    return {
      id: c.id,
      name: c.name,
      indicatorPair: c.indicatorPair,
      rule: c.rule,
      ...outcome
    }
  })

  const conflictCount = results.filter(r => !r.passed).length
  return {
    totalChecks: checks.length,
    passedChecks: checks.length - conflictCount,
    conflictCount,
    allConsistent: conflictCount === 0,
    results
  }
}
