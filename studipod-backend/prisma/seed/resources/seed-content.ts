// The words of the ten StudiPod team study documents seeded into the Resource library.
// Written by the StudiPod team for revision; each is a summary to study from alongside the
// official syllabus and guidance, never a replacement for them. Rendered to PDF, Word or
// PowerPoint by generate-seed-resources.ts.

export interface SeedSection {
  readonly heading: string;
  /** Short paragraphs. */
  readonly paragraphs?: readonly string[];
  readonly bullets?: readonly string[];
  /** Practice questions with their answers and a line on why. */
  readonly questions?: readonly { readonly q: string; readonly a: string }[];
}

export interface SeedDocument {
  readonly file: string;
  readonly format: 'pdf' | 'docx' | 'pptx';
  readonly title: string;
  readonly subtitle: string;
  readonly sections: readonly SeedSection[];
}

const DISCLAIMER =
  'Written by the StudiPod team as revision notes. Always check the current official syllabus, local guidelines and drug formularies before you rely on any figure here.';

export const SEED_DOCUMENTS: readonly SeedDocument[] = [
  {
    file: 'plab-1-high-yield-revision-checklist.pdf',
    format: 'pdf',
    title: 'PLAB 1 High Yield Revision Checklist',
    subtitle: 'A topic by topic checklist for the final four weeks before PLAB 1',
    sections: [
      {
        heading: 'How to use this checklist',
        paragraphs: [
          'PLAB 1 is a single best answer paper of 180 questions taken over three hours. Questions are written around the MLA content map and test safe, first line decisions for a doctor starting UK practice.',
          'Tick a topic only when you can answer three questions on it in a row without notes. Revisit anything unticked every third day.',
        ],
      },
      {
        heading: 'Emergencies you must manage first time',
        bullets: [
          'Anaphylaxis: adrenaline 500 micrograms IM (0.5 mL of 1 in 1000) in adults, repeated after 5 minutes if there is no improvement.',
          'Acute asthma: oxygen to target saturations of 94 to 98 percent, salbutamol nebulised, oral prednisolone 40 to 50 mg, then escalate to ipratropium and magnesium.',
          'Hypoglycaemia in a conscious adult: 15 to 20 g of quick acting carbohydrate, recheck glucose after 10 to 15 minutes.',
          'Suspected stroke: urgent CT head; thrombolysis is considered within 4.5 hours of onset when haemorrhage is excluded.',
          'Status epilepticus: benzodiazepine first (buccal midazolam or IV lorazepam), repeat once, then a second line antiseizure drug.',
        ],
      },
      {
        heading: 'Common chronic disease thresholds',
        bullets: [
          'Hypertension: clinic reading of 140/90 or more is confirmed with ambulatory or home monitoring (135/85 or more).',
          'Type 2 diabetes: HbA1c of 48 mmol/mol (6.5 percent) or more confirms diagnosis; metformin is usually first line.',
          'Chronic kidney disease is staged by eGFR and albumin creatinine ratio together, not eGFR alone.',
          'Atrial fibrillation: use CHA2DS2 VASc to decide on anticoagulation and ORBIT to assess bleeding risk.',
        ],
      },
      {
        heading: 'Ethics and law that appear every sitting',
        bullets: [
          'Capacity is decision specific: the person must understand, retain, weigh and communicate the information.',
          'Confidentiality may be broken without consent to protect others from serious harm, and for notifiable diseases.',
          'Gillick competence lets a young person under 16 consent to treatment they fully understand.',
          'Duty of candour: tell the patient promptly and honestly when something has gone wrong, and apologise.',
        ],
      },
      {
        heading: 'Practice questions',
        questions: [
          {
            q: 'A 24 year old develops facial swelling, wheeze and a blood pressure of 80/50 after a wasp sting. What is the first drug to give?',
            a: 'Intramuscular adrenaline 500 micrograms. It treats both the airway swelling and the shock; antihistamines and steroids are not first line.',
          },
          {
            q: 'A 68 year old has a clinic blood pressure of 152/94. What should happen next?',
            a: 'Offer ambulatory blood pressure monitoring (or home monitoring) to confirm the diagnosis before starting treatment.',
          },
          {
            q: 'A 15 year old asks for contraception and does not want her parents told. She understands the advice fully. What do you do?',
            a: 'Assess Gillick competence and the Fraser guidelines. If met, you can prescribe and keep her confidence, while encouraging her to involve a parent.',
          },
        ],
      },
      { heading: 'Before you rely on this', paragraphs: [DISCLAIMER] },
    ],
  },
  {
    file: 'usmle-step-1-cardiovascular-physiology-summary.docx',
    format: 'docx',
    title: 'USMLE Step 1 Cardiovascular Physiology Summary',
    subtitle: 'The equations, curves and reflexes Step 1 asks about most',
    sections: [
      {
        heading: 'Core equations',
        bullets: [
          'Cardiac output = stroke volume x heart rate.',
          'Mean arterial pressure = cardiac output x total peripheral resistance, or roughly diastolic pressure + one third of pulse pressure.',
          'Ejection fraction = stroke volume / end diastolic volume; normal is about 55 to 70 percent.',
          'Fick principle: cardiac output = oxygen consumption / (arterial O2 content minus venous O2 content).',
          'Poiseuille: resistance is proportional to viscosity x length / radius to the fourth power, so small changes in radius change resistance greatly.',
        ],
      },
      {
        heading: 'Preload, afterload and contractility',
        paragraphs: [
          'Preload is the stretch on the ventricle at the end of diastole, approximated by end diastolic volume. The Frank Starling law says a greater preload gives a greater stroke volume, up to a limit.',
          'Afterload is the load the ventricle pumps against, approximated by aortic pressure. Raising afterload lowers stroke volume.',
          'Contractility (inotropy) rises with sympathetic stimulation, digoxin and higher intracellular calcium; it falls with heart failure, acidosis and beta blockers.',
        ],
      },
      {
        heading: 'Pressure volume loop changes',
        bullets: [
          'More preload: the loop widens to the right (larger stroke volume).',
          'More afterload: the loop becomes taller and narrower (higher pressure, smaller stroke volume).',
          'More contractility: the loop widens to the left (smaller end systolic volume).',
          'Aortic stenosis: high ventricular pressure during ejection; mitral regurgitation: no true isovolumetric phases.',
        ],
      },
      {
        heading: 'Reflexes',
        bullets: [
          'Baroreceptor reflex: a fall in blood pressure lowers carotid sinus firing, raising sympathetic tone and heart rate.',
          'Carotid sinus afferents travel in the glossopharyngeal nerve; aortic arch afferents in the vagus nerve.',
          'Cushing reflex: raised intracranial pressure causes hypertension, bradycardia and irregular breathing.',
        ],
      },
      {
        heading: 'Practice questions',
        questions: [
          {
            q: 'Oxygen consumption is 250 mL/min, arterial O2 content 20 mL/dL and mixed venous O2 content 15 mL/dL. What is the cardiac output?',
            a: '5 L/min. The difference is 5 mL/dL, which is 50 mL/L, and 250 / 50 = 5.',
          },
          {
            q: 'An arteriole radius halves. By how much does its resistance change?',
            a: 'It rises 16 times, because resistance varies with 1 / radius to the fourth power.',
          },
          {
            q: 'Which nerve carries the afferent signal from the carotid sinus?',
            a: 'The glossopharyngeal nerve (cranial nerve IX).',
          },
        ],
      },
      { heading: 'Before you rely on this', paragraphs: [DISCLAIMER] },
    ],
  },
  {
    file: 'nclex-rn-medication-safety-and-dosage-calculations.pptx',
    format: 'pptx',
    title: 'NCLEX RN Medication Safety and Dosage Calculations',
    subtitle: 'Rights of medication administration and worked dosage examples',
    sections: [
      {
        heading: 'The rights of medication administration',
        bullets: [
          'Right patient: check two identifiers, such as name and date of birth.',
          'Right drug, right dose, right route and right time.',
          'Right documentation, right reason and right response.',
          'The patient has the right to refuse; document the refusal and tell the prescriber.',
        ],
      },
      {
        heading: 'High alert medications',
        bullets: [
          'Insulin, heparin, opioids, potassium chloride concentrate and chemotherapy carry the greatest risk of harm.',
          'Use independent double checks where policy requires them.',
          'Never give potassium chloride as an IV push.',
          'Check the platelet count and aPTT or anti Xa level when a patient is on heparin.',
        ],
      },
      {
        heading: 'Formula: desired over have',
        paragraphs: [
          'Dose to give = (desired dose / dose on hand) x quantity.',
          'Example: amoxicillin 500 mg is ordered and the suspension is 250 mg in 5 mL. Give (500 / 250) x 5 = 10 mL.',
        ],
      },
      {
        heading: 'IV flow rates and weight based dosing',
        paragraphs: [
          'mL per hour = total volume / hours. Drops per minute = (volume in mL x drop factor) / time in minutes.',
          'Example: 1000 mL over 8 hours with a drop factor of 15 gtt/mL. (1000 x 15) / 480 = 31.25, so 31 gtt/min.',
          'Weight based doses: convert pounds to kilograms first (kg = lb / 2.2). For 10 mg/kg and a child of 44 lb: 44 / 2.2 = 20 kg, so the dose is 200 mg.',
        ],
      },
      {
        heading: 'Practice questions',
        questions: [
          {
            q: 'Heparin 5000 units is ordered. The vial holds 10000 units/mL. How many mL do you give?',
            a: '0.5 mL, because (5000 / 10000) x 1 mL = 0.5 mL.',
          },
          {
            q: 'A client refuses a scheduled medication. What is the priority action?',
            a: 'Respect the refusal, explore the reason, document it and notify the prescriber.',
          },
        ],
      },
      { heading: 'Before you rely on this', paragraphs: [DISCLAIMER] },
    ],
  },
  {
    file: 'nursing-fundamentals-practice-questions-with-answers.pdf',
    format: 'pdf',
    title: 'Nursing Fundamentals Practice Questions with Answers',
    subtitle: 'Twenty questions on infection control, vital signs and safe care',
    sections: [
      {
        heading: 'How to use these questions',
        paragraphs: [
          'Answer each question before you read the answer. For every one you miss, write one line on why the right answer is safest for the patient.',
        ],
      },
      {
        heading: 'Infection prevention',
        questions: [
          {
            q: 'When must hand hygiene be performed according to the five moments?',
            a: 'Before touching a patient, before a clean or aseptic procedure, after body fluid exposure risk, after touching a patient, and after touching patient surroundings.',
          },
          {
            q: 'Which precautions are needed for a patient with pulmonary tuberculosis?',
            a: 'Airborne precautions: a single room with negative pressure where available and a fitted respirator mask (N95 or FFP3) for staff.',
          },
          {
            q: 'In what order is personal protective equipment removed?',
            a: 'Gloves first, then apron or gown, then eye protection, then mask, with hand hygiene at the end.',
          },
        ],
      },
      {
        heading: 'Vital signs',
        questions: [
          {
            q: 'What is a normal resting respiratory rate for an adult?',
            a: '12 to 20 breaths per minute.',
          },
          {
            q: 'A patient has a temperature of 38.5 degrees Celsius, heart rate 112 and new confusion. What should the nurse suspect?',
            a: 'Possible sepsis. Escalate at once using the local early warning score and sepsis pathway.',
          },
          {
            q: 'Where is the apical pulse heard in an adult?',
            a: 'At the fifth intercostal space in the midclavicular line on the left.',
          },
        ],
      },
      {
        heading: 'Safe care and positioning',
        questions: [
          {
            q: 'How often should an immobile patient at risk of pressure ulcers be repositioned?',
            a: 'Usually at least every 2 hours, adjusted to the individual risk assessment and skin checks.',
          },
          {
            q: 'Which position helps a breathless patient with heart failure?',
            a: 'High Fowler position (sitting upright), which reduces venous return and eases breathing.',
          },
          {
            q: 'A patient is found on the floor. What is the first action?',
            a: 'Stay with the patient, call for help and assess airway, breathing, circulation and injuries before moving them.',
          },
        ],
      },
      {
        heading: 'Communication and documentation',
        questions: [
          {
            q: 'What does the SBAR handover tool stand for?',
            a: 'Situation, Background, Assessment and Recommendation.',
          },
          {
            q: 'An error is made in a paper record. How is it corrected?',
            a: 'Draw a single line through it so it stays readable, then sign, date and time the correction. Never erase it.',
          },
        ],
      },
      { heading: 'Before you rely on this', paragraphs: [DISCLAIMER] },
    ],
  },
  {
    file: 'final-frca-difficult-airway-quick-reference.pdf',
    format: 'pdf',
    title: 'Final FRCA Difficult Airway Quick Reference',
    subtitle: 'Prediction, planning and the stepwise approach to an unanticipated difficult airway',
    sections: [
      {
        heading: 'Predicting difficulty',
        bullets: [
          'History: previous difficult intubation, obstructive sleep apnoea, head and neck radiotherapy or surgery.',
          'Examination: limited mouth opening, Mallampati class III or IV, reduced neck extension, short thyromental distance, poor jaw protrusion.',
          'No single test predicts difficulty well; combine them and plan for failure.',
        ],
      },
      {
        heading: 'Planning before induction',
        bullets: [
          'Preoxygenate to an end tidal oxygen of at least 0.9; consider high flow nasal oxygen for apnoeic oxygenation.',
          'Position ramped, with the external auditory meatus level with the sternal notch.',
          'Brief the team on Plans A to D and have a videolaryngoscope and front of neck access kit ready.',
          'Consider awake tracheal intubation when difficulty is predicted and the airway is at risk.',
        ],
      },
      {
        heading: 'The stepwise approach',
        bullets: [
          'Plan A: tracheal intubation, with no more than three attempts (a fourth only by a more experienced colleague).',
          'Plan B: a second generation supraglottic airway device, up to three attempts; stop and think once oxygenation is restored.',
          'Plan C: face mask ventilation with two people and adjuncts; consider waking the patient.',
          'Plan D: declare can not intubate, can not oxygenate and perform front of neck access with scalpel, bougie and tube.',
        ],
      },
      {
        heading: 'Practice questions',
        questions: [
          {
            q: 'After three failed intubation attempts oxygenation is maintained by mask. What is the next step?',
            a: 'Declare failed intubation and insert a second generation supraglottic airway device (Plan B).',
          },
          {
            q: 'Which technique is recommended for emergency front of neck access?',
            a: 'Scalpel cricothyroidotomy using a scalpel, bougie and a size 6.0 cuffed tube.',
          },
        ],
      },
      { heading: 'Before you rely on this', paragraphs: [DISCLAIMER] },
    ],
  },
  {
    file: 'mrcp-part-1-acid-base-interpretation-guide.docx',
    format: 'docx',
    title: 'MRCP Part 1 Acid Base Interpretation Guide',
    subtitle: 'A five step method with worked examples',
    sections: [
      {
        heading: 'Normal values',
        bullets: [
          'pH 7.35 to 7.45.',
          'PaCO2 4.7 to 6.0 kPa.',
          'Bicarbonate 22 to 26 mmol/L.',
          'Anion gap (Na + K) minus (Cl + HCO3) is about 10 to 20 mmol/L; without potassium it is about 8 to 16.',
        ],
      },
      {
        heading: 'The five steps',
        bullets: [
          'Step 1: is the pH acidaemic or alkalaemic?',
          'Step 2: is the primary change respiratory (PaCO2) or metabolic (bicarbonate)?',
          'Step 3: is there compensation, and is it as expected?',
          'Step 4: in a metabolic acidosis, calculate the anion gap.',
          'Step 5: look for a second process that explains anything left over.',
        ],
      },
      {
        heading: 'Causes to remember',
        bullets: [
          'Raised anion gap acidosis: lactate, ketones, renal failure and toxins such as methanol, ethylene glycol and salicylates.',
          'Normal anion gap acidosis: diarrhoea, renal tubular acidosis, Addison disease and acetazolamide.',
          'Metabolic alkalosis: vomiting, diuretics and hyperaldosteronism.',
          'Respiratory acidosis: hypoventilation from COPD, opioids or neuromuscular weakness.',
          'Respiratory alkalosis: anxiety, early salicylate toxicity, pulmonary embolism and pregnancy.',
        ],
      },
      {
        heading: 'Worked examples',
        questions: [
          {
            q: 'pH 7.21, PaCO2 3.1 kPa, bicarbonate 10 mmol/L, Na 140, Cl 104. Interpret the result.',
            a: 'Metabolic acidosis with respiratory compensation. The anion gap (without potassium) is 140 minus 114 = 26, so it is a raised anion gap acidosis.',
          },
          {
            q: 'pH 7.52, PaCO2 6.4 kPa, bicarbonate 36 mmol/L after a week of vomiting. Interpret the result.',
            a: 'Metabolic alkalosis with appropriate respiratory compensation, from loss of gastric acid.',
          },
        ],
      },
      { heading: 'Before you rely on this', paragraphs: [DISCLAIMER] },
    ],
  },
  {
    file: 'twelve-week-study-planning-toolkit.pptx',
    format: 'pptx',
    title: 'Twelve Week Study Planning Toolkit',
    subtitle: 'For any health licensing exam: plan, practise and review with a study partner',
    sections: [
      {
        heading: 'Weeks 1 to 4: cover the syllabus',
        bullets: [
          'Map every syllabus topic and rate your confidence from 1 to 5.',
          'Study the lowest rated topics first, in blocks of 50 minutes with a 10 minute break.',
          'End each day with ten questions on what you studied.',
        ],
      },
      {
        heading: 'Weeks 5 to 8: practise questions',
        bullets: [
          'Do at least 40 timed questions a day, in mixed topics.',
          'Keep an error log: the topic, why you were wrong and the fact you needed.',
          'Teach one topic a week to a study partner; explaining shows the gaps.',
        ],
      },
      {
        heading: 'Weeks 9 to 12: full mocks and review',
        bullets: [
          'Sit one full timed mock a week under exam conditions.',
          'Spend twice as long reviewing a mock as you spent sitting it.',
          'In the final week, review the error log and sleep well; no new topics.',
        ],
      },
      {
        heading: 'Spaced repetition',
        paragraphs: [
          'Review a new fact after 1 day, 3 days, 7 days and 21 days. Each review takes less time than the last and keeps it for longer.',
        ],
      },
      {
        heading: 'Study partner checklist',
        bullets: [
          'Agree a fixed weekly session time and the topic beforehand.',
          'Quiz each other for 20 minutes, then talk through the hardest questions.',
          'Share your error logs so you both learn from each mistake.',
        ],
      },
      { heading: 'Before you rely on this', paragraphs: [DISCLAIMER] },
    ],
  },
  {
    file: 'sepsis-recognition-and-first-hour-management.docx',
    format: 'docx',
    title: 'Sepsis Recognition and First Hour Management',
    subtitle: 'Revision notes on screening, the first hour bundle and escalation',
    sections: [
      {
        heading: 'Definitions',
        paragraphs: [
          'Sepsis is life threatening organ dysfunction caused by a dysregulated host response to infection.',
          'Septic shock is sepsis needing vasopressors to keep a mean arterial pressure of 65 mmHg or more, with a lactate above 2 mmol/L despite adequate fluid resuscitation.',
        ],
      },
      {
        heading: 'Red flags to screen for',
        bullets: [
          'qSOFA: respiratory rate of 22 or more, altered mental state, and systolic blood pressure of 100 mmHg or less. Two or more point to a higher risk of a poor outcome.',
          'Other high risk signs: heart rate above 130, a new need for oxygen, mottled or ashen skin, a non blanching rash, or no urine passed in 18 hours.',
          'A lactate of 2 mmol/L or more shows tissue hypoperfusion; 4 mmol/L or more is a high risk.',
          'Use your local early warning score and sepsis screening tool, and escalate early.',
        ],
      },
      {
        heading: 'The first hour bundle',
        bullets: [
          'Measure lactate and repeat it if the first value is raised.',
          'Take blood cultures before antibiotics, without delaying them.',
          'Give broad spectrum antibiotics according to local guidance.',
          'Give 30 mL/kg of crystalloid for hypotension or a lactate of 4 mmol/L or more, reassessing after each bolus.',
          'Start vasopressors if hypotension continues after fluids, to keep the mean arterial pressure at 65 mmHg or more.',
          'Monitor urine output and escalate early to senior and critical care teams.',
        ],
      },
      {
        heading: 'Practice questions',
        questions: [
          {
            q: 'A 54 year old with pneumonia has a blood pressure of 85/50 and lactate of 4.6 mmol/L. What fluid volume is recommended initially?',
            a: '30 mL/kg of crystalloid, given in boluses with reassessment after each one.',
          },
          {
            q: 'Should antibiotics wait until blood cultures are taken?',
            a: 'Cultures should be taken first when this causes no significant delay, but antibiotics must not be held back to get them.',
          },
        ],
      },
      { heading: 'Before you rely on this', paragraphs: [DISCLAIMER] },
    ],
  },
  {
    file: 'common-ecg-patterns-revision-slides.pptx',
    format: 'pptx',
    title: 'Common ECG Patterns Revision Slides',
    subtitle: 'A systematic read and the patterns most often tested',
    sections: [
      {
        heading: 'A systematic read',
        bullets: [
          'Rate: 300 divided by the number of large squares between R waves.',
          'Rhythm: regular or irregular, and is every P wave followed by a QRS?',
          'Axis: normal when leads I and II are both positive.',
          'Intervals: PR 120 to 200 ms, QRS under 120 ms, corrected QT under about 440 ms in men and 460 ms in women.',
          'Then ST segments, T waves and anything else.',
        ],
      },
      {
        heading: 'Rhythm patterns',
        bullets: [
          'Atrial fibrillation: irregularly irregular rhythm with no P waves.',
          'Atrial flutter: sawtooth waves, often with 2 to 1 block giving a rate near 150.',
          'First degree block: PR over 200 ms, every P conducted.',
          'Mobitz I: PR lengthens until a beat is dropped. Mobitz II: sudden dropped beats with a fixed PR.',
          'Complete heart block: P waves and QRS complexes are unrelated.',
        ],
      },
      {
        heading: 'Ischaemia and infarction',
        bullets: [
          'Inferior STEMI: ST elevation in II, III and aVF (right coronary artery most often).',
          'Anterior STEMI: ST elevation in V1 to V4 (left anterior descending artery).',
          'Lateral STEMI: ST elevation in I, aVL, V5 and V6.',
          'Posterior infarction shows ST depression and tall R waves in V1 to V3.',
        ],
      },
      {
        heading: 'Electrolytes',
        bullets: [
          'Hyperkalaemia: tall tented T waves, then flat P waves, broad QRS and a sine wave pattern.',
          'Hypokalaemia: flat T waves, U waves and ST depression.',
          'Hypercalcaemia shortens the QT interval; hypocalcaemia lengthens it.',
        ],
      },
      {
        heading: 'Practice questions',
        questions: [
          {
            q: 'ST elevation is seen in leads II, III and aVF. Which artery is most likely blocked?',
            a: 'The right coronary artery, which supplies the inferior wall in most people.',
          },
          {
            q: 'The PR interval lengthens beat by beat until a QRS is dropped. What is the rhythm?',
            a: 'Second degree heart block, Mobitz type I (Wenckebach).',
          },
        ],
      },
      { heading: 'Before you rely on this', paragraphs: [DISCLAIMER] },
    ],
  },
  {
    file: 'sqe1-contract-law-essentials.pdf',
    format: 'pdf',
    title: 'SQE1 Contract Law Essentials',
    subtitle: 'Formation, terms, vitiating factors and remedies in England and Wales',
    sections: [
      {
        heading: 'Formation',
        bullets: [
          'A contract needs offer, acceptance, consideration, an intention to create legal relations and certainty of terms.',
          'An invitation to treat, such as goods on a shop shelf, is not an offer (Pharmaceutical Society v Boots).',
          'Acceptance must mirror the offer; a counter offer ends the original offer (Hyde v Wrench).',
          'The postal rule makes a posted acceptance effective when posted, if post is a reasonable means (Adams v Lindsell).',
          'Consideration must be sufficient but need not be adequate; past consideration is generally not good consideration.',
        ],
      },
      {
        heading: 'Terms',
        bullets: [
          'Conditions go to the root of the contract; breach allows termination and damages.',
          'Warranties are minor terms; breach allows damages only.',
          'Innominate terms depend on how serious the consequences of the breach are (Hong Kong Fir).',
          'Exclusion clauses must be incorporated, cover the loss on their wording and pass the Unfair Contract Terms Act 1977 or Consumer Rights Act 2015.',
        ],
      },
      {
        heading: 'Vitiating factors',
        bullets: [
          'Misrepresentation: a false statement of fact that induced the contract; remedies are rescission and, depending on the type, damages.',
          'Duress: illegitimate pressure that caused entry into the contract makes it voidable.',
          'Common mistake can make a contract void only where the subject matter does not exist or the mistake is fundamental.',
        ],
      },
      {
        heading: 'Remedies',
        bullets: [
          'Damages aim to put the claimant where they would have been had the contract been performed.',
          'Loss must not be too remote: it must arise naturally or have been in the contemplation of both parties (Hadley v Baxendale).',
          'The claimant must take reasonable steps to mitigate the loss.',
          'Specific performance is discretionary and given only where damages are inadequate.',
        ],
      },
      {
        heading: 'Practice questions',
        questions: [
          {
            q: 'A seller offers a car for 5000 pounds. The buyer replies offering 4500. The seller refuses, and the buyer then says they accept 5000. Is there a contract?',
            a: 'No. The reply of 4500 was a counter offer that ended the original offer, so there was nothing left to accept.',
          },
          {
            q: 'Which case sets out the two limbs of the test for remoteness of damage?',
            a: 'Hadley v Baxendale.',
          },
        ],
      },
      { heading: 'Before you rely on this', paragraphs: [DISCLAIMER] },
    ],
  },
];
